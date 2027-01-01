'use client'

import { useEffect } from 'react'
import { reportClientError } from '@/lib/client-error-report'

/**
 * Reemplaza la página completa cuando falla el propio layout raíz. Aquí globals.css NO está cargado: nada de
 * clases de Tailwind ni variables del tema.
 */
const CSS = `
  body { margin: 0; min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 24px; box-sizing: border-box; text-align: center; font: 14px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #e9eef1; color: #0f2730; }
  h1 { margin: 0; font-size: 24px; line-height: 1.33; font-weight: 600; letter-spacing: -0.01em; }
  p { margin: 0; max-width: 24rem; color: #465a64; }
  div { margin-top: 16px; display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
  a, button { box-sizing: border-box; height: 44px; padding: 0 16px; display: inline-flex; align-items: center; border: 1px solid #c5d1d7; border-radius: 12px; background: transparent; color: inherit; font: inherit; font-weight: 500; text-decoration: none; cursor: pointer; }
  button { border-color: #0f2730; background: #0f2730; color: #fff; }
  @media (prefers-color-scheme: dark) {
    body { background: #0a1317; color: #e8f0f3; }
    p { color: #a6b8c0; }
    a { border-color: #3a4f59; }
    button { border-color: #e8f0f3; background: #e8f0f3; color: #0f2730; }
  }
`

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error('[app] global error:', error)
    reportClientError({ boundary: 'global-error', message: error.message, stack: error.stack, digest: error.digest })
  }, [error])

  return (
    <html lang="es">
      <head>
        <title>No pudimos cargar ApexLeap</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        <h1>No pudimos cargar ApexLeap</h1>
        <p>Vuelve a intentarlo. Si sigue igual, espera unos minutos.</p>
        <div>
          {/* Navegación dura a propósito: aquí no hay router, así que <Link> no es confiable. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">Volver al inicio</a>
          {/* Recargar, y no `reset`: si salió una versión nueva, volver a dibujar la anterior falla igual. */}
          <button type="button" onClick={() => window.location.reload()}>Reintentar</button>
        </div>
      </body>
    </html>
  )
}
