/** Lo que responde `/api/club-import` cuando el club quedó creado. */
export type ClubImportResult = {
  clubId: string
  clubName: string
  /** Cuántas filas se guardaron de cada hoja. */
  created: Record<'categories' | 'plans' | 'venues' | 'coaches' | 'schedules' | 'athletes' | 'competitions' | 'rules', number>
  /** Lo que no se pudo guardar, en palabras. */
  problems: string[]
}
