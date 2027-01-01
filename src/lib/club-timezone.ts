import { getClubRow } from '@/lib/actions/club-context'
import { DEFAULT_TIME_ZONE } from '@/lib/billing-utils'

/**
 * Zona horaria del club de la sesión actual (`clubs.timezone`).
 *
 * Se usa para calcular "hoy" y "este mes" en hora del club y no en UTC (ver `nowInTimeZone`).
 * Nunca lanza: ante cualquier problema devuelve la zona por defecto. Solo para código con sesión
 * (páginas y server actions); el cron lee la columna directamente porque recorre todos los clubes.
 */
export async function getClubTimeZone(): Promise<string> {
  try {
    return (await getClubRow()).timezone?.trim() || DEFAULT_TIME_ZONE
  } catch {
    return DEFAULT_TIME_ZONE
  }
}
