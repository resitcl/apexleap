import { NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { getClubId, getClubInfo, hasClubCapability } from '@/lib/actions/club-context'
import { getClubTimeZone } from '@/lib/club-timezone'
import { todayYmd } from '@/lib/billing-utils'
import {
  buildPaymentStatusWorkbook,
  type PaymentStatusExportAthlete,
} from '@/lib/athlete-payment-export-workbook'

/**
 * Excel con los alumnos ACTIVOS (sin suspendidos ni dados de baja), su estado de pago, el último
 * pago y lo que les toca pagar este mes, más la hoja "Cuotas" que se edita y se vuelve a subir en
 * Cobros → Más → Importar pagos. Información financiera: mismo permiso que Cobros.
 */

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    if (!(await hasClubCapability('finances'))) {
      return NextResponse.json({ error: 'No tienes permisos para exportar el estado de pagos' }, { status: 403 })
    }
  } catch {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  try {
    const [clubId, club, timeZone] = await Promise.all([getClubId(), getClubInfo(), getClubTimeZone()])
    const today = todayYmd(timeZone)
    const supabase = createAdminClient()

    // "Activo" = estado Activo y no dado de baja (archivado). Los suspendidos quedan fuera.
    const athletes = (await fetchAllRows((from, to) =>
      supabase
        .from('athletes')
        .select(
          'id, name, email, phone, document_number, category, ' +
            'subscriptions(id, plan_id, status, next_billing_date, plans(name, price, billing_cycle)), ' +
            'payments(id, plan_id, status, amount, due_date, period_start, paid_at, payment_method, notes, concept, updated_at, plans(name))',
          { count: 'exact' },
        )
        .eq('club_id', clubId)
        .eq('status', 'active')
        .is('archived_at', null)
        .order('id')
        .range(from, to),
    )) as unknown as PaymentStatusExportAthlete[]

    const wb = buildPaymentStatusWorkbook({ clubId, clubName: club.name, athletes, todayYmd: today, timeZone })
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer
    const slug = club.slug.replace(/[^a-z0-9-]/gi, '') || 'club'

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="estado-pagos-${slug}-${today}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    console.error('[payment-status-export]', e)
    return NextResponse.json({ error: 'No se pudo generar el archivo' }, { status: 500 })
  }
}
