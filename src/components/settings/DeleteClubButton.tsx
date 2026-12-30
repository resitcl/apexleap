'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { deleteClub } from '@/lib/actions/settings'
import { TextField } from './fields'
import { errorText } from '@/lib/error-text'

export function DeleteClubButton({ clubName, athletesLabel }: { clubName: string; athletesLabel: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [deleting, setDeleting] = useState(false)

  const matches = name.trim().toLowerCase() === clubName.trim().toLowerCase()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!matches) return
    setDeleting(true)
    try {
      await deleteClub(name)
      toast.success(`${clubName} se eliminó`)
      router.push('/')
    } catch (err) {
      toast.error(errorText(err, 'No se pudo eliminar. Inténtalo de nuevo.'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setName('') }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="text-danger hover:bg-danger-soft hover:text-danger">Eliminar</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>¿Eliminar {clubName}?</DialogTitle>
          <DialogDescription>
            Se borran para siempre {athletesLabel.toLowerCase()}, pagos, clases, documentos, inventario y todo lo demás. No se puede deshacer.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <TextField
            label={<span>Para confirmar, escribe <strong className="font-semibold">{clubName}</strong></span>}
            value={name}
            onChange={setName}
            autoComplete="off"
          />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={deleting} onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="destructive" disabled={!matches || deleting}>{deleting ? 'Eliminando…' : 'Eliminar para siempre'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
