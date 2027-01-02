'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { CodeStep } from '@/components/auth/CodeStep'
import { Field, NewPassword, Problem } from '@/components/auth/fields'
import { Button } from '@/components/ui/button'
import { sendCode, signIn, type AccountResult, type CodePurpose } from '@/lib/actions/account'

const FAILED = 'No pudimos conectarnos. Revisa tu internet e inténtalo de nuevo.'
const LINK = 'rounded-sm font-medium text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50'

export type AuthFormProps = {
  mode: 'signin' | 'signup'
  /** Adónde va con la sesión abierta. */
  to: string
  /** Entrar con Google; `null` si no está configurado. */
  google: string | null
  /** La página para crear cuenta o para iniciar sesión, según cuál sea esta. */
  otherHref?: string
  /** El club por el que entra: su nombre va en el correo con el código. */
  slug?: string
  googleFailed?: boolean
  /** En vez de ir a `to`, para seguir en la misma pantalla. */
  onDone?: () => void
}

type Step = { at: 'form' } | { at: 'forgot' } | { at: 'code'; purpose: CodePurpose }

/** Iniciar sesión, crear una cuenta o recuperar la contraseña. */
export function AuthForm({ mode, to, google, otherHref, slug, googleFailed, onDone }: AuthFormProps) {
  const [step, setStep] = useState<Step>({ at: 'form' })
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(googleFailed ? 'No pudimos entrar con Google. Inténtalo de nuevo o usa tu correo.' : '')

  const isSignUp = mode === 'signup'
  const go = (next: Step) => { setError(''); setStep(next) }
  const finish = onDone ?? (() => window.location.assign(to))

  async function run(e: FormEvent, work: () => Promise<AccountResult>, done: () => void) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const result = await work().catch((): AccountResult => ({ ok: false, error: FAILED }))
    if (result.ok) return done()
    setBusy(false)
    if (result.next === 'code') go({ at: 'code', purpose: 'signup' })
    else setError(result.error)
  }

  if (step.at === 'code') {
    return (
      <Frame title={step.purpose === 'signup' ? 'Confirma tu correo' : 'Elige una contraseña nueva'}>
        <CodeStep purpose={step.purpose} email={email} slug={slug} name={name} password={password} onDone={finish} />
        <Foot><button type="button" className={LINK} onClick={() => { setPassword(''); setBusy(false); go({ at: 'form' }) }}>Volver</button></Foot>
      </Frame>
    )
  }

  if (step.at === 'forgot') {
    return (
      <Frame title="Recupera tu contraseña" detail="Te enviaremos un código a tu correo para que elijas otra.">
        <form
          className="grid gap-4"
          onSubmit={(e) => void run(e, () => sendCode('recovery', email, slug), () => { setBusy(false); setPassword(''); go({ at: 'code', purpose: 'recovery' }) })}
        >
          <Field id="email" label="Correo" type="email" autoComplete="username" autoFocus value={email} onChange={setEmail} />
          <Problem>{error}</Problem>
          <Button type="submit" className="h-11" disabled={busy}>{busy ? 'Enviando…' : 'Enviar código'}</Button>
        </form>
        <Foot><button type="button" className={LINK} onClick={() => go({ at: 'form' })}>Volver</button></Foot>
      </Frame>
    )
  }

  return (
    <Frame title={isSignUp ? 'Crea tu cuenta' : 'Inicia sesión'}>
      {google && (
        <>
          <Button asChild variant="outline" className="h-11 w-full">
            <a href={google}><GoogleMark /> Continuar con Google</a>
          </Button>
          <div className="my-5 flex items-center gap-3 text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">o</div>
        </>
      )}
      <form
        className="grid gap-4"
        onSubmit={(e) => void (isSignUp
          ? run(e, () => sendCode('signup', email, slug), () => { setBusy(false); go({ at: 'code', purpose: 'signup' }) })
          : run(e, () => signIn({ email, password, slug }), finish))}
      >
        {isSignUp && <Field id="name" label="Nombre y apellido" autoComplete="name" value={name} onChange={setName} />}
        <Field id="email" label="Correo" type="email" autoComplete="username" value={email} onChange={setEmail} />
        {isSignUp
          ? <NewPassword value={password} onChange={setPassword} />
          : <Field id="password" label="Contraseña" type="password" autoComplete="current-password" value={password} onChange={setPassword} />}
        <Problem>{error}</Problem>
        <Button type="submit" className="h-11" disabled={busy}>
          {isSignUp ? (busy ? 'Enviando código…' : 'Crear cuenta') : (busy ? 'Entrando…' : 'Entrar')}
        </Button>
      </form>
      <Foot>
        {!isSignUp && <button type="button" className={LINK} onClick={() => go({ at: 'forgot' })}>Olvidé mi contraseña</button>}
        {otherHref && (
          <p>
            {isSignUp ? '¿Ya tienes cuenta?' : '¿No tienes cuenta?'}{' '}
            <Link href={otherHref} className={LINK}>{isSignUp ? 'Inicia sesión' : 'Crear cuenta'}</Link>
          </p>
        )}
      </Foot>
    </Frame>
  )
}

function Frame({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <section className="sheet w-full max-w-[25rem] px-6 py-7 text-left text-sm sm:px-8">
      <h2 className="text-base font-semibold">{title}</h2>
      {detail && <p className="mt-1 text-muted-foreground">{detail}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

const Foot = ({ children }: { children: ReactNode }) => (
  <div className="mt-5 flex flex-col items-start gap-3 text-muted-foreground">{children}</div>
)

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" aria-hidden className="size-4.5">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.96 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.28-1.72V4.95H.96a9 9 0 0 0 0 8.1l3-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3 2.33C4.67 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  )
}
