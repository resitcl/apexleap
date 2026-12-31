import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { auth } from '@clerk/nextjs/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireSuperAdmin } from '@/lib/actions/super-admin'
import { correctRank, isBjj, isYmd, rankFromText } from '@/lib/belt-progression'
import { todayYmd } from '@/lib/billing-utils'
import { DEFAULT_GRACE_DAYS } from '@/lib/athlete-enrollment-shared'
import type { ClubImportResult } from '@/lib/club-import'
import { sportName } from '@/lib/sport-vocab'

type Row = Record<string, string | number | null | undefined>

/** Excel guarda como número toda fecha u hora que reconoce al escribirla. Aquí vuelve a ser «2025-06-14» o «18:30». */
function dateText({ t, v, z }: XLSX.CellObject, date1904: boolean): string | null {
  if (t !== 'n' || typeof v !== 'number' || !z || !XLSX.SSF.is_date(z)) return null
  // Un número que no alcanza a ser una fecha, como -5, se deja tal cual: se avisa al guardar su fila.
  const date = XLSX.SSF.parse_date_code(v, { date1904 })
  if (!date) return null
  const { y, m, d, H, M } = date
  const two = (n: number) => String(n).padStart(2, '0')
  return v < 1 ? `${two(H)}:${two(M)}` : `${y}-${two(m)}-${two(d)}`
}

function sheetToRows(wb: XLSX.WorkBook, sheetName: string): Row[] {
  const ws = wb.Sheets[sheetName]
  if (!ws) return []
  for (const ref of Object.keys(ws)) {
    const text = ref.startsWith('!') ? null : dateText(ws[ref], !!wb.Workbook?.WBProps?.date1904)
    if (text) ws[ref] = { t: 's', v: text }
  }
  return XLSX.utils.sheet_to_json<Row>(ws, { defval: null })
}

function str(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null
  return String(v).trim()
}
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return isNaN(n) ? null : n
}
function bool(v: unknown): boolean {
  if (typeof v === 'boolean') return v
  const s = String(v).toLowerCase().trim()
  return s === 'true' || s === '1' || s === 'si' || s === 'sí' || s === 'yes'
}
/**
 * «1,3,7» → [1, 3, 0]: en la planilla el domingo es 7 y la app lo guarda como 0. Excel en español entrega «2,4»
 * como el número 2.4, así que separa cualquier cosa que no sea un dígito.
 */
function parseDays(v: unknown): number[] {
  return [...new Set(String(v ?? '').split(/\D+/).filter((s) => /^[0-7]$/.test(s)).map((s) => Number(s) % 7))]
}

/** Por qué no se guardó una fila, en palabras. Lo que no se reconoce va tal como lo dijo la base. */
function reason(error: { code?: string; message: string }): string {
  if (error.code === '23505') return 'ya existe uno igual'
  if (error.code === '23514' || error.code === '22P02') return 'tiene un valor que no está en la lista de la primera hoja'
  if (error.code === '22007' || error.code === '22008') return 'tiene una fecha u hora mal escrita'
  return error.message
}

