export const SEASON_TYPES = [
  { value: 'apertura', label: 'Apertura', months: ['02-01', '07-31'] },
  { value: 'clausura', label: 'Clausura', months: ['08-01', '12-15'] },
  { value: 'pretemporada', label: 'Pretemporada', months: ['01-05', '01-31'] },
  { value: 'other', label: 'Otra', months: null },
] as const

export type SeasonType = (typeof SEASON_TYPES)[number]['value']
