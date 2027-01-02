'use server'

import type { AuthError } from '@supabase/supabase-js'
import { getClubBySlug } from '@/lib/actions/onboarding'
import { getSession, sessionClient } from '@/lib/auth'
import { findAccountByEmail } from '@/lib/auth/accounts'
import { codesTooOften, MIN_PASSWORD } from '@/lib/auth/limits'
import { sendAccessCodeEmail } from '@/lib/email'
import { createAdminClient } from '@/lib/supabase/admin'

/** `code`: hay que escribir el código que se acaba de enviar al correo. */
export type AccountResult = { ok: true } | { ok: false; error: string; next?: 'code' | 'signin' }

/** Para qué es el código: confirmar el correo de una cuenta nueva o elegir otra contraseña. */
export type CodePurpose = 'signup' | 'recovery'

const fail = (error: string, next?: 'code' | 'signin'): AccountResult => ({ ok: false, error, next })
const clean = (email: unknown) => String(email ?? '').trim().toLowerCase()
const isEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

const TOO_MANY = 'Hubo demasiados intentos. Espera unos minutos y vuelve a probar.'

function explain(error: AuthError, otherwise: string): string {
  if (error.status === 429) return TOO_MANY
  if (error.code === 'weak_password') return 'Esa contraseña es muy fácil de adivinar. Elige otra.'
  return otherwise
}

function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`
  // Más allá de ahí, la base no la guarda completa.
  return new TextEncoder().encode(password).length > 72 ? 'Esa contraseña es demasiado larga.' : null
}

export async function signIn(input: { email: string; password: string; slug?: string }): Promise<AccountResult> {
  const email = clean(input.email)
  const { auth } = await sessionClient()
  const { error } = await auth.signInWithPassword({ email, password: String(input.password) })
  if (!error) return { ok: true }
  if (error.code === 'email_not_confirmed') {
    const sent = await sendCode('signup', email, input.slug)
    return sent.ok ? fail('Falta confirmar tu correo.', 'code') : sent
  }
  if (error.code === 'invalid_credentials') {
    return fail('El correo o la contraseña no coinciden. Si siempre entras con Google, usa ese botón.')
  }
  return fail(explain(error, 'No pudimos iniciar tu sesión. Inténtalo de nuevo.'))
}

/**
 * Envía el código al correo. La contraseña y el nombre no se guardan aquí, sino al escribir el código: si no, alguien
 * podría registrar antes el correo de otra persona y dejarle puesta una contraseña que él conoce.
 */
export async function sendCode(purpose: CodePurpose, address: string, slug?: string): Promise<AccountResult> {
  const email = clean(address)
  if (!isEmail(email)) return fail('Revisa el correo: parece incompleto.')
  try {
    const account = await findAccountByEmail(email)
    if (purpose === 'signup' && account?.verified) return fail('Ya hay una cuenta con ese correo. Inicia sesión con ella.', 'signin')
    // No se dice que el correo no tiene cuenta: serviría para averiguar quién está inscrito.
    if (purpose === 'recovery' && !account) return { ok: true }

    const limit = await codesTooOften(account)
    // Pidió otro enseguida: el que ya le llegó sigue sirviendo.
    if (limit === 'just-sent') return { ok: true }
    if (limit === 'too-many') return fail(TOO_MANY)

    const { admin } = createAdminClient().auth
    const { data, error } = purpose === 'signup'
      ? await admin.generateLink({ type: 'signup', email, password: crypto.randomUUID() })
      : await admin.generateLink({ type: 'recovery', email })
    if (error) throw error

    const club = slug ? await getClubBySlug(slug) : null
    const sent = await sendAccessCodeEmail({
      to: email,
      code: data.properties.email_otp,
      purpose,
      clubName: club?.name,
      logoUrl: club?.logo_url,
      brandColor: club?.primary_color,
    })
    if (!sent.success) throw new Error(sent.error)
    return { ok: true }
  } catch (err) {
    console.error('[cuenta] no se pudo enviar el código:', err instanceof Error ? err.message : err)
    return fail('No pudimos enviar el código. Espera un minuto e inténtalo de nuevo.')
  }
}

/** Con el código correcto queda guardada la contraseña y la sesión abierta. */
export async function confirmCode(
  purpose: CodePurpose,
  input: { email: string; code: string; password: string; name?: string },
): Promise<AccountResult> {
  const problem = passwordProblem(String(input.password))
  if (problem) return fail(problem)

  const { auth } = await sessionClient()
  const { error } = await auth.verifyOtp({
    email: clean(input.email),
    token: String(input.code).replace(/\D/g, ''),
    type: purpose === 'signup' ? 'signup' : 'recovery',
  })
  if (error) return fail(explain(error, 'El código no es correcto o ya venció. Revísalo o pide otro.'))

  const name = input.name?.trim().slice(0, 120)
  const { error: unsaved } = await auth.updateUser({ password: String(input.password), ...(name && { data: { display_name: name } }) })
  // Eligió la misma que tenía: sirve igual.
  if (unsaved && unsaved.code !== 'same_password') {
    await auth.signOut({ scope: 'local' })
    return fail(`${explain(unsaved, 'No pudimos guardar la contraseña.')} Pide un código nuevo para intentarlo otra vez.`)
  }
  if (name) await auth.refreshSession()
  return { ok: true }
}

export async function updateAccountName(value: string): Promise<AccountResult> {
  const name = String(value ?? '').trim().slice(0, 120)
  if (!name) return fail('Escribe tu nombre.')
  if (!(await getSession())) return fail('Tu sesión se cerró. Entra de nuevo.')
  const { auth } = await sessionClient()
  const { error } = await auth.updateUser({ data: { display_name: name } })
  if (error) return fail(explain(error, 'No se pudo guardar tu nombre. Inténtalo de nuevo.'))
  // El nombre viaja en la sesión: sin renovarla, el menú mostraría el anterior durante una hora.
  await auth.refreshSession()
  return { ok: true }
}

export async function signOut() {
  const { auth } = await sessionClient()
  await auth.signOut({ scope: 'local' })
}
