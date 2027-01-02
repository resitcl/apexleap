/** Lo que se lee bajo el código impreso. */
export const QR_INSTRUCTIONS = 'Escanéalo con la cámara de tu celular al llegar. La primera vez escribes tu RUT; después, tu asistencia se marca sola.'

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * Abre la hoja para imprimir un código QR. El código va como imagen: un `<canvas>` copiado a otra
 * ventana llega en blanco. Devuelve `false` si el navegador no dejó abrir la ventana.
 */
export function printQr(canvas: HTMLCanvasElement | null | undefined, { title, subtitle, instructions }: {
  title: string
  subtitle?: string | null
  instructions: string
}): boolean {
  const image = canvas?.toDataURL('image/png')
  const page = image && window.open('', '_blank')
  if (!page) return false
  page.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <title>Código QR de ${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, sans-serif; text-align: center; padding: 40px; }
    img { width: 300px; height: 300px; margin: 24px 0; }
    h1 { font-size: 24px; margin: 0 0 4px; }
    p { color: #555; font-size: 14px; margin: 0; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}
  <img src="${image}" alt="">
  <p>${escapeHtml(instructions)}</p>
</body>
</html>`)
  page.document.close()
  page.onload = () => { page.print(); page.close() }
  return true
}
