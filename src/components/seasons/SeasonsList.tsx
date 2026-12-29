'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { dateRange } from '@/components/competitions/labels'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { errorText } from '@/lib/error-text'
import { RowMenu } from '@/components/ui/row-menu'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { RowList, rowClass } from '@/components/ui/page-kit'
import { deleteSeason, setActiveSeason } from '@/lib/actions/seasons'
import type { SportVocab } from '@/lib/sport-vocab'

type Season = {
  id: string
  name: string
  start_date: string
  end_date: string
  is_active: boolean
  description: string | null
}

export function SeasonsList({ seasons, vocab }: { seasons: Season[]; vocab: SportVocab }) {
  const router = useRouter()
  const [activating, setActivating] = useState<string | null>(null)
  // La temporada se conserva al cerrar: el título todavía se ve mientras la ventana se va.
  const [confirming, setConfirming] = useState(false)
  const [chosen, setChosen] = useState<Season | null>(null)

  async function activate(season: Season) {
    setActivating(season.id)
    try {
      await setActiveSeason(season.id)
      toast.success(`${season.name} es la temporada activa`)
      router.refresh()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo activar la temporada. Inténtalo de nuevo.'))
    }
    setActivating(null)
  }

  return (
    <>
      <RowList>
        {seasons.map((s) => (
          <li key={s.id} className={rowClass}>
            <div className="min-w-0 flex-1 basis-48">
              <p className="truncate font-medium">{s.name}</p>
              <p className="text-muted-foreground">{dateRange(s.start_date, s.end_date)}</p>
              {s.description && <p className="truncate text-muted-foreground">{s.description}</p>}
            </div>
            {s.is_active ? <Badge>Activa</Badge> : (
              <div className="flex items-center gap-1">
                <Button type="button" variant="outline" size="sm" disabled={activating !== null} onClick={() => activate(s)} className="max-md:h-11">
                  {activating === s.id ? 'Activando…' : 'Activar'}
                </Button>
                <RowMenu
                  label={`Acciones de ${s.name}`}
                  items={[{ label: 'Eliminar', icon: Trash2, onSelect: () => { setChosen(s); setConfirming(true) }, destructive: true }]}
                />
              </div>
            )}
          </li>
        ))}
      </RowList>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`¿Eliminar «${chosen?.name}»?`}
        description={`Sus ${vocab.competitions.toLowerCase()} no se borran: quedan sin temporada. Esto no se puede deshacer.`}
        action="Eliminar temporada"
        destructive
        run={async () => {
          if (!chosen) return
          await deleteSeason(chosen.id)
          router.refresh()
        }}
        done="Temporada eliminada"
        failed="No se pudo eliminar la temporada. Inténtalo de nuevo."
      />
    </>
  )
}
