import { metadataCorsOptionsRequestHandler, protectedResourceHandler } from 'mcp-handler'
import { mcpIssuer, mcpUrl } from '@/lib/mcp/auth'

/** Le dice a Claude dónde se inicia sesión para usar `/mcp`. Es público: solo nombra el servidor de cuentas. */

export const dynamic = 'force-dynamic'

export function GET(request: Request): Response {
  const resourceUrl = mcpUrl()
  return resourceUrl
    ? protectedResourceHandler({ authServerUrls: [mcpIssuer()], resourceUrl })(request)
    : new Response(null, { status: 404 })
}

export const OPTIONS = metadataCorsOptionsRequestHandler()
