import { createHash, randomBytes } from 'node:crypto'

/**
 * Entrar con Google. La app habla con Google directamente y le pasa el resultado a Supabase: así la pantalla de Google
 * muestra nuestra dirección y no la de la base. `to` es adónde va al terminar y `from`, adónde vuelve si algo falla.
 */
const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN = 'https://oauth2.googleapis.com/token'

export const GOOGLE_COOKIE = 'apex-google'
export type GoogleAttempt = { state: string; nonce: string; verifier: string; to: string; from: string }

export const hasGoogle = () => !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET

export const googleHref = (to: string, from: string) =>
  hasGoogle() ? `/api/auth/google?${new URLSearchParams({ to, from })}` : null

const secret = () => randomBytes(32).toString('base64url')
const redirectUri = (origin: string) => `${origin}/api/auth/google/callback`

export function startGoogle(origin: string, to: string, from: string): { url: string; attempt: GoogleAttempt } {
  const attempt = { state: secret(), nonce: secret(), verifier: secret(), to, from }
  const query = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(origin),
    response_type: 'code',
    scope: 'openid email profile',
    state: attempt.state,
    // Supabase compara lo que firma Google con el resumen del valor que le pasamos después.
    nonce: createHash('sha256').update(attempt.nonce).digest('hex'),
    code_challenge: createHash('sha256').update(attempt.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })
  return { url: `${AUTHORIZE}?${query}`, attempt }
}

export async function finishGoogle(origin: string, code: string, attempt: GoogleAttempt) {
  const response = await fetch(TOKEN, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(origin),
      grant_type: 'authorization_code',
      code_verifier: attempt.verifier,
      code,
    }),
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok || !body.id_token) throw new Error(`Google no entregó la cuenta: ${body.error ?? response.status}`)
  return { provider: 'google' as const, token: body.id_token as string, access_token: body.access_token as string, nonce: attempt.nonce }
}
