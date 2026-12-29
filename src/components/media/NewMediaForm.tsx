'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { createMediaItem } from '@/lib/actions/media'
import { sourceOf, type MediaCategory, type MediaType, type MediaVisibility } from './media'

/** Agrega un enlace al archivo del club. Lo que se está viendo (mes, tipo, categoría) viene puesto. */
export function NewMediaForm({ date, type = 'video', category = 'other', categories, peopleLabel }: {
  /** Fecha que se propone, AAAA-MM-DD. */
  date: string
  type?: MediaType
  category?: MediaCategory
  categories: { value: MediaCategory; label: string }[]
  /** «alumnos», «jugadores»… */
  peopleLabel: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const blank = {
    url: '', title: '', thumbnail_url: '', description: '',
    type, category, media_date: date, visibility: 'public' as MediaVisibility, is_featured: false,
  }
  const [form, setForm] = useState(blank)

  const set = (patch: Partial<typeof blank>) => setForm((prev) => ({ ...prev, ...patch }))
  const url = form.url.trim()
  const source = sourceOf(url)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!url || !form.title.trim()) { toast.error('Pega el enlace y escribe un título'); return }
    setLoading(true)
    try {
      await createMediaItem({
        title: form.title.trim(),
        // Un enlace de YouTube o Vimeo siempre es un video; en los demás se elige.
        type: source === 'external' ? form.type : 'video',
        category: form.category,
        url,
        is_public: true,
        is_featured: form.is_featured,
        visibility: form.visibility,
        tags: [],
        source_type: source,
        thumbnail_url: form.thumbnail_url.trim() || null,
        description: form.description.trim() || null,
        media_date: form.media_date || null,
        season_id: null,
        match_id: null,
        event_id: null,
        duration: null,
      })
      toast.success('Contenido agregado')
      router.refresh()
      setOpen(false)
      setForm(blank)
    } catch {
      toast.error('No se pudo agregar el contenido. Revisa el enlace e inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button type="button" onClick={() => { set({ type, category, media_date: date }); setOpen(true) }}>
        <Plus />
        Agregar contenido
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Agregar contenido</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <label className="grid content-start gap-1.5 sm:col-span-2">
              <span className="leading-none font-medium">Enlace</span>
              <input type="url" value={form.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://" className="field w-full" />
              <span className="text-xs text-muted-foreground">De YouTube, Vimeo, Google Drive u otro sitio.</span>
            </label>
            {url && source === 'external' && (
              <label className="grid content-start gap-1.5 sm:col-span-2">
                <span className="leading-none font-medium">Qué es</span>
                <select value={form.type} onChange={(e) => set({ type: e.target.value as MediaType })} className="field w-full">
                  <option value="video">Video</option>
                  <option value="photo">Foto</option>
                  <option value="document">Documento</option>
                </select>
              </label>
            )}
            <label className="grid content-start gap-1.5 sm:col-span-2">
              <span className="leading-none font-medium">Título</span>
              <input value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Ej.: pase de guardia, clase del martes" className="field w-full" />
            </label>
            <label className="grid content-start gap-1.5">
              <span className="leading-none font-medium">Categoría</span>
              <select value={form.category} onChange={(e) => set({ category: e.target.value as MediaCategory })} className="field w-full">
                {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
            <label className="grid content-start gap-1.5">
              <span className="leading-none font-medium">Fecha</span>
              <input type="date" value={form.media_date} onChange={(e) => set({ media_date: e.target.value })} className="field w-full" />
            </label>
            <label className="grid content-start gap-1.5 sm:col-span-2">
              <span className="leading-none font-medium">Quién lo ve</span>
              <select value={form.visibility} onChange={(e) => set({ visibility: e.target.value as MediaVisibility })} className="field w-full">
                <option value="public">Todos</option>
                <option value="members">Solo {peopleLabel} del club</option>
                <option value="coaches">Solo el equipo técnico</option>
                <option value="private">Solo administradores</option>
              </select>
            </label>
            {url && source !== 'youtube' && (
              <label className="grid content-start gap-1.5 sm:col-span-2">
                <span className="leading-none font-medium">Imagen de portada (opcional)</span>
                <input type="url" value={form.thumbnail_url} onChange={(e) => set({ thumbnail_url: e.target.value })} placeholder="Enlace a una imagen" className="field w-full" />
              </label>
            )}
            <label className="grid content-start gap-1.5 sm:col-span-2">
              <span className="leading-none font-medium">Descripción (opcional)</span>
              <textarea value={form.description} onChange={(e) => set({ description: e.target.value })} rows={2} className="field field-area w-full resize-none" />
            </label>
            <label className="flex min-h-11 items-center gap-3 sm:col-span-2 md:min-h-9">
              <input type="checkbox" checked={form.is_featured} onChange={(e) => set({ is_featured: e.target.checked })} className="size-4 shrink-0 accent-primary" />
              Destacar: aparece primero para los {peopleLabel}
            </label>
            <DialogFooter className="mt-1 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={loading}>Cancelar</Button>
              <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : 'Agregar'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