export async function POST(req: NextRequest) {
  // Auth guard
  try { await requireSuperAdmin() } catch {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Sin sesión' }, { status: 401 })

  const supabase = createAdminClient()
  const problems: string[] = []
  const created: ClubImportResult['created'] = {
    categories: 0, plans: 0, venues: 0, coaches: 0, schedules: 0, athletes: 0, competitions: 0, rules: 0,
  }
  /** Desde que existe el club. Si después algo falla, hay que decir que quedó creado. */
  let imported: Pick<ClubImportResult, 'clubId' | 'clubName'> | null = null

  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    if (!file) return NextResponse.json({ error: 'No llegó ningún archivo.' }, { status: 400 })

    // Límites de subida: evita DoS por memoria y abuso del parser xlsx.
    const MAX_IMPORT_BYTES = 5 * 1024 * 1024 // 5 MB
    if (file.size === 0) return NextResponse.json({ error: 'El archivo está vacío.' }, { status: 400 })
    if (file.size > MAX_IMPORT_BYTES) {
      return NextResponse.json({ error: 'El archivo pesa más de 5 MB.' }, { status: 413 })
    }
    if (!/\.(xlsx|xls)$/.test((file.name || '').toLowerCase())) {
      return NextResponse.json({ error: 'Ese archivo no es de Excel. Usa la plantilla (.xlsx).' }, { status: 415 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const wb = XLSX.read(buffer, { type: 'buffer', cellNF: true })

    // ── 1. CONFIG ───────────────────────────────────────────────
    const configRows = sheetToRows(wb, 'CONFIG')
    if (configRows.length === 0) return NextResponse.json({ error: 'La hoja CONFIG está vacía: ahí van los datos generales.' }, { status: 400 })
    const cfg = configRows[0]

    const clubName = str(cfg['name'])
    if (!clubName) return NextResponse.json({ error: 'Falta el nombre, en la columna «name» de la hoja CONFIG.' }, { status: 400 })

    const rawSlug = str(cfg['slug']) ?? clubName
    let slug = rawSlug
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')
      .slice(0, 60)
    // Ensure unique slug
    const { data: existing } = await supabase.from('clubs').select('id').eq('slug', slug).single()
    if (existing) slug = `${slug}-${Date.now()}`

    const sport = str(cfg['sport_type']) && sportName(str(cfg['sport_type'])!)
    const { data: club, error: clubErr } = await supabase
      .from('clubs')
      .insert({
        name:            clubName,
        slug,
        sport_type:      sport,
        description:     str(cfg['description']),
        city:            str(cfg['city']),
        country:         str(cfg['country']) ?? 'Chile',
        timezone:        str(cfg['timezone']) ?? 'America/Santiago',
        primary_color:   str(cfg['primary_color']) ?? '#000000',
        secondary_color: str(cfg['secondary_color']) ?? '#ffffff',
        phone:           str(cfg['phone']),
        email:           str(cfg['email']),
        website:         str(cfg['website']),
        address:         str(cfg['address']),
        is_active:       true,
      })
      .select('id')
      .single()

    if (clubErr || !club) {
      return NextResponse.json({ error: `No se pudo crear el club${clubErr ? `: ${reason(clubErr)}` : ''}.` }, { status: 500 })
    }
    const clubId: string = club.id
    imported = { clubId, clubName }

    // Vincular al usuario que importa (sin pisar rol si ya existiera la fila)
    const { data: importerMembership } = await supabase
      .from('user_clubs')
      .select('id')
      .eq('user_id', userId)
      .eq('club_id', clubId)
      .maybeSingle()
    if (importerMembership) {
      await supabase.from('user_clubs').update({ is_active: true }).eq('id', importerMembership.id)
    } else {
      await supabase.from('user_clubs').insert({
        user_id: userId,
        club_id: clubId,
        role: 'admin',
        is_active: true,
      })
    }

    // ── 2. CATEGORIAS ────────────────────────────────────────────
    const catRows = sheetToRows(wb, 'CATEGORIAS')
    const catMap: Record<string, string> = {}
    for (const row of catRows) {
      const name = str(row['name'])
      if (!name) continue
      const { data: cat, error: catErr } = await supabase
        .from('club_categories')
        .insert({ club_id: clubId, name, color: str(row['color']), description: str(row['description']) })
        .select('id').single()
      if (catErr) { problems.push(`Categoría «${name}»: ${reason(catErr)}.`); continue }
      catMap[name] = cat.id
      created.categories++
    }

    // ── 3. PLANES ────────────────────────────────────────────────
    const planRows = sheetToRows(wb, 'PLANES')
    const planMap: Record<string, string> = {}
    for (const row of planRows) {
      const name = str(row['name'])
      if (!name) continue
      const { data: plan, error: planErr } = await supabase
        .from('plans')
        .insert({
          club_id:          clubId,
          name,
          description:      str(row['description']),
          price:            num(row['price']) ?? 0,
          enrollment_fee:   num(row['enrollment_fee']) ?? 0,
          billing_cycle:    str(row['billing_cycle']) ?? 'monthly',
          session_limit:    num(row['session_limit']),
          multi_sede:       bool(row['multi_sede']),
          grace_period_days: num(row['grace_period_days']) ?? DEFAULT_GRACE_DAYS,
          is_visible:       bool(row['is_visible'] ?? true),
          is_active:        true,
        })
        .select('id').single()
      if (planErr) { problems.push(`Plan «${name}»: ${reason(planErr)}.`); continue }
      planMap[name] = plan.id
      created.plans++
    }

    // ── 4. SEDES ─────────────────────────────────────────────────
    const venueRows = sheetToRows(wb, 'SEDES')
    const venueMap: Record<string, string> = {}
    for (const row of venueRows) {
      const name = str(row['name'])
      if (!name) continue
      const { data: venue, error: venueErr } = await supabase
        .from('venues')
        .insert({
          club_id:         clubId,
          name,
          address:         str(row['address']),
          city:            str(row['city']),
          lat:             num(row['lat']),
          lng:             num(row['lng']),
          geofence_radius: num(row['geofence_radius']) ?? 50,
          capacity:        num(row['capacity']),
          is_home_venue:   bool(row['is_home_venue']),
          is_active:       true,
        })
        .select('id').single()
      if (venueErr) { problems.push(`Sede «${name}»: ${reason(venueErr)}.`); continue }
      venueMap[name] = venue.id
      created.venues++
    }

    // ── 5. ENTRENADORES ──────────────────────────────────────────
    const coachRows = sheetToRows(wb, 'ENTRENADORES')
    for (const row of coachRows) {
      const name = str(row['name'])
      if (!name) continue
      const coach = {
        club_id:       clubId,
        name,
        email:         str(row['email']),
        phone:         str(row['phone']),
        specialty:     str(row['specialty']),
        salary_type:   str(row['salary_type']) ?? 'fixed',
        salary_amount: num(row['salary_amount']) ?? 0,
        is_active:     true,
      }
      const bio = str(row['bio'])
      let { error: coachErr } = await supabase.from('coaches').insert({ ...coach, ...(bio && { bio }) })
      // No todas las bases tienen esa columna: sin ella, el profesor se crea igual.
      if (bio && coachErr?.code === 'PGRST204') {
        ;({ error: coachErr } = await supabase.from('coaches').insert(coach))
        if (!coachErr) problems.push(`Entrenador «${name}»: quedó sin su descripción, que todavía no se puede guardar.`)
      }
      if (coachErr) problems.push(`Entrenador «${name}»: ${reason(coachErr)}.`)
      else created.coaches++
    }

    // ── 6. HORARIOS ──────────────────────────────────────────────
    const schedRows = sheetToRows(wb, 'HORARIOS')
    for (const row of schedRows) {
      const name = str(row['name'])
      if (!name) continue
      const venueKey = str(row['sede_name'])
      const venueId  = venueKey ? (venueMap[venueKey] ?? null) : null
      if (venueKey && !venueId) problems.push(`Clase «${name}»: quedó sin sede, porque «${venueKey}» no está en la hoja SEDES.`)
      const days = parseDays(row['day_of_week'])
      if (days.length === 0) problems.push(`Clase «${name}»: quedó sin días, así que no aparece en el horario. Se escriben con números, como 1,3,5.`)

      const { error: schedErr } = await supabase
        .from('schedules')
        .insert({
          club_id:     clubId,
          venue_id:    venueId,
          name,
          description: str(row['description']),
          day_of_week: days,
          start_time:  str(row['start_time']) ?? '09:00',
          end_time:    str(row['end_time'])   ?? '10:00',
          start_date:  new Date().toISOString().slice(0, 10),
          capacity:    num(row['capacity']),
          access_rule: 'subscription',
          is_active:   true,
        })
      if (schedErr) problems.push(`Clase «${name}»: ${reason(schedErr)}.`)
      else created.schedules++
    }

    // ── 7. ATLETAS ───────────────────────────────────────────────
    const athleteRows = sheetToRows(wb, 'ATLETAS')
    for (const row of athleteRows) {
      const name = str(row['name'])
      if (!name) continue
      const catName  = str(row['category_name'])
      const catId    = catName ? (catMap[catName] ?? null) : null

      const beltText  = isBjj(sport) ? str(row['belt']) : null
      const rank      = beltText ? rankFromText(beltText, row['stripes']) : null
      const graduated = rank ? str(row['last_graduation']) : null
      const isPast    = isYmd(graduated) && graduated <= todayYmd()

      const { data: ath, error: athErr } = await supabase
        .from('athletes')
        .insert({
          club_id:           clubId,
          name,
          email:             str(row['email']),
          phone:             str(row['phone']),
          document_number:   str(row['document_number']),
          birth_date:        str(row['birth_date']),
          status:            str(row['status']) ?? 'active',
          health_status:     str(row['health_status']) ?? 'healthy',
          category:          catName ?? 'General',
          category_id:       catId,
          jersey_number:     num(row['jersey_number']),
          emergency_contact: str(row['emergency_contact']),
          emergency_phone:   str(row['emergency_phone']),
          notes:             str(row['notes']),
          performance_meta:  {},
          technical_meta:    rank ? correctRank({}, rank, isPast ? graduated : null, 0) : {},
        })
        .select('id').single()

      if (athErr) { problems.push(`Alumno «${name}»: ${reason(athErr)}.`); continue }
      created.athletes++
      if (catName && !catId) problems.push(`Alumno «${name}»: quedó sin categoría, porque «${catName}» no está en la hoja CATEGORIAS.`)

      if (beltText && !rank) problems.push(`Alumno «${name}»: quedó sin cinturón, porque «${beltText}» no está en la lista de la primera hoja.`)
      if (graduated && !isPast) problems.push(`Alumno «${name}»: quedó sin la fecha de su última graduación, porque «${graduated}» ${isYmd(graduated) ? 'todavía no llega' : 'no está escrita como 2025-03-15'}.`)

      const planName = str(row['plan_name'])
      const planId   = planName ? (planMap[planName] ?? null) : null
      if (planName && !planId) problems.push(`Alumno «${name}»: quedó sin plan, porque «${planName}» no está en la hoja PLANES.`)
      if (planId) {
        const { error: subErr } = await supabase.from('subscriptions').insert({
          club_id:    clubId,
          athlete_id: ath.id,
          plan_id:    planId,
          status:     'active',
          start_date: todayYmd(),
          auto_renew: true,
        })
        if (subErr) problems.push(`Alumno «${name}»: quedó sin plan (${reason(subErr)}).`)
      }
    }

    // ── 8. COMPETENCIAS ──────────────────────────────────────────
    const compRows = sheetToRows(wb, 'COMPETENCIAS')
    for (const row of compRows) {
      const name = str(row['name'])
      if (!name) continue
      const catName = str(row['category_name'])
      const catId   = catName ? (catMap[catName] ?? null) : null
      const { error: compErr } = await supabase
        .from('competitions')
        .insert({
          club_id:     clubId,
          name,
          type:        str(row['type']) ?? 'tournament',
          sport:       str(row['sport']),
          location:    [str(row['location']), str(row['city'])].filter(Boolean).join(', ') || null,
          start_date:  str(row['start_date']),
          end_date:    str(row['end_date']),
          category_id: catId,
          description: str(row['description']),
          status:      'upcoming',
        })
      if (compErr) problems.push(`Competencia «${name}»: ${reason(compErr)}.`)
      else created.competitions++
    }

    // ── 9. REGLAS ────────────────────────────────────────────────
    const ruleRows = sheetToRows(wb, 'REGLAS')
    for (const row of ruleRows) {
      const name = str(row['name'])
      if (!name) continue
      const triggerDays = num(row['trigger_days'])
      const triggerPct  = num(row['trigger_pct'])
      const config: Record<string, number> = {}
      if (triggerDays !== null) config['window_days'] = triggerDays
      if (triggerPct  !== null) config['min_attendance_pct'] = triggerPct

      const { error: ruleErr } = await supabase
        .from('rules')
        .insert({
          club_id:           clubId,
          name,
          type:              str(row['type']) ?? 'financial',
          description:       str(row['description']),
          severity:          str(row['severity']) ?? 'medium',
          action:            str(row['action']) ?? 'notify',
          trigger_condition: config,
          config,
          is_active:         true,
        })
      if (ruleErr) problems.push(`Regla «${name}»: ${reason(ruleErr)}.`)
      else created.rules++
    }

    return NextResponse.json({ ...imported, created, problems } satisfies ClubImportResult)
  } catch (e) {
    console.error('[club-import]', e)
    const error = imported
      ? `La importación se cortó, pero «${imported.clubName}» alcanzó a crearse. Revísalo en la lista antes de volver a subir el archivo.`
      : 'No se pudo leer el archivo. Descarga la plantilla de nuevo y copia ahí los datos.'
    return NextResponse.json({ error }, { status: 500 })
  }
}
