import { subscriptionStatus } from '@/components/subscriptions/status'
import { ATHLETE_STATUS_LABELS, HEALTH_LABELS } from '@/lib/athlete-rules'
import { isBjj, rankName, readGraduations } from '@/lib/belt-progression'
import { dmy } from '@/lib/csv'
import { formatTournamentPlacingLine } from '@/lib/martial-arts-tournament-results'
import { paymentMethodLabel } from '@/lib/payment-methods'
import { paymentRowTone } from '@/lib/payment-status'
import { getSportConfig, getSportFieldDisplayValue, isMartialArtsAcademySport, parseTournamentHistory } from '@/lib/sport-fields'
import type { AthleteProfile } from './data'

/** La ficha completa como filas de una planilla: datos, planes, pagos, asistencia y lo propio de su deporte. */
export function profileSheet(profile: AthleteProfile, today: string, sport: string | null): (string | number)[][] {
  const { subscriptions, payments, visits, technicalMeta: meta } = profile
  const sportRows = (getSportConfig(sport)?.fields ?? []).flatMap((field) => {
    const value = getSportFieldDisplayValue(sport, field.key, meta[field.key])
    return value ? [[field.label, value]] : []
  })
  const block = (title: string, headers: string[], rows: (string | number)[][]) =>
    rows.length > 0 ? [[''], [title], headers, ...rows] : []

  return [
    ['Nombre', profile.name],
    ['Correo', profile.email ?? ''],
    ['Teléfono', profile.phone ?? ''],
    ['RUT o documento', profile.document ?? ''],
    ['Nacimiento', dmy(profile.birthDate)],
    ['Contacto de emergencia', [profile.emergencyContact, profile.emergencyPhone].filter(Boolean).join(', ')],
    ['Estado', ATHLETE_STATUS_LABELS[profile.status] ?? profile.status],
    ['Salud', HEALTH_LABELS[profile.health] ?? profile.health],
    ...sportRows,
    ['Notas', profile.notes],
    ['Planilla generada el', dmy(today)],
    ...block('Graduaciones', ['Fecha', 'Cinturón', 'Clases que llevaba'], (isBjj(sport) ? readGraduations(meta) : []).map((g) => [
      dmy(g.date), rankName(g), g.classes ?? '',
    ])),
    ...block('Campeonatos', ['Fecha', 'Nombre', 'Resultados'], (isMartialArtsAcademySport(sport) ? parseTournamentHistory(meta) : []).map((t) => [
      dmy(t.date ?? null), t.event_name,
      t.results?.map((placing) => formatTournamentPlacingLine(sport!, placing)).join('; ') || t.achievements || '',
    ])),
    ...block('Planes', ['Plan', 'Estado', 'Desde', 'Hasta'], subscriptions.map((s) => [
      s.plan?.name ?? '', subscriptionStatus(s.status).label, dmy(s.start_date), dmy(s.end_date),
    ])),
    ...block('Pagos', ['Concepto', 'Monto', 'Estado', 'Vencimiento', 'Pagado el', 'Medio de pago'], payments.map((p) => [
      p.concept, Number(p.amount), paymentRowTone(p.status).label, dmy(p.due_date), dmy(p.paid_at),
      p.payment_method ? paymentMethodLabel(p.payment_method) : '',
    ])),
    ...block('Asistencia', ['Fecha', 'Clase', 'Válida'], visits.map((v) => [dmy(v.day), v.className ?? '', v.valid ? 'Sí' : 'No'])),
  ]
}
