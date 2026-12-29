'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { submitTrialRequest } from '@/lib/actions/landing'

const FAILED = 'No se pudo enviar la solicitud. Revisa tu conexión e inténtalo de nuevo.'

export function TrialForm({ clubId }: { clubId: string }) {
  const [form, setForm] = useState({ name: '', email: '', message: '' })
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((prev) => ({ ...prev, [key]: e.target.value }))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setStatus('sending')
    setError('')
    const result = await submitTrialRequest(clubId, form.name, form.email, form.message).catch(() => ({ ok: false as const, error: FAILED }))
    if (!result.ok) setError(result.error)
    setStatus(result.ok ? 'sent' : 'idle')
  }

  if (status === 'sent') {
    return (
      <div role="status" className="self-start rounded-xl border bg-card p-6">
        <p className="font-medium">Solicitud enviada</p>
        <p className="mt-1 text-muted-foreground">El club ya tiene tus datos para coordinar la clase contigo.</p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 text-sm">
      <div className="grid gap-1.5">
        <Label htmlFor="trial-name">Nombre</Label>
        <Input id="trial-name" required autoComplete="name" value={form.name} onChange={set('name')} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="trial-email">Correo</Label>
        <Input id="trial-email" type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="trial-message">Mensaje (opcional)</Label>
        <Textarea id="trial-message" rows={3} placeholder="Ej.: ¿Has entrenado antes? ¿Qué días te acomodan?" value={form.message} onChange={set('message')} />
      </div>
      {error && <p role="alert" className="text-danger">{error}</p>}
      <Button type="submit" size="lg" className="sm:justify-self-start" disabled={status === 'sending'}>
        {status === 'sending' ? 'Enviando…' : 'Pedir clase de prueba'}
      </Button>
    </form>
  )
}
