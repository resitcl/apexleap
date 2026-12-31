'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Copy, UserPlus } from 'lucide-react'
import { TextField, RadioField } from '@/components/settings/fields'
import { roleOptions, withArchived, type TeamRole } from '@/components/settings/team-roles'
import type { SportVocab } from '@/lib/sport-vocab'
import { Button } from '@/components/ui/button'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { giveClubAccess } from '@/lib/actions/super-admin'

/** Suma una cuenta a un club, buscándola por su correo. */
export function GiveAccessButton({ clubId, clubSlug, vocab }: { clubId: string; clubSlug: string; vocab: SportVocab }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><UserPlus />Dar acceso</Button>
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Dar acceso al club"
        description="A quien ya tiene cuenta en ApexLeap. Queda con el rol que elijas de inmediato."
      >
        <GiveAccessForm clubId={clubId} clubSlug={clubSlug} vocab={vocab} onClose={() => setOpen(false)} />
      </FormDialog>
    </>
  )
}

function GiveAccessForm({ clubId, clubSlug, vocab, onClose }: { clubId: string; clubSlug: string; vocab: SportVocab; onClose: () => void }) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<TeamRole | ''>('')

  async function save() {
    if (!role) return
    const { found, archived } = await giveClubAccess(clubId, email, role)
    if (!found) throw new Error('Nadie tiene cuenta con ese correo. Envíale el enlace para que la cree y después cámbiale el rol aquí.')
    toast.success(withArchived(`${email.trim()} ya tiene acceso`, archived))
    onClose()
  }

  async function copyLink() {
    const link = `${window.location.origin}/${clubSlug}/signup`
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Enlace copiado')
    } catch {
      toast.error(`No se pudo copiar. El enlace es ${link}`)
    }
  }

  return (
    <DialogForm run={save} failed="No se pudo dar acceso. Inténtalo de nuevo." submit="Dar acceso" onCancel={onClose}>
      <div className="space-y-4">
        <TextField label="Correo" type="email" required value={email} onChange={setEmail} placeholder="nombre@ejemplo.cl" />
        <RadioField label="Rol" options={roleOptions(vocab)} value={role} onChange={setRole} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-muted px-3 py-2.5">
          <p className="min-w-0 flex-1 basis-56 text-muted-foreground">
            ¿Todavía no tiene cuenta? Envíale el enlace de inscripción del club: entra como {vocab.athlete.toLowerCase()} y aquí le cambias el rol.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={copyLink}><Copy />Copiar enlace</Button>
        </div>
      </div>
    </DialogForm>
  )
}
