import { getClubMembershipRole, type getCurrentPerson } from '@/lib/actions/club-context'
import { ageOn } from '@/lib/athlete-rules'
import { emailFilter } from '@/lib/email-match'
import { plain } from '@/lib/search-text'
import { endPlans } from '@/lib/subscription-activation'
import { createAdminClient } from '@/lib/supabase/admin'

const words = (name: string) => plain(name).trim().split(/\s+/)

/**
 * ¿La ficha está a ese nombre? «Ana Rojas» y «Ana María Rojas Pérez» son la misma persona; «María José Soto» y «María Paz
 * Soto», no. En la de un menor, que puede llamarse como su mamá, tiene que calzar entero; con una sola palabra, también.
 */
function isNamed(record: { name: string; birth_date: string | null }, name: string): boolean {
  const [short, long] = [words(record.name), words(name)].sort((a, b) => a.length - b.length)
  const isMinor = !!record.birth_date && ageOn(record.birth_date, new Date().toISOString()) < 18
  return short.every((word) => long.includes(word)) && (short.length === long.length || (short.length > 1 && !isMinor))
}

/**
 * La ficha de quien se dio de baja y se inscribe de nuevo desde el portal, otra vez vigente y con todo su historial.
 * Vuelve inactiva y sin plan, porque el suyo terminó con la baja: la activa inscribirse. Lo que quedó debiendo, lo debe.
 * En los deportes de equipo hay que aprobarla de nuevo.
 *
 * Tiene que estar unida a su cuenta o tener uno de sus correos verificados, y además a su nombre: una familia puede entrar
 * con el mismo correo. Ante la duda no se toca ninguna, y parte con una nueva.
 *
 * @param name el nombre con que se inscribe.
 * @returns su `id`, o `null` si no hay ninguna.
 */
export async function restoreOwnRecord(
  { clubId, userId, email, verifiedEmails }: Awaited<ReturnType<typeof getCurrentPerson>>,
  name: string,
): Promise<string | null> {
  // La de quien es solo del equipo vuelve al cambiarle el rol.
  const role = await getClubMembershipRole()
  if (role !== 'athlete' && role !== 'admin_athlete') return null

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('athletes')
    .select('id, name, birth_date, email, user_id')
    .eq('club_id', clubId)
    .not('archived_at', 'is', null)
    .or([`user_id.eq.${userId}`, ...verifiedEmails.map(emailFilter)].join(','))
    .order('archived_at', { ascending: false })
  if (error) throw new Error(error.message)
  const former = data.find((row) =>
    // La base lee un `*` como comodín, aunque vaya entre comillas: el correo tiene que calzar entero.
    (row.user_id === userId || verifiedEmails.includes(row.email?.trim().toLowerCase())) && isNamed(row, name))
  if (!former) return null

  // Antes de que vuelva: con la ficha vigente, un plan sin terminar emitiría cuotas.
  await endPlans(supabase, clubId, former.id)
  const { error: failed } = await supabase
    .from('athletes')
    // Con el correo con que entra ahora: ninguna ficha vigente lo tiene, o ya sería la suya.
    .update({ archived_at: null, status: 'inactive', enrollment_status: null, user_id: userId, email })
    .eq('id', former.id)
    .eq('club_id', clubId)
  if (failed) throw new Error(failed.message)
  return former.id
}
