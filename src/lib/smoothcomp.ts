import { isYmd } from '@/lib/belt-progression'
import { daysBetweenYmd } from '@/lib/billing-utils'

/**
 * Los campeonatos de jiu-jitsu que publica Smoothcomp.
 *
 * Basta una página, la de próximos eventos: trae los de todo el mundo en un arreglo (`var events = […]`), con
 * su nombre, fecha, ciudad y modalidades. El detalle de cada uno y los perfiles con resultados piden una
 * verificación a los programas, así que no se leen: para eso se enlaza a Smoothcomp.
 *
 * Aquí está lo que se entiende de esa página; la consulta, en `@/lib/tournaments`.
 */

export const SMOOTHCOMP_URL = 'https://smoothcomp.com/en/events/upcoming'

export type Tournament = {
  /** El que lleva en su dirección de Smoothcomp. */
  id: number
  name: string
  url: string
  /** Primer y último día, AAAA-MM-DD. */
  start: string
  end: string
  city: string
  /** Código de dos letras: `CL`. */
  country: string
  gi: boolean
  nogi: boolean
}

/** Grupos de categorías de Smoothcomp. Sin kimono hay tres: lucha de sumisión, ADCC y no-gi. */
const GI = '1'
const NOGI = ['3', '4', '7']
/** Los cursos y seminarios se publican en la misma lista. */
const NOT_A_TOURNAMENT = /\b(curso|seminario|seminar|clinic)\b/i
/** También los pases y las ligas, que duran meses. Un campeonato toma unos pocos días. */
const MAX_DAYS = 10

const EVENT_URL = /^https:\/\/([a-z0-9-]+\.)?smoothcomp\.com\/\w+\/event\/(\d+)$/i

/** El campeonato al que lleva un enlace de Smoothcomp, o `null` si no es uno. */
export function tournamentIdIn(link: unknown): number | null {
  return (typeof link === 'string' && Number(EVENT_URL.exec(link.trim())?.[2])) || null
}

const LINKING_WORDS = new Set(['de', 'del', 'da', 'do', 'dos', 'das', 'la', 'las', 'los', 'y', 'e'])

/** Cada organizador escribe la ciudad a su manera: «ANCUD», «talagante». Las que ya mezclan ambas quedan igual. */
function cityName(city: string): string {
  if (city !== city.toUpperCase() && city !== city.toLowerCase()) return city
  return city.toLowerCase().replace(/\p{L}+/gu, (word, at: number) =>
    at > 0 && LINKING_WORDS.has(word) ? word : word[0].toUpperCase() + word.slice(1))
}

/** El arreglo `events` de la página. Se busca dónde cierra contando corchetes: en los textos también puede haber. */
function eventsIn(html: string): unknown[] {
  const opening = /var events\s*=\s*\[/.exec(html)
  if (!opening) return []
  const start = opening.index + opening[0].length - 1
  let depth = 0
  let inText = false
  for (let i = start; i < html.length; i++) {
    const char = html[i]
    if (inText) {
      if (char === '\\') i++
      else if (char === '"') inText = false
    } else if (char === '"') inText = true
    else if (char === '[') depth++
    else if (char === ']' && --depth === 0) return JSON.parse(html.slice(start, i + 1))
  }
  return []
}

const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '')

/** Un elemento de la lista. Es ajena: cualquiera puede venir incompleto o no ser un campeonato, y entonces es `null`. */
function readTournament(raw: unknown): Tournament | null {
  const event = (raw ?? {}) as Record<string, unknown>
  const url = text(event.url)
  const id = tournamentIdIn(url)
  const name = text(event.title)
  const start = text(event.startdate).slice(0, 10)
  const lastDay = text(event.enddate).slice(0, 10)
  // Alguno se publica con el término antes del inicio.
  const end = isYmd(lastDay) && lastDay > start ? lastDay : start
  // El Reino Unido viene por nación: `GB-SCT`.
  const country = text(event.location_country).slice(0, 2)
  const groups = Array.isArray(event.categoryGroups) ? event.categoryGroups.map(String) : []
  const gi = groups.includes(GI)
  const nogi = groups.some((group) => NOGI.includes(group))

  if (!id || !name || !isYmd(start) || !(gi || nogi) || !/^[A-Z]{2}$/.test(country)) return null
  if (NOT_A_TOURNAMENT.test(name) || daysBetweenYmd(start, end) >= MAX_DAYS) return null
  return { id, name, url, start, end, city: cityName(text(event.location_city)), country, gi, nogi }
}

/** Los campeonatos que hay en la página, por fecha. */
export function parseTournaments(html: string): Tournament[] {
  const tournaments = eventsIn(html).map(readTournament).filter((t) => t !== null)
  // Siempre hay alguno en el mundo: si no aparece ninguno, lo que cambió es la página.
  if (tournaments.length === 0) throw new Error('Smoothcomp cambió su página: no se encontraron campeonatos')
  return tournaments.sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name, 'es'))
}

/** «Con y sin kimono». */
export const modality = ({ gi, nogi }: Tournament) => (gi && nogi ? 'con y sin kimono' : gi ? 'con kimono' : 'sin kimono')
