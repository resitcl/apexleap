'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CodeStep } from '@/components/auth/CodeStep'
import { Field } from '@/components/auth/fields'
import { Button } from '@/components/ui/button'
import { DialogBody, DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { sendCode, updateAccountName } from '@/lib/actions/account'
import { useShell } from './shell-context'

/** «Tu cuenta»: el nombre y la contraseña con que se entra. */
export function AccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <FormDialog open={open} onClose={onClose} title="Tu cuenta">
      <AccountForm onClose={onClose} />
    </FormDialog>
  )
}

function AccountForm({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const { user } = useShell()
  // Sin nombre, el menú muestra el correo: no es lo que hay que corregir.
  const [name, setName] = useState(user.name === user.email || user.name === 'Tu cuenta' ? '' : user.name)
  const [changing, setChanging] = useState(false)
  const [sending, setSending] = useState(false)

  async function save() {
    const result = await updateAccountName(name)
    if (!result.ok) throw new Error(result.error)
    toast.success('Nombre guardado')
    router.refresh()
    onClose()
  }

  async function changePassword() {
    setSending(true)
    const result = await sendCode('recovery', user.email ?? '').catch(() => null)
    setSending(false)
    if (result?.ok) setChanging(true)
    else toast.error(result?.error ?? 'No pudimos enviar el código. Inténtalo de nuevo.')
  }

  if (changing && user.email) {
    return (
      <DialogBody>
        <CodeStep
          purpose="recovery"
          email={user.email}
          onDone={() => { toast.success('Contraseña guardada. Se cerró tu sesión en otros equipos.'); onClose() }}
        />
      </DialogBody>
    )
  }

  return (
    <DialogForm run={save} failed="No se pudo guardar tu nombre. Inténtalo de nuevo." submit="Guardar" onCancel={onClose}>
      <div className="grid gap-5">
        <Field id="account-name" label="Nombre y apellido" autoComplete="name" value={name} onChange={setName} />
        <div>
          <p className="font-medium">Correo</p>
          <p className="mt-0.5 break-words text-muted-foreground">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-row pt-5">
          <div className="min-w-0 flex-1 basis-48">
            <p className="font-medium">Contraseña</p>
            <p className="mt-0.5 text-muted-foreground">Te enviaremos un código a tu correo para elegir otra.</p>
          </div>
          <Button type="button" variant="outline" disabled={sending} onClick={() => void changePassword()}>{sending ? 'Enviando…' : 'Cambiar'}</Button>
        </div>
      </div>
    </DialogForm>
  )
}
