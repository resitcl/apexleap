import { createHash } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { mediaCategories, sameMediaKey, sourceOf, type MediaCategory, type MediaItem, type MediaType, type MediaVisibility } from '@/components/media/media'
import { paidDay } from '@/lib/billing-utils'
import { formatYmd, normalizeText } from '@/lib/payment-import-format'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { McpUserError, type McpClub } from './clubs'

/**
 * El contenido de las clases (la sección «Contenido»), en los mismos dos pasos que los cobros: se muestra un resumen con
 * una huella y se guarda solo si al confirmar la huella es la misma. Nada se borra desde aquí.
 */

export const CATEGORIES = {
  tecnica: 'technique', entrenamiento: 'training', competencia: 'match', mejores_momentos: 'highlight',
  analisis: 'analysis', evento: 'event', promocion: 'promo', fotos: 'photo', otro: 'other',
} as const satisfies Record<string, MediaCategory>
export const FORMATS = { video: 'video', foto: 'photo', documento: 'document' } as const satisfies Record<string, MediaType>
/** Sin «solo administradores»: en el panel, los profesores también ven lo que se marca así. */
export const AUDIENCES = { todos: 'public', alumnos: 'members', equipo: 'coaches' } as const satisfies Record<string, MediaVisibility>

const AUDIENCE_LABELS: Record<string, string> = { public: 'Todos', members: 'Solo alumnos', coaches: 'Solo el equipo técnico', private: 'Solo administradores' }
const FORMAT_LABELS: Record<string, string> = { video: 'Video', photo: 'Foto', document: 'Documento' }
const CATEGORY_LABELS = new Map<string, string>(mediaCategories(false).map(({ value, label }) => [value, label]))

interface Fields {
  enlace?: string
  titulo?: string
  fecha?: string
  categoria?: keyof typeof CATEGORIES
  formato?: keyof typeof FORMATS
  descripcion?: string
  quien_lo_ve?: keyof typeof AUDIENCES
  destacar?: boolean
}
export type ContentRequest =
  | ({ tipo: 'publicar'; enlace: string; titulo: string } & Fields)
  | ({ tipo: 'corregir'; contenido_id: string } & Fields)

type Row = MediaItem & { is_public: boolean | null }
type Values = Record<string, string | boolean | null>

interface Planned {
  /** El lugar que ocupa en lo pedido, desde 1. */
  row: number
  title: string
  details: string[]
  warnings: string[]
  /** Con `before` se corrige esa publicación; sin él, es una nueva. */
  before?: Row
  values: Values
}

class Refused extends Error {}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/**
 * Fecha propia, destacados y quién lo ve llegaron después que la tabla, y una base puede no tenerlos. Ahí el contenido
 * se ordena por el día en que se subió y lo ven todos: lo que dependa de eso se rechaza en vez de guardarse a medias.
 */
async function hasFullTable(): Promise<boolean> {
  const { error } = await createAdminClient().from('media_items').select('media_date, visibility, is_featured, source_type').limit(1)
  if (error && error.code !== '42703') throw new Error(error.message)
  return !error
}
/** Las categorías que acepta la tabla sin esa ampliación. */
const BASIC_CATEGORIES: MediaCategory[] = ['match', 'highlight', 'training', 'photo', 'other']

async function getContent(club: McpClub): Promise<Row[]> {
  const supabase = createAdminClient()
  return fetchAllRows((from, to) =>
    supabase.from('media_items').select('*', { count: 'exact' }).eq('club_id', club.id).order('id').range(from, to).returns<Row[]>(),
  )
}

const dayOf = (item: Row, { timeZone }: McpClub) => item.media_date ?? (item.created_at ? paidDay(item.created_at, timeZone) : null)

