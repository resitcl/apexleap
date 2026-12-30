import { auth } from '@clerk/nextjs/server'
import { getClubId, getClubMembershipRole, hasClubCapability } from '@/lib/actions/club-context'
import { createAdminClient } from '@/lib/supabase/admin'
import { getOpenAI } from '@/lib/openai-client'
import { isBjj, rankName, stepName } from '@/lib/belt-progression'
import { addDaysYmd, formatInClubZone, paidDay, startOfDayInTimeZone, todayYmd } from '@/lib/billing-utils'
import { getClubTimeZone } from '@/lib/club-timezone'
import { getGraduationList, isReady } from '@/lib/graduations'
import { getSportVocab } from '@/lib/sport-vocab'

const PAGE_LABELS: Record<string, string> = {
  '/dashboard':              'Inicio (resumen general)',
  '/dashboard/athletes':     'Alumnos',
  '/dashboard/graduations':  'Alumnos: graduaciones (cuánto le falta a cada alumno para su próximo grado y cinturón según sus asistencias; «Configurar clases» define cuántas pide cada uno y «Graduar» entrega grados y cinturones a uno o a varios)',
  '/dashboard/tournaments':  'Campeonatos (los próximos que publica Smoothcomp, por país; «Vamos» lo deja en el calendario a la vista de los alumnos; muestra qué alumnos van y las medallas de los últimos 12 meses)',
  '/dashboard/payments':     'Cobros: pagos',
  '/dashboard/subscriptions':'Cobros: suscripciones',
  '/dashboard/plans':        'Cobros: planes',
  '/dashboard/attendance':   'Clases: asistencia',
  '/dashboard/calendar':     'Clases: calendario',
  '/dashboard/documents':    'Alumnos: documentos',
  '/dashboard/finances':     'Finanzas: ingresos, gastos y balance',
  '/dashboard/inventory':    'Inventario',
  '/dashboard/coach':        'Clases: vista de quien enseña',
  '/dashboard/rosters':      'Nóminas y convocatorias',
  '/dashboard/stats':        'Reportes',
  '/dashboard/competitions': 'Competencias y torneos',
  '/dashboard/media':        'Comunicación: contenido',
  '/dashboard/rules':        'Configuración: reglas',
}

