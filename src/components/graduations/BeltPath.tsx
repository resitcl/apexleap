import { Belt } from '@/components/athlete/belt-visual'
import { capitalize } from '@/components/graduations/BeltGoals'
import { isHigher, MAX_STRIPES, stepName, type BeltProgress, type Graduation, type Rank } from '@/lib/belt-progression'
import { formatDay } from '@/lib/format'
import { cn } from '@/lib/utils'

const longDate = (ymd: string) => formatDay(ymd, { day: 'numeric', month: 'short', year: 'numeric' })

/** Todos los pasos de un cinturón: los que ya recibió, en el que va y los que faltan. */
export function BeltPath({ rank, progress, graduations }: { rank: Rank; progress: BeltProgress; graduations: Graduation[] }) {
  const { next, belt, steps } = progress
  const path: Rank[] = [
    ...Array.from({ length: MAX_STRIPES + 1 }, (_, stripes) => ({ belt: rank.belt, stripes })),
    { belt: belt.belt, stripes: 0 },
  ]

  return (
    <ol>
      {path.map((step) => {
        const received = !isHigher(step, rank)
        const isNext = step.belt === next.belt && step.stripes === next.stripes
        const date = received && graduations.find((g) => g.belt === step.belt && g.stripes === step.stripes)?.date
        return (
          <li
            key={`${step.belt}${step.stripes}`}
            aria-current={isNext ? 'step' : undefined}
            className={cn('flex min-h-12 items-center gap-3 border-t border-row px-5 py-2 md:px-6', isNext && 'bg-primary-soft')}
          >
            <span className={cn(!received && !isNext && 'opacity-40')}><Belt {...step} small /></span>
            <span className={cn('min-w-0 flex-1', received || isNext ? 'font-medium' : 'text-muted-foreground')}>{capitalize(stepName(step))}</span>
            <span className="shrink-0 text-muted-foreground tabular-nums">
              {received
                ? date ? longDate(date) : 'Recibido'
                : isNext ? `${next.done} de ${next.total}` : `${step.stripes > 0 ? steps.stripe : steps.belt} clases`}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
