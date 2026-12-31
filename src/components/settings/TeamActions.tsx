'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Copy, UserCog, UserMinus, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { linkUserToClub, removeUserFromClub } from '@/lib/actions/super-admin'
import { inviteUserToClub, removeTeamMember, revokeInvitation, updateTeamMemberRole } from '@/lib/actions/team'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { RadioField, TextField } from './fields'
import { RowMenu } from '@/components/ui/row-menu'
import { errorText } from '@/lib/error-text'
import type { SportVocab } from '@/lib/sport-vocab'
import { roleOptions, type TeamRole } from './team-roles'

/** Las acciones del equipo avisan los errores en su respuesta: aquí pasan a ser una excepción. */
async function check<T extends { ok: true }>(result: Promise<T | { ok: false; error: string }>): Promise<T> {
  const response = await result
  if (!response.ok) throw new Error(response.error)
  return response
}

export function InviteButton({ clubSlug, vocab }: { clubSlug: string; vocab: SportVocab }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><UserPlus />Invitar</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Invitar al equipo</DialogTitle>
            <DialogDescription>Recibe un correo para crear su cuenta y queda en tu equipo con el rol que elijas.</DialogDescription>
          </DialogHeader>
          <InviteForm clubSlug={clubSlug} vocab={vocab} onClose={close} />
        </DialogContent>
      </Dialog>
    </>
  )
}

function InviteForm({ clubSlug, vocab, onClose }: { clubSlug: string; vocab: SportVocab; onClose: () => void }) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<TeamRole | ''>('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!role) return
    setSaving(true)
    try {
      await check(inviteUserToClub(email.trim().toLowerCase(), role))
      toast.success(`Invitación enviada a ${email.trim()}`)
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo enviar la invitación. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  async function copyLink() {
    const link = `${window.location.origin}/${clubSlug}/signin`
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Enlace copiado')
    } catch {
      toast.error(`No se pudo copiar. El enlace es ${link}`)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <TextField label="Correo" type="email" required value={email} onChange={setEmail} placeholder="nombre@ejemplo.cl" />
      <RadioField label="Rol" options={roleOptions(vocab).filter((o) => o.value !== 'athlete')} value={role} onChange={setRole} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-muted px-3 py-2.5">
        <p className="min-w-0 flex-1 basis-56 text-muted-foreground">
          Si ya tiene cuenta en ApexLeap no recibe el correo: envíale el enlace de ingreso. Entra como {vocab.athlete.toLowerCase()} y después un administrador le cambia el rol.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={copyLink}><Copy />Copiar enlace</Button>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Enviando…' : 'Enviar invitación'}</Button>
      </DialogFooter>
    </form>
  )
}

export function MemberActions({ member, vocab, canChangeRole, canRemove, clubId }: {
  member: { userId: string; name: string; role: TeamRole }
  vocab: SportVocab
  /** Cambiar roles es solo de administradores, aunque un entrenador pueda gestionar el equipo. */
  canChangeRole: boolean
  /** Nadie puede quitarse a sí mismo de su club. */
  canRemove: boolean
  /** Solo en la administración general: el club que se está viendo. Sin él, es el de la sesión. */
  clubId?: string
}) {
  const [dialog, setDialog] = useState<'role' | 'remove' | null>(null)
  const close = () => setDialog(null)
  const athlete = vocab.athlete.toLowerCase()
  if (!canChangeRole && !canRemove) return null

  return (
    <>
      <RowMenu
        label={`Más acciones de ${member.name}`}
        items={[
          canChangeRole && { label: 'Cambiar rol', icon: UserCog, onSelect: () => setDialog('role') },
          canRemove && { label: 'Quitar acceso', icon: UserMinus, onSelect: () => setDialog('remove'), destructive: true },
        ]}
      />
      <Dialog open={dialog === 'role'} onOpenChange={close}>
        <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Rol de {member.name}</DialogTitle>
          </DialogHeader>
          <RoleForm
            role={member.role}
            vocab={vocab}
            save={(role) => clubId ? linkUserToClub(clubId, member.userId, role) : check(updateTeamMemberRole(member.userId, role))}
            onClose={close}
          />
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={dialog === 'remove'}
        onClose={close}
        title={`¿Quitar el acceso a ${member.name}?`}
        description={[
          'Deja de poder entrar de inmediato.',
          hasRecord(member.role) && `Su ficha de ${athlete} se mantiene.`,
          `Si vuelve a entrar con el enlace de ingreso, queda como ${athlete}.`,
        ].filter(Boolean).join(' ')}
        action="Quitar acceso"
        destructive
        run={() => clubId ? removeUserFromClub(clubId, member.userId) : check(removeTeamMember(member.userId))}
        done={`${member.name} ya no tiene acceso`}
        failed="No se pudo quitar el acceso. Inténtalo de nuevo."
      />
    </>
  )
}

/** Con estos roles la persona tiene ficha: aparece en la lista y en la asistencia. */
const hasRecord = (role: TeamRole) => role === 'athlete' || role === 'admin_athlete'

function RoleForm({ role: current, vocab, save, onClose }: {
  role: TeamRole
  vocab: SportVocab
  save: (role: TeamRole) => Promise<{ archived: string[] }>
  onClose: () => void
}) {
  const [role, setRole] = useState(current)
  const [saving, setSaving] = useState(false)
  const athlete = vocab.athlete.toLowerCase()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const { archived } = await save(role)
      toast.success(archived.length > 0 ? `Rol cambiado. Se archivó la ficha de ${archived.join(' y la de ')}.` : 'Rol cambiado')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo cambiar el rol. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <RadioField label="Rol" options={roleOptions(vocab)} value={role} onChange={setRole} />
      {hasRecord(current) && !hasRecord(role) && (
        <p className="text-warning">Si tiene ficha de {athlete}, se archiva: deja de aparecer en la lista y en la asistencia, y no se le cobran cuotas nuevas.</p>
      )}
      {!hasRecord(current) && hasRecord(role) && (
        <p className="text-muted-foreground">Queda con una ficha de {athlete}. Si ya tenía una, se recupera.</p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={saving || role === current}>{saving ? 'Guardando…' : 'Cambiar rol'}</Button>
      </DialogFooter>
    </form>
  )
}

export function RevokeInvitationButton({ id, email }: { id: string; email: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" aria-label={`Anular la invitación a ${email}`} onClick={() => setOpen(true)}>Anular</Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title="¿Anular la invitación?"
        description={`El enlace que recibió ${email} deja de servir.`}
        action="Anular invitación"
        destructive
        run={() => check(revokeInvitation(id))}
        done="Invitación anulada"
        failed="No se pudo anular la invitación. Inténtalo de nuevo."
      />
    </>
  )
}
