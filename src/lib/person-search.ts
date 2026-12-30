/**
 * Condición de PostgREST para encontrar a alguien por nombre, correo, teléfono o RUT. Va dentro de
 * `.or(...)`. Las comillas evitan que una coma o un paréntesis en lo escrito rompa la consulta.
 */
export function personMatch(term: string): string {
  const text = term.trim()
  const like = (column: string, value: string) => `${column}.ilike."%${value.replace(/[\\"]/g, '\\$&')}%"`
  return [
    ...['name', 'email', 'phone', 'document_number'].map((column) => like(column, text)),
    ...rutFormats(text).map((rut) => like('document_number', rut)),
  ].join(',')
}

/** Un RUT completo se guarda como cada uno lo escribió: con puntos, solo con guion o corrido. */
function rutFormats(text: string): string[] {
  const rut = text.replace(/[.\-\s]/g, '')
  if (!/^\d{7,8}[\dk]$/i.test(rut)) return []
  const body = rut.slice(0, -1)
  const digit = rut.slice(-1)
  return [`${body.replace(/\B(?=(\d{3})+$)/g, '.')}-${digit}`, `${body}-${digit}`, rut].filter((format) => format !== text)
}
