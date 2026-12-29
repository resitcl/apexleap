/** Un nombre que parte con «=» o «@» sería una fórmula para Excel: el apóstrofo lo deja como texto. */
const quote = (cell: string | number) => `"${String(cell).replace(/^(?=[=@]|[+-]\D)/, "'").replace(/"/g, '""')}"`

/** Fecha para una planilla: `2026-12-31` → `31-12-2026`. Sin fecha, vacío. */
export const dmy = (ymd: string | null | undefined) => ymd?.slice(0, 10).split('-').reverse().join('-') ?? ''

/** Descarga una planilla CSV. La marca inicial le dice a Excel que lea bien las tildes. */
export function downloadCsv(fileName: string, rows: (string | number)[][]) {
  const text = rows.map((row) => row.map(quote).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8;' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}
