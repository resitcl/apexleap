'use client'

import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { playable } from './media'

/** Reproduce el video en un diálogo. Lo que no se puede reproducir aquí se abre en otra pestaña. */
export function MediaPlayerDialog({ title, url, className, children }: {
  title: string
  url: string
  className?: string
  children: ReactNode
}) {
  const source = playable(url)

  if (!source) {
    return <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${title}`} className={className}>{children}</a>
  }

  return (
    <Dialog>
      <DialogTrigger aria-label={`Ver ${title}`} className={className}>{children}</DialogTrigger>
      <DialogContent aria-describedby={undefined} className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="truncate">{title}</DialogTitle>
        </DialogHeader>
        <div className="aspect-video overflow-hidden rounded-lg bg-black">
          {source.kind === 'iframe' ? (
            <iframe
              src={source.src}
              title={title}
              className="size-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          ) : (
            <video className="size-full" src={source.src} controls autoPlay playsInline />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
