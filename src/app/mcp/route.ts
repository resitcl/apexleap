import { clerkInstrumentHandler } from '@clerk/mcp-tools/next'
import { createMcpHandler } from 'mcp-handler'
import { mcpAuthOptions } from '@/lib/mcp/auth'
import { INSTRUCTIONS, registerTools } from '@/lib/mcp/tools'

/**
 * La conexión con Claude (MCP). Claude llega con un permiso que la persona dio al iniciar sesión con su cuenta de Apex;
 * Clerk lo verifica aquí, en cada solicitud, y cada herramienta comprueba que administre la academia.
 */

export const dynamic = 'force-dynamic'
/** Cada pago de plan renueva la suscripción (varias consultas), y se pueden confirmar 50 cambios a la vez. */
export const maxDuration = 120

let handler: ((request: Request) => Promise<Response>) | undefined

async function route(request: Request): Promise<Response> {
  const options = mcpAuthOptions()
  if (!options) return new Response(null, { status: 404 })
  handler ??= clerkInstrumentHandler(
    createMcpHandler(registerTools, { serverInfo: { name: 'ApexLeap', version: '1.0.0' }, instructions: INSTRUCTIONS, telemetry: false }),
    options,
  )
  return handler(request)
}

export { route as GET, route as POST, route as DELETE }
