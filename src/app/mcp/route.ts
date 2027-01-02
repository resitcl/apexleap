import { createMcpHandler, withMcpAuth } from 'mcp-handler'
import { mcpUrl, verifyMcpToken } from '@/lib/mcp/auth'
import { INSTRUCTIONS, registerTools } from '@/lib/mcp/tools'

/**
 * La conexión con Claude (MCP). Claude llega con un permiso que la persona dio al iniciar sesión con su cuenta de Apex;
 * se verifica aquí, en cada solicitud, y cada herramienta comprueba que administre la academia.
 */

export const dynamic = 'force-dynamic'
/** Cada pago de plan renueva la suscripción (varias consultas), y se pueden confirmar 50 cambios a la vez. */
export const maxDuration = 120

let handler: ((request: Request) => Promise<Response>) | undefined

async function route(request: Request): Promise<Response> {
  const url = mcpUrl()
  if (!url) return new Response(null, { status: 404 })
  handler ??= withMcpAuth(
    createMcpHandler(registerTools, { serverInfo: { name: 'ApexLeap', version: '1.0.0' }, instructions: INSTRUCTIONS, telemetry: false }),
    verifyMcpToken,
    // Sin iniciar sesión no se ve ni la lista de herramientas.
    { required: true, resourceUrl: new URL(url).origin, resourceMetadataPath: '/.well-known/oauth-protected-resource/mcp' },
  )
  return handler(request)
}

export { route as GET, route as POST, route as DELETE }