const describeItem = (item: Row, club: McpClub) => ({
  contenido_id: item.id,
  titulo: item.title,
  fecha: dayOf(item, club),
  categoria: CATEGORY_LABELS.get(item.category) ?? 'Otro',
  formato: FORMAT_LABELS[item.type] ?? 'Video',
  quien_lo_ve: AUDIENCE_LABELS[item.visibility ?? 'public'] ?? 'Todos',
  enlace: item.url,
  ...(item.description?.trim() && { descripcion: item.description.trim() }),
  ...(item.is_featured && { destacado: true }),
  ...(item.landing_featured && item.is_public && { en_la_pagina_web: true }),
})

const MAX_ITEMS = 100

/** Lo publicado entre dos fechas; sin fechas, lo de esta semana, de lunes a domingo. Un texto busca en todas. */
export async function listContent(club: McpClub, { desde, hasta, texto }: { desde?: string; hasta?: string; texto?: string }) {
  const week = weekOf(club.today)
  const searching = !!texto && !desde && !hasta
  const from = searching ? null : (desde ?? (hasta ? null : week.start))
  const to = searching ? null : (hasta ?? (desde ? null : week.end))
  if (from && to && from > to) throw new McpUserError('La fecha «desde» es posterior a «hasta».')

  const wanted = texto ? normalizeText(texto) : ''
  const found = (await getContent(club))
    .map((item) => ({ item, day: dayOf(item, club) ?? '' }))
    .filter(({ item, day }) => (!from || day >= from) && (!to || day <= to) && normalizeText(`${item.title} ${item.description ?? ''}`).includes(wanted))
    .sort((a, b) => b.day.localeCompare(a.day))
  return {
    hoy: club.today,
    ...(from && { desde: from }),
    ...(to && { hasta: to }),
    cantidad: found.length,
    contenido: found.slice(0, MAX_ITEMS).map(({ item }) => describeItem(item, club)),
    ...(found.length > MAX_ITEMS && { aviso: `Son muchos: se muestran los ${MAX_ITEMS} más recientes.` }),
  }
}

/** El lunes y el domingo de la semana de ese día. */
function weekOf(ymd: string) {
  const date = new Date(`${ymd}T12:00:00Z`)
  const shifted = (days: number) => new Date(date.getTime() + days * 86_400_000).toISOString().slice(0, 10)
  const sinceMonday = (date.getUTCDay() + 6) % 7
  return { start: shifted(-sinceMonday), end: shifted(6 - sinceMonday) }
}

const quoted = (text: string | null) => (text?.trim() ? `«${text.trim()}»` : 'nada')

