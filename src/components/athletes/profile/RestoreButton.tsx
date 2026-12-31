'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { RestoreDialog } from '../MembershipDialogs'

/** Botón del aviso de baja que encabeza la ficha. */
export function RestoreButton(props: { athleteId: string; person: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" className="text-foreground" onClick={() => setOpen(true)}>Reactivar</Button>
      <RestoreDialog {...props} open={open} onClose={() => setOpen(false)} />
    </>
  )
}
