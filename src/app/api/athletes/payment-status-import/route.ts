import { NextResponse, type NextRequest } from 'next/server'
import { createHash } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { auth } from '@clerk/nextjs/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { getClubId, hasClubCapability } from '@/lib/actions/club-context'
import { getClubTimeZone } from '@/lib/club-timezone'
import { todayYmd } from '@/lib/billing-utils'
import { parseRowId } from '@/lib/payment-import-format'
import {
  planPaymentImport,
  readImportWorkbook,
  type ImportContext,
  type ImportPlan,
  type ImportRow,
  type SnapAthlete,
  type SnapPayment,
  type SnapSubscription,
} from '@/lib/payment-import'
import { applyPaymentImport } from '@/lib/payment-import-apply'

/**
 * Importación de la hoja "Cuotas" del Excel de estado de pagos.
 *
 *  - mode=preview: valida el archivo contra Apex y devuelve errores o el resumen de cambios, con
 *    una huella (`fingerprint`) de las operaciones.
 *  - mode=apply: vuelve a validar el MISMO archivo y aplica solo si las operaciones siguen siendo
 *    las que el admin vio (misma huella). Si algo cambió entretanto, devuelve el resumen nuevo.
 *
 * Nada se guarda entre los dos pasos: el navegador vuelve a enviar el archivo al confirmar.
 */

export const dynamic = 'force-dynamic'
/** Cada pago de plan renueva la suscripción (varias consultas); un archivo grande toma su tiempo. */
export const maxDuration = 300

const MAX_FILE_BYTES = 4 * 1024 * 1024

type Supabase = ReturnType<typeof createAdminClient>

async function loadContext(
  supabase: Supabase,
  clubId: string,
  rows: ImportRow[],
  timeZone: string,
): Promise<ImportContext> {
  const subscriptionIds = [
    ...new Set(
      rows
        .map((r) => parseRowId(r.id))
        .flatMap((id) => (id.kind === 'unissued' ? [id.subscriptionId] : [])),
    ),
  ]

  const [athletes, payments, subscriptions] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('athletes')
        .select('id, name, email, document_number, status, archived_at', { count: 'exact' })
        .eq('club_id', clubId)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('payments')
        .select(
          'id, athlete_id, plan_id, status, amount, due_date, period_start, period_end, paid_at, payment_method, concept, notes, is_waived, updated_at',
          { count: 'exact' },
        )
        .eq('club_id', clubId)
        .order('id')
        .range(from, to),
    ),
    loadSubscriptions(supabase, clubId, subscriptionIds),
  ])

  return {
    clubId,
    todayYmd: todayYmd(timeZone),
    timeZone,
    athletes: athletes as unknown as SnapAthlete[],
    payments: payments as unknown as SnapPayment[],
    subscriptions,
  }
}

/** Suscripciones de las cuotas "Sin emitir", en tandas (una URL con cientos de IDs es muy larga). */
async function loadSubscriptions(supabase: Supabase, clubId: string, ids: string[]): Promise<SnapSubscription[]> {
  const out: SnapSubscription[] = []
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from('subscriptions')
      .select('id, athlete_id, plan_id, status, next_billing_date, plans(name, price, billing_cycle)')
      .eq('club_id', clubId)
      .in('id', ids.slice(i, i + 100))
    if (error) throw new Error(error.message)
    for (const s of data ?? []) {
      const raw = (s as { plans?: unknown }).plans
      const plan = (Array.isArray(raw) ? raw[0] : raw) ?? null
      out.push({ ...(s as object), plan } as SnapSubscription)
    }
  }
  return out
}

function fingerprintOf(plan: ImportPlan): string {
  return createHash('sha256').update(JSON.stringify(plan.ops)).digest('hex')
}

function previewBody(plan: ImportPlan) {
  return {
    ok: true as const,
    fingerprint: fingerprintOf(plan),
    changes: plan.changes,
    warnings: plan.warnings,
    totals: plan.totals,
    receiptCandidates: plan.receiptCandidates,
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await hasClubCapability('finances'))) {
      return NextResponse.json({ ok: false, error: 'No tienes permisos para importar pagos.' }, { status: 403 })
    }
  } catch {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })
  }

  try {
    const { userId } = await auth()
    if (!userId) return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })

    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ ok: false, error: 'Adjunta el archivo Excel.' }, { status: 400 })
    }
    if (!/\.(xlsx|xlsm|xls|csv)$/i.test(file.name)) {
      return NextResponse.json({ ok: false, error: 'El archivo debe ser un Excel (.xlsx).' }, { status: 400 })
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ ok: false, error: 'El archivo pesa más de 4 MB.' }, { status: 400 })
    }
    const mode = form.get('mode') === 'apply' ? 'apply' : 'preview'

    const read = readImportWorkbook(new Uint8Array(await file.arrayBuffer()))
    if (!read.ok) return NextResponse.json({ ok: false, errors: read.errors, warnings: [] })

    const [clubId, timeZone] = await Promise.all([getClubId(), getClubTimeZone()])
    const supabase = createAdminClient()
    const ctx = await loadContext(supabase, clubId, read.rows, timeZone)
    const plan = planPaymentImport(read, ctx)

    if (plan.errors.length > 0) {
      return NextResponse.json({ ok: false, errors: plan.errors, warnings: plan.warnings, totals: plan.totals })
    }
    if (mode === 'preview') return NextResponse.json(previewBody(plan))

    // Aplicar: solo si es exactamente lo que el admin revisó.
    if (form.get('fingerprint') !== fingerprintOf(plan)) {
      return NextResponse.json({ ...previewBody(plan), stale: true })
    }
    if (plan.ops.length === 0) return NextResponse.json({ ok: true, applied: 0, failed: [] })

    const result = await applyPaymentImport({
      clubId,
      userId,
      todayYmd: ctx.todayYmd,
      ops: plan.ops,
      sendReceipts: form.get('sendReceipts') === 'true',
    })

    revalidatePath('/dashboard', 'layout')
    return NextResponse.json({ ok: true, applied: result.applied, failed: result.failed })
  } catch (e) {
    console.error('[payment-status-import]', e)
    return NextResponse.json({ ok: false, error: 'No se pudo procesar el archivo. Inténtalo de nuevo.' }, { status: 500 })
  }
}