function planOne(request: ContentRequest, row: number, items: Row[], full: boolean, club: McpClub): Planned {
  const before = request.tipo === 'corregir' ? items.find(({ id }) => id === request.contenido_id.toLowerCase()) : undefined
  if (request.tipo === 'corregir' && !before) throw new Refused('no hay un contenido con ese id en esta academia.')

  const values: Values = {}
  const details: string[] = []
  const warnings: string[] = []
  const name = request.titulo ? oneLine(request.titulo) : (before?.title ?? '')
  if (!name) throw new Refused('falta el título.')

  /** Anota un valor si es nuevo o distinto del que había. */
  const set = (column: string, value: string | boolean | null, was: string | boolean | null | undefined, label: string, show: (v: string | boolean | null) => string) => {
    if (before && (was ?? null) === value) return
    values[column] = value
    details.push(before ? `${label}: ${show(was ?? null)} → ${show(value)}` : `${label}: ${show(value)}`)
  }

  if (before) set('title', name, before.title, 'Título', (v) => quoted(v as string))
  else values.title = name

  const url = request.enlace?.trim()
  const day = request.fecha ?? (before ? undefined : club.today)
  if (url) {
    set('url', url, before?.url, 'Enlace', (v) => String(v))
    const twin = items.find((item) => item.id !== before?.id && sameMediaKey(item.url) === sameMediaKey(url))
    const twinDay = twin && dayOf(twin, club)
    if (twin && !before && twinDay === day) throw new Refused(`ese enlace ya está publicado ese día, como «${twin.title}».`)
    if (twin) warnings.push(`Ese mismo enlace ya está publicado como «${twin.title}» (${formatYmd(twinDay)})`)
  }

  if (day) {
    if (!full && (before || day !== club.today)) throw new Refused('en esta academia todavía no se puede elegir la fecha: el contenido queda en el día en que se sube.')
    if (full) set('media_date', day, before && dayOf(before, club), 'Fecha', (v) => formatYmd(v as string))
    if (day > club.today && (!before || values.media_date)) warnings.push('La fecha todavía no llega, pero se ve desde que se guarda')
  }

  const category = request.categoria ? CATEGORIES[request.categoria] : before ? undefined : 'training'
  if (category) {
    if (!full && !BASIC_CATEGORIES.includes(category)) {
      throw new Refused('esa categoría todavía no se puede usar en esta academia. Sirven: entrenamiento, competencia, mejores_momentos, fotos y otro.')
    }
    set('category', category, before?.category, 'Categoría', (v) => CATEGORY_LABELS.get(String(v)) ?? 'Otro')
  }

  const link = url ?? before!.url
  const source = sourceOf(link)
  if (source !== 'external' && request.formato && request.formato !== 'video') throw new Refused('un enlace de YouTube o Vimeo siempre es un video.')
  const format = source !== 'external' ? 'video' : request.formato ? FORMATS[request.formato] : url ? formatOf(url) : undefined
  if (format) set('type', format, before?.type, 'Qué es', (v) => FORMAT_LABELS[String(v)] ?? 'Video')
  if (url && full) values.source_type = source

  if (request.descripcion !== undefined) {
    const text = request.descripcion.trim() || null
    if (before || text) set('description', text, before?.description, 'Descripción', (v) => quoted(v as string | null))
  }

  const audience = request.quien_lo_ve ? AUDIENCES[request.quien_lo_ve] : before ? undefined : 'public'
  if (audience) {
    if (!full && audience !== 'public') throw new Refused('en esta academia todavía no se puede elegir quién lo ve: lo verían todos.')
    if (full) set('visibility', audience, before?.visibility ?? (before && 'public'), 'Quién lo ve', (v) => AUDIENCE_LABELS[String(v)] ?? 'Todos')
    else details.push('Quién lo ve: Todos')
    // La página web solo muestra lo que además es público.
    if (!before || values.visibility) values.is_public = audience !== 'coaches'
    if (before?.landing_featured && before.is_public && values.is_public === false) details.push('También deja de verse en la página web')
  }

  if (request.destacar !== undefined && (before || request.destacar)) {
    if (!full) throw new Refused('en esta academia todavía no se puede destacar contenido.')
    set('is_featured', request.destacar, before?.is_featured ?? false, 'Destacado', (v) => (v ? 'sí, aparece primero' : 'no'))
  }

  if (Object.keys(values).length === 0 || (before && details.length === 0)) throw new Refused('ya está así: no hay nada que corregir.')
  return { row, title: before ? `Corregir «${before.title}»` : `Publicar «${name}»`, details, warnings, before, values }
}

/** Qué es un enlace que no es de YouTube ni de Vimeo, según cómo termina. */
function formatOf(url: string): MediaType {
  const path = new URL(url).pathname
  if (/\.(jpe?g|png|webp|gif|avif|heic)$/i.test(path)) return 'photo'
  return /\.(pdf|docx?|pptx?|xlsx?)$/i.test(path) ? 'document' : 'video'
}

