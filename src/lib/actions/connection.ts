'use server'

import { redirect } from 'next/navigation'
import { sessionClient } from '@/lib/auth'
import { isTrustedRedirect } from '@/lib/mcp/auth'

/** Permite o rechaza que Claude se conecte, y devuelve a la persona a Claude. */
export async function decideConnection(form: FormData) {
  const id = String(form.get('authorization_id'))
  const retry = `/oauth/consent?${new URLSearchParams({ authorization_id: id })}`
  const { oauth } = (await sessionClient()).auth

  // Se vuelve a mirar quién lo pide: el formulario lo manda el navegador.
  const { data: request } = await oauth.getAuthorizationDetails(id)
  if (!request || !isTrustedRedirect('authorization_id' in request ? request.redirect_uri : request.redirect_url)) redirect(retry)

  const { data, error } = form.get('decision') === 'approve'
    ? await oauth.approveAuthorization(id)
    : await oauth.denyAuthorization(id)
  if (error || !data) redirect(retry)
  redirect(data.redirect_url)
}
