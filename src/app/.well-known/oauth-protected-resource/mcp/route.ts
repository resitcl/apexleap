import { metadataCorsHandler, protectedResourceMetadataHandler } from '@clerk/mcp-tools/next'
import { mcpAuthOptions } from '@/lib/mcp/auth'

/** Le dice a Claude dónde se inicia sesión para usar `/mcp`. Es público: solo nombra el servidor de cuentas. */

export const dynamic = 'force-dynamic'

export function GET(request: Request): Response | Promise<Response> {
  const options = mcpAuthOptions()
  return options ? protectedResourceMetadataHandler(options)(request) : new Response(null, { status: 404 })
}

export const OPTIONS = metadataCorsHandler()