async function planContent(club: McpClub, requests: ContentRequest[]) {
  const [items, full] = await Promise.all([getContent(club), hasFullTable()])
  const planned: Planned[] = []
  const errors: string[] = []
  const seen = new Set<string>()

  requests.forEach((request, index) => {
    const row = index + 1
    const name = request.titulo ? `«${oneLine(request.titulo)}»` : `Cambio ${row}`
    const key = request.tipo === 'corregir' ? request.contenido_id.toLowerCase() : `${sameMediaKey(request.enlace)} ${request.fecha ?? club.today}`
    if (seen.has(key)) return errors.push(`${name}: repite otro de la lista.`)
    seen.add(key)
    try {
      planned.push(planOne(request, row, items, full, club))
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      errors.push(`${name}: ${error.message}`)
    }
  })

  // Lo que había antes también cuenta: si alguien lo cambió en el panel entre medio, el resumen ya no vale.
  const changes = planned.map(({ before, values }) => ({ id: before?.id, was: before && Object.keys(values).map((key) => before[key as keyof Row] ?? null), values }))
  const code = createHash('sha256').update(JSON.stringify([club.id, changes])).digest('hex').slice(0, 16)
  return { planned, errors, code }
}

export async function previewContent(club: McpClub, requests: ContentRequest[]) {
  const { planned, errors, code } = await planContent(club, requests)
  if (errors.length > 0) return { listo: false, problemas: errors, que_hacer: 'No se guardó nada. Resuelve esto con la persona y vuelve a preparar la lista completa.' }
  return {
    listo: true,
    academia: club.name,
    cambios: planned.map(({ row, title, details, warnings }) => ({ numero: row, cambio: title, detalle: details, ...(warnings.length > 0 && { avisos: warnings }) })),
    correos: 'No se le avisa por correo a nadie.',
    codigo: code,
    que_hacer: 'Todavía no se guardó nada. Muestra este resumen completo, con sus avisos, y espera a que la persona diga que sí.',
  }
}

export async function saveContent(club: McpClub, userId: string, requests: ContentRequest[], code: string) {
  const plan = await planContent(club, requests)
  if (plan.errors.length > 0) return { guardado: false, problemas: plan.errors, que_hacer: 'No se guardó nada. Vuelve a preparar los cambios.' }
  if (plan.code !== code) {
    return {
      guardado: false,
      problemas: ['Lo que se iba a guardar no es igual a lo que se mostró: cambió la lista, o alguien tocó ese contenido en Apex.'],
      que_hacer: 'No se guardó nada. Prepara los cambios de nuevo y vuelve a pedir el sí.',
    }
  }

  const supabase = createAdminClient()
  const failed = new Set<number>()
  const touched = new Set<string>()
  const fail = (rows: number[], error: { message: string }) => {
    console.error('[mcp] contenido', rows, error.message)
    rows.forEach((row) => failed.add(row))
  }

  // Lo nuevo entra junto: o queda toda la semana publicada, o nada.
  const added = plan.planned.filter(({ before }) => !before)
  if (added.length > 0) {
    // Con las mismas columnas en todas: en una inserción de varias, la que falta se guardaría vacía.
    const rows = added.map(({ values }) => ({ description: null, ...values, club_id: club.id, created_by: userId }))
    const featured = rows.some((row) => 'is_featured' in row)
    const { data, error } = await supabase
      .from('media_items')
      .insert(featured ? rows.map((row) => ({ is_featured: false, ...row })) : rows)
      .select('id')
    if (error) fail(added.map(({ row }) => row), error)
    else data.forEach(({ id }) => touched.add(id))
  }

  for (const { row, before, values } of plan.planned) {
    if (!before) continue
    const { data, error } = await supabase.from('media_items').update(values).eq('id', before.id).eq('club_id', club.id).select('id')
    if (error || data.length === 0) fail([row], error ?? { message: 'ya no existe' })
    else touched.add(before.id)
  }

  revalidatePath('/dashboard', 'layout')

  return {
    guardado: failed.size === 0,
    hechos: plan.planned.filter(({ row }) => !failed.has(row)).map(({ title }) => title),
    ...(failed.size > 0 && { fallaron: plan.planned.filter(({ row }) => failed.has(row)).map(({ title }) => `${title}. No se pudo guardar.`) }),
    como_quedaron: (await getContent(club)).filter(({ id }) => touched.has(id)).map((item) => describeItem(item, club)),
  }
}
