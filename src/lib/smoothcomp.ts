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

/** Lo que se usa de cada elemento del arreglo. La lista es ajena: cualquiera puede venir incompleto. */
type RawEvent = {
  id: number
  title: string
  url: string
  startdate: string
  enddate: string
  location_city: string | null
  location_country: string | null
  categoryGroups: string[] | null
}

/** Grupos de categorías de Smoothcomp. Sin kimono hay tres: lucha de sumisión, ADCC y no-gi. */
const GI = '1'
const NOGI = ['3', '4', '7']
/** Los cursos y seminarios se publican en la misma lista. */
const NOT_A_TOURNAMENT = /\b(curso|seminario|seminar|clinic)\b/i

const EVENT_URL = /^https:\/\/([a-z0-9-]+\.)?smoothcomp\.com\/\w+\/event\/(\d+)$/i

/** El campeonato al que lleva un enlace de Smoothcomp, o `null` si no es uno. */
export function tournamentIdIn(link: unknown): number | null {
  return (typeof link === 'string' && Number(EVENT_URL.exec(link.trim())?.[2])) || null
}

const LINKING_WORDS = new Set(['de', 'del', 'da', 'do', 'dos', 'das', 'la', 'las', 'los', 'y', 'e'])

/** Cada organizador escribe la ciudad a su manera: «ANCUD», «talagante». Las que ya mezclan ambas quedan igual. */
function cityName(raw: string | null): string {
  const city = raw?.trim() ?? ''
  if (city !== city.toUpperCase() && city !== city.toLowerCase()) return city
  return city.toLowerCase().replace(/\p{L}+/gu, (word, at: number) =>
    at > 0 && LINKING_WORDS.has(word) ? word : word[0].toUpperCase() + word.slice(1))
}

/** Los campeonatos que hay en la página, por fecha. */
export function parseTournaments(html: string): Tournament[] {
  const list = /var events = (\[.*\])/.exec(html)?.[1]
  if (!list) throw new Error('Smoothcomp cambió su página: no se encontró la lista de eventos')

  return (JSON.parse(list) as RawEvent[])
    .filter((e) => tournamentIdIn(e.url) && e.title && e.startdate && !NOT_A_TOURNAMENT.test(e.title))
    .map((e) => ({
      id: e.id,
      name: e.title.trim(),
      url: e.url,
      start: e.startdate,
      // Alguno se publica con el término antes del inicio.
      end: e.enddate > e.startdate ? e.enddate : e.startdate,
      city: cityName(e.location_city),
      // El Reino Unido viene por nación: `GB-SCT`.
      country: e.location_country?.slice(0, 2) ?? '',
      gi: !!e.categoryGroups?.includes(GI),
      nogi: !!e.categoryGroups?.some((group) => NOGI.includes(group)),
    }))
    .filter((t) => (t.gi || t.nogi) && /^[A-Z]{2}$/.test(t.country))
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name, 'es'))
}

/** «Con y sin kimono». */
export const modality = ({ gi, nogi }: Tournament) => (gi && nogi ? 'con y sin kimono' : gi ? 'con kimono' : 'sin kimono')
