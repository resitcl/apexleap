'use client'

import { useState } from 'react'
import { ExternalLink, Globe, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { deleteMediaItem, toggleMediaLandingFeatured } from '@/lib/actions/media'

/** Abrir, mostrar en la página web y eliminar, en el «…» de cada tarjeta. */
export function MediaActions({ id, title, url, onWebsite }: { id: string; title: string; url: string; onWebsite: boolean }) {
  const [confirming, setConfirming] = useState(false)

  async function toggleWebsite() {
    const saving = toast.loading('Guardando…')
    // Si se corta la conexión la acción falla sin responder: el aviso de «Guardando…» no se puede quedar pegado.
    const result = await toggleMediaLandingFeatured(id, !onWebsite).catch(() => ({ ok: false }))
    if (!result.ok) { toast.error('No se pudo guardar el cambio. Inténtalo de nuevo.', { id: saving }); return }
    toast.success(onWebsite ? 'Ya no se ve en la página web' : 'Ahora se ve en la página web', { id: saving })
  }

  return (
    <>
      <RowMenu
        label={`Acciones para ${title}`}
        items={[
          { label: 'Abrir en otra pestaña', icon: ExternalLink, onSelect: () => window.open(url, '_blank', 'noopener,noreferrer') },
          { label: onWebsite ? 'Quitar de la web' : 'Mostrar en la web', icon: Globe, onSelect: toggleWebsite },
          { label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => setConfirming(true) },
        ]}
      />

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`¿Eliminar ${title}?`}
        description="Deja de verse aquí y en el portal. El video o archivo original sigue donde está."
        action="Eliminar"
        destructive
        run={() => deleteMediaItem(id)}
        done="Contenido eliminado"
        failed="No se pudo eliminar el contenido. Inténtalo de nuevo."
      />
    </>
  )
}
