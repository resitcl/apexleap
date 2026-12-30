import { isRosterTitular, partitionRosterByStarter } from '@/lib/roster-partition'
import type { RosterPerson } from './RosterPeople'

/** Descarga la lista de citados como planilla. */
export function exportRoster(roster: { name: string; match_date: string; opponent: string | null; venue: string | null }, people: RosterPerson[], competitionName: string | null) {
  const lines: string[] = []

  lines.push(`"${[competitionName, roster.name].filter(Boolean).join(' — ')}"`)
  lines.push(`"Fecha";"${new Date(roster.match_date + 'T12:00:00').toLocaleDateString('es-CL')}"`)
  if (roster.opponent) lines.push(`"Rival";"${roster.opponent}"`)
  if (roster.venue) lines.push(`"Sede";"${roster.venue}"`)
  lines.push('')
  lines.push('"N°";"Nombre";"Posición";"Titular/Suplente";"Capitán";"Estado"')

  const { titulares, suplentes } = partitionRosterByStarter(people)
  const pushRows = (list: RosterPerson[]) => {
    for (const p of list) {
      lines.push([
        `"${p.number ?? ''}"`,
        `"${p.athletes?.name ?? '—'}"`,
        `"${p.position ?? '—'}"`,
        `"${isRosterTitular(p.is_starter) ? 'Titular' : 'Suplente'}"`,
        `"${p.is_captain ? 'Sí' : 'No'}"`,
        `"${p.status === 'confirmed' ? 'Confirmado' : p.status === 'pending' ? 'Pendiente' : 'Descartado'}"`,
      ].join(';'))
    }
  }
  if (titulares.length) {
    lines.push('"--- Titulares ---"')
    pushRows(titulares)
  }
  if (suplentes.length) {
    lines.push('"--- Suplentes / reservas ---"')
    pushRows(suplentes)
  }

  // La marca inicial hace que Excel lea bien las tildes.
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `nomina-${roster.name.toLowerCase().replace(/\s+/g, '-')}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
