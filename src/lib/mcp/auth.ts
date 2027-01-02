import { createAdminClient } from '@/lib/supabase/admin'
import { readToken } from '@/lib/auth'

/**
 * La conexión con Claude está apagada mientras no exista `MCP_RESOURCE_URL`: la dirección pública exacta de `/mcp`.
 */
export const mcpUrl = () => process.env.MCP_RESOURCE_URL || null

/** Quién da los permisos: el servidor de cuentas de Supabase. */
export const mcpIssuer = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`

/** Adónde puede volver el permiso. Cualquiera puede registrar una conexión y llamarla «Claude»; la dirección no miente. */
export function isTrustedRedirect(redirect: string): boolean {
  try {
    const { protocol, hostname } = new URL(redirect)
    if (protocol === 'https:') return ['claude.ai', 'claude.com'].includes(hostname)
    // Claude Code recibe el permiso en el mismo computador.
    return protocol === 'http:' && ['localhost', '127.0.0.1'].includes(hostname)
  } catch {
    return false
  }
}

/** De quién es el permiso que trae Claude. Una sesión de la app no sirve aquí, ni al revés. */
export async function verifyMcpToken(_request: Request, token?: string) {
  const claims = token ? await readToken(token) : null
  if (!token || !claims?.sub || typeof claims.client_id !== 'string') return undefined
  // La firma vale hasta una hora después de que la persona quita la conexión o se borra su cuenta: se pregunta cada vez.
  const { data, error } = await createAdminClient().auth.getUser(token)
  if (error || data.user.id !== claims.sub) return undefined
  return { token, clientId: claims.client_id, scopes: [], expiresAt: claims.exp, extra: { userId: claims.sub } }
}
