import { FileText, ImageIcon, Play } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { formatDay } from '@/lib/format'
import { effectiveMediaDay } from '@/lib/media-archive'
import { MediaActions } from './MediaActions'
import { MediaPlayerDialog } from './MediaPlayerDialog'
import { thumbnailOf, type MediaItem } from './media'

const TYPE_ICON: Record<string, typeof Play> = { video: Play, photo: ImageIcon }
/** Solo se avisa cuando los alumnos no lo ven. */
const HIDDEN_FROM_PEOPLE: Record<string, string> = { coaches: 'Solo equipo técnico', private: 'Solo administradores' }

export function MediaCard({ item, today, category }: { item: MediaItem; today: string; category?: string }) {
  const day = effectiveMediaDay(item)
  const date = day && formatDay(day, { day: 'numeric', month: 'short', ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })
  const thumbnail = thumbnailOf(item)
  const Icon = TYPE_ICON[item.type] ?? FileText
  const details = [date, category, HIDDEN_FROM_PEOPLE[item.visibility ?? '']]

  return (
    <li className="flex flex-col overflow-hidden rounded-xl border bg-card">
      <MediaPlayerDialog
        title={item.title}
        url={item.url}
        className="relative flex aspect-video w-full cursor-pointer items-center justify-center bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        {thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbnail} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
        )}
        {(!thumbnail || item.type === 'video') && (
          <span className="relative flex size-11 items-center justify-center rounded-full bg-background text-foreground">
            <Icon aria-hidden className="size-5" />
          </span>
        )}
      </MediaPlayerDialog>
      <div className="flex flex-1 items-start gap-2 py-3 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 font-medium break-words">{item.title}</h3>
          <p className="text-muted-foreground">{details.filter(Boolean).join(' · ')}</p>
          {item.description && <p className="mt-1 line-clamp-2 break-words text-muted-foreground">{item.description}</p>}
          {(item.is_featured || item.landing_featured) && (
            <p className="mt-2 flex flex-wrap gap-1.5">
              {item.is_featured && <Badge variant="secondary">Destacado</Badge>}
              {item.landing_featured && <Badge variant="secondary">En la página web</Badge>}
            </p>
          )}
        </div>
        <MediaActions id={item.id} title={item.title} url={item.url} onWebsite={!!item.landing_featured} />
      </div>
    </li>
  )
}
