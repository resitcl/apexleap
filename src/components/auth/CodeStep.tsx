'use client'

import { useState, type FormEvent } from 'react'
import { Field, NewPassword, Problem } from '@/components/auth/fields'
import { Button } from '@/components/ui/button'
import { confirmCode, sendCode, type AccountResult, type CodePurpose } from '@/lib/actions/account'

const OFFLINE: AccountResult = { ok: false, error: 'No pudimos conectarnos. Revisa tu internet e inténtalo de nuevo.' }

/** Escribir el código que llegó al correo. Pide también la contraseña si todavía no la eligió. */
export function CodeStep({ purpose, email, slug, name, password: chosen = '', onDone }: {
  purpose: CodePurpose
  email: string
  slug?: string
  name?: string
  password?: string
  onDone: () => void
}) {
  const [code, setCode] = useState('')
  const [password, setPassword] = useState(chosen)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [resent, setResent] = useState(false)

  async function confirm(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const result = await confirmCode(purpose, { email, code, password, name }).catch(() => OFFLINE)
    if (result.ok) return onDone()
    setError(result.error)
    setBusy(false)
  }

  async function resend() {
    setBusy(true)
    setError('')
    setResent(false)
    const result = await sendCode(purpose, email, slug).catch(() => OFFLINE)
    if (result.ok) setResent(true)
    else setError(result.error)
    setBusy(false)
  }

  return (
    <form onSubmit={confirm} className="grid gap-4">
      <p className="text-muted-foreground">
        {purpose === 'signup' ? 'Enviamos un código a ' : 'Si hay una cuenta con ese correo, enviamos un código a '}
        <span className="font-medium break-words text-foreground">{email}</span>. Si no lo ves, revisa el correo no deseado.
      </p>
      <Field id="code" label="Código" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={12} value={code} onChange={setCode} />
      {!chosen && <NewPassword value={password} onChange={setPassword} />}
      <Problem>{error}</Problem>
      {resent && <p role="status" className="text-muted-foreground">Listo. Usa el último código que te llegó.</p>}
      <Button type="submit" className="h-11" disabled={busy}>{busy ? 'Un momento…' : 'Continuar'}</Button>
      <Button type="button" variant="ghost" className="h-11" disabled={busy} onClick={() => void resend()}>Enviar otro código</Button>
    </form>
  )
}
