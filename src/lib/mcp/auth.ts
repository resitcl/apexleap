import type { McpAuthOptions } from '@clerk/mcp-tools/next'

/**
 * La conexión con Claude está apagada mientras no exista `MCP_RESOURCE_URL`: la dirección pública exacta de `/mcp`, la
 * misma que se registra en Clerk. El permiso que Clerk entrega solo sirve para esa dirección.
 */
export function mcpAuthOptions() {
  const resourceUrl = process.env.MCP_RESOURCE_URL
  if (!resourceUrl) return null
  return {
    resourceUrl,
    requiredScopes: ['profile'],
    // Sin iniciar sesión no se ve ni la lista de herramientas.
    discoverable: false,
    // Clerk no recibe qué se consulta ni cuándo.
    reporting: false,
  } satisfies McpAuthOptions
}