export async function POST(req: Request) {
  const { userId } = await auth()
  if (!userId) return new Response('Unauthorized', { status: 401 })

  let membershipRole: string
  try {
    membershipRole = await getClubMembershipRole()
  } catch {
    return new Response('Club no encontrado', { status: 404 })
  }
  if (membershipRole === 'athlete') {
    return new Response('El asistente IA solo está disponible para administración y cuerpo técnico.', { status: 403 })
  }

  if (!process.env.OPENAI_API_KEY) {
    return new Response(
      'La clave OPENAI_API_KEY no está configurada. Agrégala en tu archivo .env.local para activar el asistente.',
      { status: 503 }
    )
  }

  const { message, pagePath, history } = await req.json() as {
    message: string
    pagePath: string
    history: Array<{ role: 'user' | 'assistant'; content: string }>
  }

  const supabase = createAdminClient()

  // El mismo club en que se comprobó el rol: hay quien administra más de uno.
  const clubId = await getClubId()

  const timeZone = await getClubTimeZone()
  const today = todayYmd(timeZone)
  const todayStart = startOfDayInTimeZone(today, timeZone).toISOString()
  const tomorrowStart = startOfDayInTimeZone(addDaysYmd(today, 1), timeZone).toISOString()

  // Lo de dinero, solo a quien puede ver Cobros y Finanzas.
  const finances = await hasClubCapability('finances')

  const [clubRes, athletesRes, paymentsRes, competitionsRes, subsRes, attendanceTodayRes, financesRes, schedulesRes, categoriesRes, suppliersRes] = await Promise.all([
    supabase.from('clubs').select('name, sport_type, description').eq('id', clubId).single(),
    supabase.from('athletes').select('id, name, status, health_status').eq('club_id', clubId).limit(200),
    finances ? supabase.from('payments').select('id, amount, status, due_date, paid_at, concept, athletes(name)').eq('club_id', clubId).order('created_at', { ascending: false }).limit(300) : null,
    supabase.from('competitions').select('id, name, start_date, location, type, status').eq('club_id', clubId).order('start_date', { ascending: false }).limit(30),
    finances ? supabase.from('subscriptions').select('id, status, end_date, plans(name), athletes(name)').eq('club_id', clubId).eq('status', 'active').order('end_date', { ascending: true }).limit(100) : null,
    supabase.from('attendance').select('id, checked_in_at, athletes(name)').eq('club_id', clubId).gte('checked_in_at', todayStart).lt('checked_in_at', tomorrowStart).limit(100),
    finances ? supabase.from('expenses').select('id, amount, category, concept, date').eq('club_id', clubId).order('date', { ascending: false }).limit(50) : null,
    supabase.from('schedules').select('id, name, day_of_week, start_time, end_time, capacity').eq('club_id', clubId).eq('is_active', true).limit(30),
    supabase.from('club_categories').select('id, name, color, description, is_active').eq('club_id', clubId).order('sort_order'),
    finances ? supabase.from('suppliers').select('id, name, category, is_active').eq('club_id', clubId).eq('is_active', true).limit(50) : null,
  ])

  const clubName   = clubRes.data?.name ?? 'el club'
  const sportType  = clubRes.data?.sport_type ?? null
  const athletes   = athletesRes.data ?? []
  const payments   = paymentsRes?.data ?? []
  const competitions = competitionsRes.data ?? []
  const activeSubs = subsRes?.data ?? []
  const checkedInToday = attendanceTodayRes.data ?? []
  const expenses   = financesRes?.data ?? []
  const schedules  = schedulesRes.data ?? []
  const categories = categoriesRes.data ?? []
  const suppliers  = suppliersRes?.data ?? []

  // Vocabulary from sport type
  const jiuJitsu = isBjj(sportType)
  const place = jiuJitsu ? 'la academia' : 'el club'
  const vocab = getSportVocab(sportType)
  const athleteWord = vocab.athletes.toLowerCase()

  const overduePayments = payments.filter((p) => p.status === 'overdue')
  const activeAthletes  = athletes.filter((a) => a.status === 'active')
  const expiringSubs    = activeSubs.filter((s) => s.end_date && s.end_date <= addDaysYmd(today, 7))

  const athletesSummary = athletes.map((a) => `- ${a.name} (${a.status}, salud: ${a.health_status ?? 'N/A'})`).join('\n')

  const paymentsSummary = payments.slice(0, 100).map((p) => {
    const name = (p.athletes as { name?: string } | null)?.name ?? 'Desconocido'
    let daysOverdue = ''
    if (p.status === 'overdue' && p.due_date) {
      const diff = Math.floor((Date.now() - new Date(p.due_date).getTime()) / 86400000)
      daysOverdue = ` (${diff} días mora)`
    }
    return `- ${name}: $${p.amount} [${p.status}${daysOverdue}] vence:${p.due_date ?? '-'} pagado:${p.paid_at ? paidDay(p.paid_at, timeZone) : 'no'} concepto:${p.concept ?? '-'}`
  }).join('\n')

  const competitionsSummary = competitions.length > 0
    ? competitions.map((c) => `- ${c.name} | tipo:${c.type ?? '-'} | estado:${c.status ?? '-'} | fecha:${c.start_date} | lugar:${c.location ?? '-'}`).join('\n')
    : 'Sin competencias registradas'

  const subsSummary = activeSubs.length > 0
    ? activeSubs.slice(0, 50).map((s) => {
        const name = (s.athletes as { name?: string } | null)?.name ?? 'Desconocido'
        const plan = (s.plans as { name?: string } | null)?.name ?? '-'
        return `- ${name}: plan "${plan}" vence:${s.end_date ?? '-'}`
      }).join('\n')
    : 'Sin suscripciones activas'

  const attendanceSummary = checkedInToday.length > 0
    ? checkedInToday.map((a) => {
        const name = (a.athletes as { name?: string } | null)?.name ?? 'Desconocido'
        return `- ${name} (${formatInClubZone(a.checked_in_at, { hour: '2-digit', minute: '2-digit' }, timeZone)})`
      }).join('\n')
    : 'Nadie se ha chequeado hoy aún'

  const expensesSummary = expenses.length > 0
    ? expenses.map((e) => `- $${e.amount} | ${e.category ?? '-'} | ${e.concept} | ${e.date ?? '-'}`).join('\n')
    : 'Sin egresos registrados'

  const schedulesSummary = schedules.length > 0
    ? schedules.map((s) => `- ${s.name ?? 'Sesión'} | día ${s.day_of_week ?? '-'} | ${s.start_time ?? '-'}–${s.end_time ?? '-'} | capacidad:${s.capacity ?? 'ilimitada'}`).join('\n')
    : 'Sin horarios configurados'

  const graduations = jiuJitsu ? await getGraduationList().catch(() => []) : []
  // Vienen primero quienes están más cerca.
  const graduationsSummary = graduations.slice(0, 200).map(({ name, rank, progress }) => {
    if (!rank) return `- ${name}: falta registrar su cinturón`
    const next = progress && `${progress.next.done} de ${progress.next.total} clases para su ${stepName(progress.next)}${progress.ready ? ' (listo para graduar)' : ''}`
    return `- ${name}: ${[rankName(rank), next].filter(Boolean).join('; ')}`
  }).join('\n')

  const moneySummary = finances
    ? `═══ PAGOS (${payments.length} registros · ${overduePayments.length} vencidos) ═══
${paymentsSummary}

═══ SUSCRIPCIONES (${activeSubs.length} activas · ${expiringSubs.length} vencen esta semana) ═══
${subsSummary}

═══ EGRESOS RECIENTES ═══
${expensesSummary}

═══ PROVEEDORES (${suppliers.length} activos) ═══
${suppliers.length > 0 ? suppliers.map((s) => `- ${s.name} [${s.category ?? 'otro'}]`).join('\n') : 'Sin proveedores registrados'}`
    : `═══ PAGOS, SUSCRIPCIONES, GASTOS Y PROVEEDORES ═══
Esta persona no tiene acceso a esta información. Si pregunta por ella, dile que la vea con la administración.`

  const pageLabel = PAGE_LABELS[pagePath] ?? pagePath

  const systemPrompt = `Eres el asistente de IA de "${clubName}", ${jiuJitsu ? 'una academia de jiu-jitsu' : `un club de ${sportType ?? 'deporte'}`}.
Ayudas a administradores y profesores a gestionar ${place}. Responde SIEMPRE en español, de forma concisa y directa.
Habla de «${athleteWord}» y de «${vocab.coachPlural.toLowerCase()}», que es como se les llama en este deporte.

FECHA HOY: ${today}
PÁGINA ACTUAL: ${pageLabel}

═══ ${athleteWord.toUpperCase()} (${athletes.length} total · ${activeAthletes.length} activos) ═══
${athletesSummary}

${graduations.length > 0 ? `═══ GRADUACIONES (${graduations.filter(isReady).length} listos para graduar) ═══\n${graduationsSummary}\n\n` : ''}═══ CHECK-INS HOY (${checkedInToday.length} presentes) ═══
${attendanceSummary}

${moneySummary}

═══ COMPETENCIAS / CAMPEONATOS (${competitions.length}) ═══
${competitionsSummary}

═══ HORARIOS / SESIONES ═══
${schedulesSummary}

═══ CATEGORÍAS (${categories.length}) ═══
${categories.length > 0 ? categories.map((c) => `- ${c.name}${c.description ? ` (${c.description})` : ''}${!c.is_active ? ' [inactiva]' : ''}`).join('\n') : 'Sin categorías definidas'}

INSTRUCCIONES:
- Sé preciso con nombres, montos y fechas de los datos reales de ${clubName}
- Para pagos vencidos siempre indica monto exacto y días de mora
- Para la página actual (${pageLabel}), explica cómo funciona si te lo piden
- Si no tienes el dato exacto, dilo claramente
- Escribe texto simple: sin Markdown (ni asteriscos ni almohadillas), sin tablas y sin emojis. Para enumerar usa guiones
- Respuestas breves (máx 200 palabras salvo que pidan resumen completo)`

  const stream = await getOpenAI().chat.completions.create({
    model: 'gpt-4o-mini',
    stream: true,
    messages: [
      { role: 'system', content: systemPrompt },
      ...history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: message },
    ],
    max_tokens: 400,
    temperature: 0.6,
  })

  const encoder = new TextEncoder()
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of stream) {
          const text = chunk.choices[0]?.delta?.content ?? ''
          if (text) controller.enqueue(encoder.encode(text))
        }
      } finally {
        controller.close()
      }
    },
  })

  return new Response(readable, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
