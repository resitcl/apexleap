import { Meter } from '@/components/ui/page-kit'
import { stepName, type BeltProgress, type Goal } from '@/lib/belt-progression'

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Cuánto lleva para su próximo grado y para el cinturón siguiente. */
export function BeltGoals({ progress, isOwn }: {
  progress: BeltProgress
  /** Lo está leyendo la propia persona, en su portal. */
  isOwn?: boolean
}) {
  const { next, belt, waitsForAge } = progress
  return (
    <div className="flex flex-col gap-4">
      <GoalMeter goal={next} />
      {/* Con cuatro grados, lo próximo ya es el cinturón. */}
      {next.stripes > 0 && <GoalMeter goal={belt} />}
      {waitsForAge && (
        <p className="text-muted-foreground">Ese cinturón se entrega desde el año en que {isOwn ? 'cumples' : 'cumple'} {waitsForAge}.</p>
      )}
    </div>
  )
}

function GoalMeter({ goal }: { goal: Goal }) {
  const { done, total, left } = goal
  const name = capitalize(stepName(goal))
  return (
    <div>
      <p className="mb-1.5 flex justify-between gap-3">
        <span className="font-medium">{name}</span>
        <span className="text-muted-foreground tabular-nums">{done} de {total} clases</span>
      </p>
      <Meter value={(done / total) * 100} tone={left === 0 ? 'success' : undefined} label={`${name}: ${done} de ${total} clases`} />
    </div>
  )
}
