'use client'

import { useState } from 'react'
import { Power } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { setClubActive } from '@/lib/actions/super-admin'

/** Desactivar un club o volver a activarlo. Va dentro del menú «Más» de su ficha. */
export function ClubActiveButton({ clubId, clubName, isActive }: { clubId: string; clubName: string; isActive: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}><Power />{isActive ? 'Desactivar club' : 'Activar club'}</Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={isActive ? `¿Desactivar ${clubName}?` : `¿Activar ${clubName}?`}
        description={isActive
          ? 'Se cierran su página de ingreso, la inscripción y su página web. Quienes ya son parte del club siguen entrando a su cuenta.'
          : 'Vuelven a funcionar su página de ingreso, la inscripción y su página web.'}
        action={isActive ? 'Desactivar club' : 'Activar club'}
        destructive={isActive}
        run={() => setClubActive(clubId, !isActive)}
        done={isActive ? 'Club desactivado' : 'Club activado'}
        failed="No se pudo guardar el cambio. Inténtalo de nuevo."
      />
    </>
  )
}
