'use client'

import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { plural } from '@/lib/format'
import { competitionWords, type SportVocab } from '@/lib/sport-vocab'
import { COMPETITION_STATUSES, competitionType } from './labels'

export type ExportableCompetition = {
  name: string
  type: string
  status: string
  sport: string | null
  location: string | null
  start_date: string
  end_date: string | null
  rosters: { roster_athletes: { athletes: { name: string } | null }[] | null }[] | null
}

/** Descarga como planilla las competencias que cumplen los filtros, no solo las de la página visible. */
export function ExportCompetitionsButton({ competitions, vocab }: { competitions: ExportableCompetition[]; vocab: SportVocab }) {
  const words = competitionWords(vocab)

  function exportAll() {
    const date = (ymd: string | null) => (ymd ? new Date(ymd + 'T12:00:00').toLocaleDateString('es-CL') : '')
    const headers = ['Nombre', 'Tipo', 'Estado', 'Deporte', 'Lugar', 'Inicio', 'Fin', vocab.rosters, 'Total Participantes', 'Participantes']
    const rows = competitions.map((c) => {
      const rosters = c.rosters ?? []
      const names = [...new Set(rosters.flatMap((r) => r.roster_athletes ?? []).flatMap((ra) => ra.athletes?.name || []))]
      return [
        c.name,
        competitionType(c.type) ?? c.type,
        COMPETITION_STATUSES.find((s) => s.value === c.status)?.label ?? c.status,
        c.sport ?? '',
        c.location ?? '',
        date(c.start_date),
        date(c.end_date),
        String(rosters.length),
        String(names.length),
        names.join('; '),
      ]
    })
    const csv = [headers, ...rows].map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n')

    // La marca inicial hace que Excel lea bien las tildes.
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${words.many}-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(plural(competitions.length, `${words.one} exportad${words.o}`, `${words.many} exportad${words.o}s`))
  }

  return <Button type="button" variant="outline" onClick={exportAll} disabled={!competitions.length}><Download />Exportar</Button>
}
