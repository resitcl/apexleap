import { FileText } from 'lucide-react'
import { MEDIA_ICONS, thumbnailOf, type MediaItem } from './media'

/** Un video, una foto o un documento que se abre aparte. La usan el portal y la página web del club. */
export function MediaTile({ item, detail }: {
  item: Pick<MediaItem, 'title' | 'type' | 'url' | 'thumbnail_url'> & { description?: string | null }
  /** Fecha o tema, bajo el título. */
  detail?: string
}) {
  const thumbnail = thumbnailOf(item)
  const Icon = MEDIA_ICONS[item.type] ?? FileText
  return (
    <li>
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group block rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl bg-foreground/6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {thumbnail && <img src={thumbnail} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
          {(!thumbnail || item.type === 'video') && (
            <span className="relative flex size-9 items-center justify-center rounded-full bg-background text-foreground md:size-11">
              <Icon aria-hidden className="size-4 md:size-5" />
            </span>
          )}
        </span>
        <span className="mt-2 line-clamp-2 font-medium break-words group-hover:underline">{item.title}</span>
        {detail && <span className="block text-muted-foreground">{detail}</span>}
        {item.description && <span className="block truncate text-muted-foreground">{item.description}</span>}
      </a>
    </li>
  )
}
