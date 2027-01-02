import { FileText, ImageIcon, Play } from 'lucide-react'
import type { MediaInput } from '@/lib/actions/media'

/** Un video, una foto o un documento, tal como lo entrega `getMediaItems`. */
export interface MediaItem {
  id: string
  title: string
  type: string
  category: string
  url: string
  thumbnail_url: string | null
  description: string | null
  media_date: string | null
  created_at: string | null
  visibility?: string | null
  is_featured?: boolean | null
  /** Se muestra en la página web del club. */
  landing_featured?: boolean | null
}

export type MediaType = MediaInput['type']
export type MediaCategory = MediaInput['category']
export type MediaVisibility = MediaInput['visibility']

/** Los clubes de deportes individuales no juegan partidos: su contenido de competencia se llama así. */
export const mediaCategories = (isTeamSport: boolean): { value: MediaCategory; label: string }[] => [
  { value: 'match', label: isTeamSport ? 'Partido' : 'Competencia' },
  { value: 'highlight', label: 'Mejores momentos' },
  { value: 'training', label: 'Entrenamiento' },
  { value: 'technique', label: 'Técnica' },
  { value: 'analysis', label: 'Análisis' },
  { value: 'event', label: 'Evento' },
  { value: 'promo', label: 'Promoción' },
  { value: 'photo', label: 'Fotos' },
  { value: 'other', label: 'Otro' },
]

/** También los Shorts y las transmisiones, que es como se comparten los videos desde el celular. */
const youtubeId = (url: string) => url.match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/)?.[1]
const vimeoId = (url: string) => url.match(/vimeo\.com\/(\d+)/)?.[1]

/** Dos enlaces al mismo video dan lo mismo, aunque estén escritos distinto. */
export const sameMediaKey = (url: string): string => youtubeId(url) ?? vimeoId(url) ?? url.trim().replace(/\/$/, '')

/** Ícono de cada tipo de contenido, para cuando no hay imagen. */
export const MEDIA_ICONS: Record<string, typeof Play | undefined> = { video: Play, photo: ImageIcon, document: FileText }

/** Imagen de la tarjeta: la que se puso a mano, la propia foto o, en los videos de YouTube, la del video. */
export function thumbnailOf(item: Pick<MediaItem, 'type' | 'url' | 'thumbnail_url'>): string | null {
  if (item.thumbnail_url) return item.thumbnail_url
  if (item.type === 'photo' && /\.(jpe?g|png|webp|gif|avif)(\?.*)?$/i.test(item.url)) return item.url
  const id = item.type === 'video' && youtubeId(item.url)
  return id ? `https://img.youtube.com/vi/${id}/mqdefault.jpg` : null
}

/** Cómo se reproduce un enlace sin salir de la app, o `null` si hay que abrirlo aparte. */
export function playable(url: string): { kind: 'iframe' | 'video'; src: string } | null {
  const youtube = youtubeId(url)
  if (youtube) return { kind: 'iframe', src: `https://www.youtube.com/embed/${youtube}?autoplay=1&rel=0` }
  const vimeo = vimeoId(url)
  if (vimeo) return { kind: 'iframe', src: `https://player.vimeo.com/video/${vimeo}?autoplay=1` }
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) return { kind: 'video', src: url }
  return null
}

export function sourceOf(url: string): 'youtube' | 'vimeo' | 'external' {
  if (url.includes('youtube.com') || url.includes('youtu.be')) return 'youtube'
  if (url.includes('vimeo.com')) return 'vimeo'
  return 'external'
}
