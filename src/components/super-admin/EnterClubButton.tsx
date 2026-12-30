'use client'

import { useState, type ComponentProps } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { superAdminEnterClub } from '@/lib/actions/super-admin'
import { errorText } from '@/lib/error-text'

/** Abre el panel de un club, con un rol de administración si todavía no era parte de él. */
export function EnterClubButton({ clubId, clubName, children = 'Entrar', ...props }: { clubId: string; clubName: string } & ComponentProps<typeof Button>) {
  const [entering, setEntering] = useState(false)

  async function enter() {
    setEntering(true)
    try {
      await superAdminEnterClub(clubId)
      // Recarga completa: así ninguna pantalla guardada del club anterior queda a la vista.
      window.location.href = '/dashboard'
    } catch (err) {
      toast.error(errorText(err, 'No se pudo entrar al club. Inténtalo de nuevo.'))
      setEntering(false)
    }
  }

  return (
    <Button type="button" aria-label={`Entrar a ${clubName}`} disabled={entering} onClick={enter} {...props}>
      {entering ? 'Entrando…' : children}
    </Button>
  )
}
