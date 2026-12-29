/** Texto listo para comparar: sin tildes ni mayúsculas. */
export function plain(text: string | null | undefined): string {
  return (text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/** Solo números y la K del dígito verificador, para comparar un RUT escrito de cualquier forma. */
export function digitsOf(text: string | null | undefined): string {
  return (text ?? '').toLowerCase().replace(/[^0-9k]/g, '')
}
