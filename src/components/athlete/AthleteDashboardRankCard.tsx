import type { CSSProperties } from 'react'
import { BeltSVG, getBeltColor, isLightBelt } from '@/components/athlete/belt-visual'
import { getSportFieldDisplayValue } from '@/lib/sport-fields'

const BELT_SPORTS = ['Jiu-Jitsu', 'Karate', 'Taekwondo', 'Judo'] as const

function parseStripes(raw: unknown): number {
  if (typeof raw === 'number' && !Number.isNaN(raw)) return Math.min(4, Math.max(0, Math.floor(raw)))
  if (typeof raw === 'string') {
    const n = parseInt(raw, 10)
    if (!Number.isNaN(n)) return Math.min(4, Math.max(0, n))
  }
  return 0
}

const BELT_ES: Record<string, string> = {
  white: 'Cinta Blanca',
  blue: 'Cinta Azul',
  purple: 'Cinta Violeta',
  brown: 'Cinta Café',
  black: 'Cinta Negra',
  'red/black': 'Cinta Roja/Negra',
  'red/white': 'Cinta Roja/Blanca',
  red: 'Cinta Roja',
}

interface Props {
  sportType: string | null
  beltLevel: string | null
  stripesRaw: unknown
  jerseyNumber?: number | string | null
  preferredPosition?: string | null
}

/**
 * Card "Rango actual" del dashboard atleta. Para academias de BJJ muestra cinta SVG + franjas.
 */
const TEAM_SPORTS = ['Fútbol', 'Básquetbol', 'Vóley', 'Rugby', 'Hockey', 'Handball', 'Waterpolo'] as const

export function AthleteDashboardRankCard({
  sportType,
  beltLevel,
  stripesRaw,
  jerseyNumber,
  preferredPosition,
}: Props) {
  const isBeltSport = sportType && BELT_SPORTS.includes(sportType as (typeof BELT_SPORTS)[number])
  const isTeamSport = !!sportType && TEAM_SPORTS.includes(sportType as (typeof TEAM_SPORTS)[number])
  const isBjj = sportType === 'Jiu-Jitsu'
  const stripes = parseStripes(stripesRaw)
  const beltKey = beltLevel?.toLowerCase() ?? ''

  const displayTitle =
    beltLevel && sportType
      ? getSportFieldDisplayValue(sportType, 'belt', beltLevel) || BELT_ES[beltKey] || beltLevel
      : null

  const accent = beltLevel ? getBeltColor(beltLevel) : '#444'
  const isLightBeltColor = beltLevel ? isLightBelt(beltLevel) : false

  if (isTeamSport) {
    const shirtNumber =
      jerseyNumber === null || jerseyNumber === undefined || String(jerseyNumber).trim() === ''
        ? '?'
        : String(jerseyNumber)
    const positionLabel =
      preferredPosition && preferredPosition.trim().length > 0
        ? preferredPosition
        : 'Sin posición asignada'

    return (
      <div className="rounded-xl bg-card p-6 border border-border flex flex-col w-full lg:w-64 lg:shrink-0">
        <div className="flex items-start justify-between mb-4">
          <p className="text-xs font-semibold text-muted-foreground">Ficha de jugador</p>
          <div className="w-10 h-10 rounded-lg bg-muted/50 flex items-center justify-center shrink-0">
            <span className="text-base">🏀</span>
          </div>
        </div>
        <div className="space-y-2.5">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Dorsal</p>
            <p className="text-2xl font-semibold leading-tight text-foreground">#{shirtNumber}</p>
          </div>
          <div className="pt-2 border-t border-border">
            <p className="text-xs font-semibold text-muted-foreground">Posición</p>
            <p className="text-sm font-semibold text-foreground">{positionLabel}</p>
          </div>
        </div>
      </div>
    )
  }

  if (!beltLevel || !isBeltSport) {
    return (
      <div className="rounded-xl bg-card p-6 border border-border flex flex-col w-full lg:w-64 lg:shrink-0">
        <div className="flex items-start justify-between mb-4">
          <p className="text-xs font-semibold text-muted-foreground">Rango actual</p>
          <div className="w-10 h-10 rounded-lg bg-muted/50 flex items-center justify-center shrink-0">
            <span className="text-base">🥋</span>
          </div>
        </div>
        <p className="text-sm text-muted-foreground font-medium">Sin rango asignado</p>
      </div>
    )
  }

  const svgInstanceId = `dash-rank-${beltLevel}-${stripes}`.replace(/[^a-zA-Z0-9_-]/g, '')

  return (
    <div
      className={`rounded-xl p-6 border flex flex-col w-full lg:min-w-[280px] lg:max-w-[340px] lg:shrink-0 lg:h-full overflow-hidden ${
        isBjj
          ? 'border-primary/30 bg-gradient-to-br from-card via-card to-primary/10'
          : 'border-border bg-card'
      }`}
      style={
        isBjj && beltLevel
          ? ({
              boxShadow: `0 0 0 1px ${accent}22, 0 18px 40px -24px ${accent}55`,
            } as CSSProperties)
          : undefined
      }
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">Rango actual</p>
          {isBjj && (
            <p className="text-xs font-semibold text-primary mt-1">Jiu-Jitsu</p>
          )}
        </div>
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border border-border"
          style={{ backgroundColor: `${accent}35` }}
        >
          <span className="text-base leading-tight" aria-hidden>
            🏅
          </span>
        </div>
      </div>

      {/* Cinta + franjas */}
      <div
        className={`rounded-lg p-3 mb-4 -mx-1 ring-1 ring-border ${
          isLightBeltColor
            ? 'bg-muted'
            : 'bg-muted/50'
        }`}
      >
        <BeltSVG belt={beltLevel} stripes={stripes} instanceId={svgInstanceId} className="w-full h-auto max-h-[72px]" />
        <div className="flex items-center justify-center gap-1.5 mt-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 max-w-8 rounded-full transition-colors ${
                i < stripes
                  ? 'bg-primary dark:bg-white'
                  : 'bg-muted'
              }`}
              title={i < stripes ? 'Grado' : 'Sin grado'}
            />
          ))}
        </div>
      </div>

      <div className="flex-1 flex flex-col min-h-0">
        <p className="text-2xl font-semibold leading-tight text-foreground">
          {displayTitle}
        </p>
        {!isBjj && (
          <p className="text-xs text-muted-foreground mt-1 font-mono">{beltLevel}</p>
        )}
      </div>
    </div>
  )
}
