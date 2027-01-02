/**
 * Servicio de emails de ApexLeap usando Resend.
 * Documentación: https://resend.com/docs
 *
 * Cada email incluye el logo, nombre y color de marca del club correspondiente.
 * Sin dominio propio: los correos salen desde onboarding@resend.dev
 */

import { Resend } from 'resend'
import { normalizeClubPrimary, primaryForegroundForHex } from '@/lib/club-branding'
import { renderTemplateVars } from '@/lib/auto-templates'
import { athletePaymentsEntryPath } from '@/lib/tenant-entry'

let resendClient: Resend | null = null

function getResend(): Resend {
  const key = process.env.RESEND_API_KEY
  if (!key) throw new Error('RESEND_API_KEY no configurada')
  if (!resendClient) resendClient = new Resend(key)
  return resendClient
}

const FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL ?? 'ApexLeap <onboarding@resend.dev>'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://apexleap.vercel.app'

/**
 * Resuelve el reply-to para un correo.
 * Prioridad: email del club → variable global RESEND_REPLY_TO → sin reply-to
 */
function resolveReplyTo(clubEmail: string | null | undefined): string | undefined {
  if (clubEmail && clubEmail.trim()) return clubEmail.trim()
  if (process.env.RESEND_REPLY_TO?.trim()) return process.env.RESEND_REPLY_TO.trim()
  return undefined
}

// ---------------------------------------------------------------------------
// Tipos compartidos
// ---------------------------------------------------------------------------

export interface SendEmailResult {
  success: boolean
  id?: string
  error?: string
}

// ---------------------------------------------------------------------------
// Helpers de branding
// ---------------------------------------------------------------------------

function getClubBranding(primaryColor: string | null | undefined) {
  const bg = normalizeClubPrimary(primaryColor)        // color de marca del club
  const fg = primaryForegroundForHex(bg)               // blanco o negro según contraste
  return { bg, fg }
}

function buildHeader(clubName: string, logoUrl: string | null | undefined, brandBg: string, brandFg: string) {
  const logoHtml = logoUrl
    ? `<img src="${logoUrl}" alt="${clubName}" style="max-height:48px;max-width:160px;margin-bottom:12px;display:block;margin-left:auto;margin-right:auto;" />`
    : ''

  return `
  <tr>
    <td style="background:${brandBg};padding:28px 40px;text-align:center;">
      ${logoHtml}
      <p style="margin:0;color:${brandFg};font-size:20px;font-weight:700;letter-spacing:-0.3px;">
        ${clubName}
      </p>
    </td>
  </tr>`
}

function buildFooter(clubName: string) {
  return `
  <tr>
    <td style="background:#f4f4f5;padding:20px 40px;border-top:1px solid #e4e4e7;">
      <p style="margin:0;font-size:12px;color:#a1a1aa;text-align:center;">
        Este correo fue enviado automáticamente por <strong>${clubName}</strong> · ApexLeap
      </p>
    </td>
  </tr>`
}

/**
 * Convierte el texto de introducción personalizado (plantillas automáticas) en HTML:
 * el primer bloque es el encabezado y el resto párrafos. Escapa HTML y respeta saltos de línea.
 */
function renderIntroHtml(text: string): string {
  const blocks = text.split(/\n{2,}/).map((b) => escapeHtml(b.trim()).replace(/\n/g, "<br/>")).filter(Boolean)
  if (blocks.length === 0) return ""
  const [head, ...rest] = blocks
  return (
    `<h1 style="margin:0 0 16px;font-size:22px;color:#18181b;">${head}</h1>` +
    rest.map((p) => `<p style="margin:0 0 16px;font-size:16px;color:#52525b;line-height:1.6;">${p}</p>`).join("")
  )
}

// ---------------------------------------------------------------------------
// Template: Bienvenida / Invitación al alumno
// ---------------------------------------------------------------------------

function buildInvitationHtml(opts: {
  athleteName: string
  clubName: string
  clubSlug: string
  adminName?: string
  logoUrl?: string | null
  brandColor?: string | null
  introOverride?: string
  buttonOverride?: { text: string; url: string }
}) {
  const signInUrl = `${APP_URL}/${opts.clubSlug}/signin`
  const { bg, fg } = getClubBranding(opts.brandColor)
  const ctaUrl = opts.buttonOverride?.url || signInUrl
  const ctaText = opts.buttonOverride?.text || 'Acceder a mi cuenta →'

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Bienvenido a ${opts.clubName}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">

          ${buildHeader(opts.clubName, opts.logoUrl, bg, fg)}

          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              ${opts.introOverride ? renderIntroHtml(opts.introOverride) : `<h1 style="margin:0 0 16px;font-size:24px;color:#18181b;">
                ¡Bienvenido/a, ${opts.athleteName}!
              </h1>
              <p style="margin:0 0 16px;font-size:16px;color:#52525b;line-height:1.6;">
                ${opts.adminName ? `${opts.adminName} te` : 'Te'} ha registrado como alumno/a en <strong>${opts.clubName}</strong>.
              </p>
              <p style="margin:0 0 32px;font-size:16px;color:#52525b;line-height:1.6;">
                Entra a tu cuenta para ver tus clases, tus pagos y más.
              </p>`}

              <!-- CTA Button con color de marca -->
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:${bg};border-radius:8px;text-align:center;">
                    <a href="${ctaUrl}"
                       style="display:inline-block;padding:14px 28px;color:${fg};font-size:15px;font-weight:600;text-decoration:none;">
                      ${ctaText}
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:32px 0 0;font-size:13px;color:#a1a1aa;">
                Si el botón no funciona, copia este link en tu navegador:<br />
                <a href="${ctaUrl}" style="color:${bg};">${ctaUrl}</a>
              </p>
            </td>
          </tr>

          ${buildFooter(opts.clubName)}

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

// ---------------------------------------------------------------------------
// Template: Recordatorio de pago
// ---------------------------------------------------------------------------

function buildPaymentReminderHtml(opts: {
  athleteName: string
  clubName: string
  clubSlug: string
  amount: number
  currency?: string
  dueDate?: string
  planName?: string
  paymentInstructions?: string
  logoUrl?: string | null
  brandColor?: string | null
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}) {
  const currency = opts.currency ?? 'CLP'
  const formattedAmount = new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
  }).format(opts.amount)

  const paymentUrl = `${APP_URL}${athletePaymentsEntryPath(opts.clubSlug)}`
  const ctaUrl = opts.buttonOverride?.url || paymentUrl
  const ctaText = opts.buttonOverride?.text || 'Ver mi cuenta →'
  const showDetails = opts.showDetails !== false
  const { bg, fg } = getClubBranding(opts.brandColor)

  const dueDateText = opts.dueDate
    ? `Fecha de vencimiento: <strong>${new Date(`${opts.dueDate}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' })}</strong>`
    : ''

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Recordatorio de pago – ${opts.clubName}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">

          ${buildHeader(opts.clubName, opts.logoUrl, bg, fg)}

          <!-- Alert banner -->
          <tr>
            <td style="background:#fef3c7;padding:12px 40px;border-bottom:1px solid #fde68a;">
              <p style="margin:0;font-size:14px;color:#92400e;text-align:center;font-weight:600;">
                Tienes un pago pendiente
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              ${opts.introOverride ? renderIntroHtml(opts.introOverride) : `<h1 style="margin:0 0 8px;font-size:22px;color:#18181b;">
                Hola, ${opts.athleteName}
              </h1>
              <p style="margin:0 0 24px;font-size:16px;color:#52525b;line-height:1.6;">
                Te recordamos que tienes un pago pendiente en <strong>${opts.clubName}</strong>.
              </p>`}

              <!-- Payment card -->
              ${showDetails ? `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border:1px solid #e4e4e7;border-radius:8px;margin-bottom:24px;">
                <tr>
                  <td style="padding:24px;">
                    ${opts.planName ? `<p style="margin:0 0 8px;font-size:13px;color:#71717a;text-transform:uppercase;letter-spacing:0.5px;">Plan</p>
                    <p style="margin:0 0 16px;font-size:16px;color:#18181b;font-weight:600;">${opts.planName}</p>` : ''}
                    <p style="margin:0 0 8px;font-size:13px;color:#71717a;text-transform:uppercase;letter-spacing:0.5px;">Monto</p>
                    <p style="margin:0 0 ${opts.dueDate ? '16px' : '0'};font-size:28px;color:#18181b;font-weight:700;">${formattedAmount}</p>
                    ${dueDateText ? `<p style="margin:0;font-size:14px;color:#71717a;">${dueDateText}</p>` : ''}
                  </td>
                </tr>
              </table>` : ''}

              ${opts.paymentInstructions ? `
              <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:16px;margin-bottom:24px;">
                <p style="margin:0 0 8px;font-size:13px;color:#1d4ed8;font-weight:600;">Instrucciones de pago</p>
                <p style="margin:0;font-size:14px;color:#1e40af;line-height:1.5;">${opts.paymentInstructions.replace(/\n/g, '<br/>')}</p>
              </div>
              ` : ''}

              <!-- CTA Button con color de marca -->
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:${bg};border-radius:8px;text-align:center;">
                    <a href="${ctaUrl}"
                       style="display:inline-block;padding:14px 28px;color:${fg};font-size:15px;font-weight:600;text-decoration:none;">
                      ${ctaText}
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0;font-size:14px;color:#52525b;line-height:1.6;">
                Si ya realizaste el pago, puedes ignorar este correo. Si tienes alguna duda,
                contacta directamente a tu academia.
              </p>
            </td>
          </tr>

          ${buildFooter(opts.clubName)}

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

// ---------------------------------------------------------------------------
// Template: Confirmación de pago
// ---------------------------------------------------------------------------

function buildPaymentConfirmationHtml(opts: {
  athleteName: string
  clubName: string
  clubSlug: string
  amount: number
  currency?: string
  planName?: string
  periodStart?: string
  periodEnd?: string
  nextBilling?: string
  logoUrl?: string | null
  brandColor?: string | null
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}) {
  const currency = opts.currency ?? 'CLP'
  const formattedAmount = new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
  }).format(opts.amount)

  const paymentUrl = `${APP_URL}${athletePaymentsEntryPath(opts.clubSlug)}`
  const ctaUrl = opts.buttonOverride?.url || paymentUrl
  const ctaText = opts.buttonOverride?.text || 'Ver mis pagos →'
  const showDetails = opts.showDetails !== false
  const { bg, fg } = getClubBranding(opts.brandColor)
  // DATE anclado a mediodía local para no correr el día por zona horaria.
  const fmt = (d?: string) =>
    d ? new Date(`${d}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  const periodText = opts.periodStart && opts.periodEnd ? `${fmt(opts.periodStart)} — ${fmt(opts.periodEnd)}` : ''
  const nextText = fmt(opts.nextBilling)

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pago confirmado – ${opts.clubName}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">

          ${buildHeader(opts.clubName, opts.logoUrl, bg, fg)}

          <!-- Success banner -->
          <tr>
            <td style="background:#dcfce7;padding:12px 40px;border-bottom:1px solid #bbf7d0;">
              <p style="margin:0;font-size:14px;color:#166534;text-align:center;font-weight:600;">
                Pago confirmado
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              ${opts.introOverride ? renderIntroHtml(opts.introOverride) : `<h1 style="margin:0 0 8px;font-size:22px;color:#18181b;">
                ¡Gracias, ${opts.athleteName}!
              </h1>
              <p style="margin:0 0 24px;font-size:16px;color:#52525b;line-height:1.6;">
                Recibimos tu pago en <strong>${opts.clubName}</strong>. Tu membresía está al día.
              </p>`}

              <!-- Payment card -->
              ${showDetails ? `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border:1px solid #e4e4e7;border-radius:8px;margin-bottom:24px;">
                <tr>
                  <td style="padding:24px;">
                    ${opts.planName ? `<p style="margin:0 0 8px;font-size:13px;color:#71717a;text-transform:uppercase;letter-spacing:0.5px;">Plan</p>
                    <p style="margin:0 0 16px;font-size:16px;color:#18181b;font-weight:600;">${opts.planName}</p>` : ''}
                    <p style="margin:0 0 8px;font-size:13px;color:#71717a;text-transform:uppercase;letter-spacing:0.5px;">Monto pagado</p>
                    <p style="margin:0 0 ${periodText || nextText ? '16px' : '0'};font-size:28px;color:#166534;font-weight:700;">${formattedAmount}</p>
                    ${periodText ? `<p style="margin:0 0 ${nextText ? '8px' : '0'};font-size:14px;color:#71717a;">Período cubierto: <strong style="color:#3f3f46;">${periodText}</strong></p>` : ''}
                    ${nextText ? `<p style="margin:0;font-size:14px;color:#71717a;">Próximo cobro: <strong style="color:#3f3f46;">${nextText}</strong></p>` : ''}
                  </td>
                </tr>
              </table>` : ''}

              <!-- CTA Button con color de marca -->
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:${bg};border-radius:8px;text-align:center;">
                    <a href="${ctaUrl}"
                       style="display:inline-block;padding:14px 28px;color:${fg};font-size:15px;font-weight:600;text-decoration:none;">
                      ${ctaText}
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0;font-size:14px;color:#52525b;line-height:1.6;">
                Este comprobante confirma tu pago. Si tienes alguna duda, contacta directamente a tu academia.
              </p>
            </td>
          </tr>

          ${buildFooter(opts.clubName)}

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

// ---------------------------------------------------------------------------
// Template: Pago rechazado / no completado
// ---------------------------------------------------------------------------

function buildPaymentFailedHtml(opts: {
  athleteName: string
  clubName: string
  clubSlug: string
  amount: number
  currency?: string
  planName?: string
  logoUrl?: string | null
  brandColor?: string | null
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}) {
  const currency = opts.currency ?? 'CLP'
  const formattedAmount = new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
  }).format(opts.amount)

  const paymentUrl = `${APP_URL}${athletePaymentsEntryPath(opts.clubSlug)}`
  const ctaUrl = opts.buttonOverride?.url || paymentUrl
  const ctaText = opts.buttonOverride?.text || 'Reintentar pago →'
  const showDetails = opts.showDetails !== false
  const { bg, fg } = getClubBranding(opts.brandColor)

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pago no procesado – ${opts.clubName}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">

          ${buildHeader(opts.clubName, opts.logoUrl, bg, fg)}

          <!-- Error banner -->
          <tr>
            <td style="background:#fee2e2;padding:12px 40px;border-bottom:1px solid #fecaca;">
              <p style="margin:0;font-size:14px;color:#991b1b;text-align:center;font-weight:600;">
                Tu pago no se pudo procesar
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              ${opts.introOverride ? renderIntroHtml(opts.introOverride) : `<h1 style="margin:0 0 8px;font-size:22px;color:#18181b;">
                Hola, ${opts.athleteName}
              </h1>
              <p style="margin:0 0 24px;font-size:16px;color:#52525b;line-height:1.6;">
                Intentamos procesar tu pago en <strong>${opts.clubName}</strong>, pero fue rechazado o no se completó.
              </p>`}

              <!-- Payment card -->
              ${showDetails ? `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border:1px solid #e4e4e7;border-radius:8px;margin-bottom:24px;">
                <tr>
                  <td style="padding:24px;">
                    ${opts.planName ? `<p style="margin:0 0 8px;font-size:13px;color:#71717a;text-transform:uppercase;letter-spacing:0.5px;">Plan</p>
                    <p style="margin:0 0 16px;font-size:16px;color:#18181b;font-weight:600;">${opts.planName}</p>` : ''}
                    <p style="margin:0 0 8px;font-size:13px;color:#71717a;text-transform:uppercase;letter-spacing:0.5px;">Monto</p>
                    <p style="margin:0;font-size:28px;color:#18181b;font-weight:700;">${formattedAmount}</p>
                  </td>
                </tr>
              </table>` : ''}

              <!-- CTA Button con color de marca -->
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:${bg};border-radius:8px;text-align:center;">
                    <a href="${ctaUrl}"
                       style="display:inline-block;padding:14px 28px;color:${fg};font-size:15px;font-weight:600;text-decoration:none;">
                      ${ctaText}
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0;font-size:14px;color:#52525b;line-height:1.6;">
                Puedes reintentar el pago desde tu cuenta. Si el problema persiste, contacta directamente a tu academia.
              </p>
            </td>
          </tr>

          ${buildFooter(opts.clubName)}

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

// ---------------------------------------------------------------------------
// Template: Aviso al administrador — un alumno registró un pago
// ---------------------------------------------------------------------------

function buildAdminPaymentAlertHtml(opts: {
  athleteName: string
  clubName: string
  clubSlug: string
  amount: number
  currency?: string
  planName?: string
  methodLabel?: string
  /** "Pendiente de validación" | "Confirmado automáticamente" */
  statusLabel?: string
  concept?: string
  hasReceipt?: boolean
  logoUrl?: string | null
  brandColor?: string | null
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}) {
  const currency = opts.currency ?? 'CLP'
  const formattedAmount = new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
  }).format(opts.amount)

  const ctaUrl = opts.buttonOverride?.url || `${APP_URL}/dashboard/payments?status=pending`
  const ctaText = opts.buttonOverride?.text || 'Revisar en el panel →'
  const showDetails = opts.showDetails !== false
  const { bg, fg } = getClubBranding(opts.brandColor)
  const needsReview = (opts.statusLabel ?? '').toLowerCase().includes('pendiente')

  const bannerBg = needsReview ? '#fef3c7' : '#dcfce7'
  const bannerBorder = needsReview ? '#fde68a' : '#bbf7d0'
  const bannerColor = needsReview ? '#92400e' : '#166534'
  const bannerText = needsReview
    ? 'Nuevo pago por validar'
    : 'Pago acreditado automáticamente'

  const row = (label: string, value: string) => `
    <tr>
      <td style="padding:6px 0;font-size:13px;color:#71717a;">${escapeHtml(label)}</td>
      <td style="padding:6px 0;font-size:14px;color:#18181b;font-weight:600;text-align:right;">${escapeHtml(value)}</td>
    </tr>`

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Nuevo pago registrado – ${escapeHtml(opts.clubName)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">

          ${buildHeader(opts.clubName, opts.logoUrl, bg, fg)}

          <tr>
            <td style="background:${bannerBg};padding:12px 40px;border-bottom:1px solid ${bannerBorder};">
              <p style="margin:0;font-size:14px;color:${bannerColor};text-align:center;font-weight:600;">
                ${bannerText}
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:40px;">
              ${opts.introOverride ? renderIntroHtml(opts.introOverride) : `<h1 style="margin:0 0 8px;font-size:22px;color:#18181b;">
                Nuevo pago registrado
              </h1>
              <p style="margin:0 0 24px;font-size:16px;color:#52525b;line-height:1.6;">
                <strong>${escapeHtml(opts.athleteName)}</strong> registró un pago en <strong>${escapeHtml(opts.clubName)}</strong>.
              </p>`}

              ${showDetails ? `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border:1px solid #e4e4e7;border-radius:8px;margin-bottom:24px;">
                <tr>
                  <td style="padding:20px 24px;">
                    <p style="margin:0 0 4px;font-size:13px;color:#71717a;text-transform:uppercase;letter-spacing:0.5px;">Monto</p>
                    <p style="margin:0 0 14px;font-size:28px;color:#18181b;font-weight:700;">${formattedAmount}</p>
                    <table width="100%" cellpadding="0" cellspacing="0">
                      ${row('Alumno', opts.athleteName)}
                      ${opts.planName ? row('Plan', opts.planName) : ''}
                      ${opts.concept ? row('Concepto', opts.concept) : ''}
                      ${opts.methodLabel ? row('Método', opts.methodLabel) : ''}
                      ${opts.statusLabel ? row('Estado', opts.statusLabel) : ''}
                      ${row('Comprobante', opts.hasReceipt ? 'Adjunto' : 'Sin adjunto')}
                    </table>
                  </td>
                </tr>
              </table>` : ''}

              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:${bg};border-radius:8px;text-align:center;">
                    <a href="${ctaUrl}"
                       style="display:inline-block;padding:14px 28px;color:${fg};font-size:15px;font-weight:600;text-decoration:none;">
                      ${ctaText}
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0;font-size:13px;color:#a1a1aa;line-height:1.6;">
                Recibes este aviso porque administras ${escapeHtml(opts.clubName)} en ApexLeap.
                Puedes desactivarlo en Configuración → Correos.
              </p>
            </td>
          </tr>

          ${buildFooter(opts.clubName)}

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

// ---------------------------------------------------------------------------
// Funciones de envío públicas
// ---------------------------------------------------------------------------

/**
 * Envía un email de bienvenida/invitación a un alumno recién creado.
 */
export async function sendInvitationEmail(opts: {
  to: string
  athleteName: string
  clubName: string
  clubSlug: string
  adminName?: string
  logoUrl?: string | null
  brandColor?: string | null
  replyTo?: string | null
  subjectOverride?: string
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}): Promise<SendEmailResult> {
  if (!process.env.RESEND_API_KEY) {
    console.warn('[email] RESEND_API_KEY no configurada — email de invitación no enviado')
    return { success: false, error: 'RESEND_API_KEY no configurada' }
  }

  try {
    const replyTo = resolveReplyTo(opts.replyTo)
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: opts.to,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: opts.subjectOverride?.trim() || `¡Bienvenido/a a ${opts.clubName}!`,
      html: buildInvitationHtml(opts),
    })

    if (error) {
      console.error('[email] Error al enviar invitación:', error)
      return { success: false, error: error.message }
    }

    console.log(`[email] Invitación enviada a ${opts.to} (id: ${data?.id})`)
    return { success: true, id: data?.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido'
    console.error('[email] Excepción al enviar invitación:', message)
    return { success: false, error: message }
  }
}

/**
 * Envía un recordatorio de pago pendiente a un alumno.
 */
export async function sendPaymentReminderEmail(opts: {
  to: string
  athleteName: string
  clubName: string
  clubSlug: string
  amount: number
  currency?: string
  dueDate?: string
  planName?: string
  paymentInstructions?: string
  logoUrl?: string | null
  brandColor?: string | null
  replyTo?: string | null
  subjectOverride?: string
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}): Promise<SendEmailResult> {
  if (!process.env.RESEND_API_KEY) {
    console.warn('[email] RESEND_API_KEY no configurada — recordatorio de pago no enviado')
    return { success: false, error: 'RESEND_API_KEY no configurada' }
  }

  try {
    const replyTo = resolveReplyTo(opts.replyTo)
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: opts.to,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: opts.subjectOverride?.trim() || `Recordatorio de pago – ${opts.clubName}`,
      html: buildPaymentReminderHtml(opts),
    })

    if (error) {
      console.error('[email] Error al enviar recordatorio:', error)
      return { success: false, error: error.message }
    }

    console.log(`[email] Recordatorio enviado a ${opts.to} (id: ${data?.id})`)
    return { success: true, id: data?.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido'
    console.error('[email] Excepción al enviar recordatorio:', message)
    return { success: false, error: message }
  }
}

/**
 * Envía la confirmación de un pago recibido a un alumno.
 */
export async function sendPaymentConfirmationEmail(opts: {
  to: string
  athleteName: string
  clubName: string
  clubSlug: string
  amount: number
  currency?: string
  planName?: string
  periodStart?: string
  periodEnd?: string
  nextBilling?: string
  logoUrl?: string | null
  brandColor?: string | null
  replyTo?: string | null
  subjectOverride?: string
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}): Promise<SendEmailResult> {
  if (!process.env.RESEND_API_KEY) {
    console.warn('[email] RESEND_API_KEY no configurada — confirmación de pago no enviada')
    return { success: false, error: 'RESEND_API_KEY no configurada' }
  }

  try {
    const replyTo = resolveReplyTo(opts.replyTo)
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: opts.to,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: opts.subjectOverride?.trim() || `Pago confirmado – ${opts.clubName}`,
      html: buildPaymentConfirmationHtml(opts),
    })

    if (error) {
      console.error('[email] Error al enviar confirmación:', error)
      return { success: false, error: error.message }
    }

    console.log(`[email] Confirmación enviada a ${opts.to} (id: ${data?.id})`)
    return { success: true, id: data?.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido'
    console.error('[email] Excepción al enviar confirmación:', message)
    return { success: false, error: message }
  }
}

/**
 * Avisa a un alumno que su pago fue rechazado o no se completó por la pasarela.
 */
export async function sendPaymentFailedEmail(opts: {
  to: string
  athleteName: string
  clubName: string
  clubSlug: string
  amount: number
  currency?: string
  planName?: string
  logoUrl?: string | null
  brandColor?: string | null
  replyTo?: string | null
  subjectOverride?: string
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}): Promise<SendEmailResult> {
  if (!process.env.RESEND_API_KEY) {
    console.warn('[email] RESEND_API_KEY no configurada — aviso de pago rechazado no enviado')
    return { success: false, error: 'RESEND_API_KEY no configurada' }
  }

  try {
    const replyTo = resolveReplyTo(opts.replyTo)
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: opts.to,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: opts.subjectOverride?.trim() || `Tu pago no se pudo procesar – ${opts.clubName}`,
      html: buildPaymentFailedHtml(opts),
    })

    if (error) {
      console.error('[email] Error al enviar aviso de pago rechazado:', error)
      return { success: false, error: error.message }
    }

    console.log(`[email] Aviso de pago rechazado enviado a ${opts.to} (id: ${data?.id})`)
    return { success: true, id: data?.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido'
    console.error('[email] Excepción al enviar aviso de pago rechazado:', message)
    return { success: false, error: message }
  }
}

/**
 * Avisa a los administradores del club que un alumno registró un pago.
 * `to` acepta varios destinatarios (todos los admins del club).
 */
export async function sendAdminPaymentAlertEmail(opts: {
  to: string[]
  athleteName: string
  clubName: string
  clubSlug: string
  amount: number
  currency?: string
  planName?: string
  methodLabel?: string
  statusLabel?: string
  concept?: string
  hasReceipt?: boolean
  logoUrl?: string | null
  brandColor?: string | null
  replyTo?: string | null
  subjectOverride?: string
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}): Promise<SendEmailResult> {
  if (!process.env.RESEND_API_KEY) {
    console.warn('[email] RESEND_API_KEY no configurada — aviso de pago al admin no enviado')
    return { success: false, error: 'RESEND_API_KEY no configurada' }
  }
  const recipients = [...new Set(opts.to.map((e) => e.trim().toLowerCase()).filter(Boolean))]
  if (recipients.length === 0) return { success: false, error: 'Sin destinatarios' }

  try {
    const replyTo = resolveReplyTo(opts.replyTo)
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: recipients,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: opts.subjectOverride?.trim() || `${opts.athleteName} registró un pago – ${opts.clubName}`,
      html: buildAdminPaymentAlertHtml(opts),
    })

    if (error) {
      console.error('[email] Error al avisar al admin del pago:', error)
      return { success: false, error: error.message }
    }

    console.log(`[email] Aviso de pago enviado a ${recipients.length} admin(s) (id: ${data?.id})`)
    return { success: true, id: data?.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido'
    console.error('[email] Excepción al avisar al admin del pago:', message)
    return { success: false, error: message }
  }
}

// ---------------------------------------------------------------------------
// Template: Mensaje/comunicación genérica (módulo Comunicaciones)
// ---------------------------------------------------------------------------

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildBroadcastHtml(opts: {
  clubName: string
  bodyText: string
  logoUrl?: string | null
  brandColor?: string | null
}) {
  const { bg, fg } = getClubBranding(opts.brandColor)
  const bodyHtml = opts.bodyText
    .split('\n')
    .map((line) =>
      line.trim() === ''
        ? '<div style="height:10px;"></div>'
        : `<p style="margin:0 0 12px;font-size:16px;color:#3f3f46;line-height:1.6;">${escapeHtml(line)}</p>`,
    )
    .join('')

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(opts.clubName)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
          ${buildHeader(opts.clubName, opts.logoUrl, bg, fg)}
          <tr>
            <td style="padding:36px 40px;">
              ${bodyHtml}
            </td>
          </tr>
          ${buildFooter(opts.clubName)}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

/**
 * Envía un mensaje/comunicación genérica a un alumno (módulo Comunicaciones).
 */
export async function sendBroadcastEmail(opts: {
  to: string
  subject: string
  bodyText: string
  clubName: string
  logoUrl?: string | null
  brandColor?: string | null
  replyTo?: string | null
}): Promise<SendEmailResult> {
  if (!process.env.RESEND_API_KEY) {
    return { success: false, error: 'RESEND_API_KEY no configurada' }
  }
  try {
    const replyTo = resolveReplyTo(opts.replyTo)
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: opts.to,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: opts.subject,
      html: buildBroadcastHtml(opts),
    })
    if (error) return { success: false, error: error.message }
    return { success: true, id: data?.id }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Error desconocido' }
  }
}

// ---------------------------------------------------------------------------
// Template: Membresía suspendida / baja del alumno
// ---------------------------------------------------------------------------

type MembershipVariant = 'suspended' | 'cancelled' | 'reactivated'

const MEMBERSHIP_COPY: Record<
  MembershipVariant,
  { banner: string; bannerBg: string; bannerBorder: string; bannerFg: string; title: string; intro: string; dateLabel: string; note: string; cta: string }
> = {
  suspended: {
    banner: '⏸️ Tu membresía está suspendida',
    bannerBg: '#fef3c7',
    bannerBorder: '#fde68a',
    bannerFg: '#92400e',
    title: 'Hola, {{nombre}}',
    intro:
      'Tu membresía en <strong>{{club}}</strong> quedó suspendida. Mientras esté en pausa no se generarán ' +
      'nuevos cobros ni podrás registrar asistencia a clases.',
    dateLabel: 'Suspendida desde',
    note: 'Cuando quieras retomar, contacta directamente a tu academia para reactivar tu membresía.',
    cta: 'Ver mi cuenta →',
  },
  cancelled: {
    banner: 'Tu membresía fue dada de baja',
    bannerBg: '#f4f4f5',
    bannerBorder: '#e4e4e7',
    bannerFg: '#52525b',
    title: 'Hola, {{nombre}}',
    intro:
      'Te informamos que tu membresía en <strong>{{club}}</strong> fue dada de baja. Tu suscripción quedó ' +
      'cancelada y no se generarán cobros nuevos.',
    dateLabel: 'Baja efectiva',
    note:
      'Gracias por haber sido parte de la academia. Si crees que se trata de un error, responde este correo ' +
      'y lo revisamos.',
    cta: 'Ver mi cuenta →',
  },
  reactivated: {
    banner: 'Tu membresía está activa de nuevo',
    bannerBg: '#dcfce7',
    bannerBorder: '#bbf7d0',
    bannerFg: '#166534',
    title: '¡Bienvenido/a de vuelta, {{nombre}}!',
    intro:
      'Tu membresía en <strong>{{club}}</strong> quedó reactivada. Ya puedes volver a entrenar y tu plan ' +
      'retoma su ciclo normal de cobro.',
    dateLabel: 'Activa desde',
    note: 'Puedes revisar tus próximos cobros y el estado de tu membresía desde tu cuenta.',
    cta: 'Ver mi cuenta →',
  },
}

function buildMembershipStatusHtml(opts: {
  variant: MembershipVariant
  athleteName: string
  clubName: string
  clubSlug: string
  planName?: string
  effectiveDate?: string
  logoUrl?: string | null
  brandColor?: string | null
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}) {
  const copy = MEMBERSHIP_COPY[opts.variant]
  const { bg, fg } = getClubBranding(opts.brandColor)
  const showDetails = opts.showDetails !== false
  const hasDetails = showDetails && Boolean(opts.planName || opts.effectiveDate)
  // La baja no lleva botón por defecto: el alumno ya no tiene acceso al portal del club.
  const ctaUrl = opts.buttonOverride?.url || (opts.variant === 'cancelled' ? '' : `${APP_URL}${athletePaymentsEntryPath(opts.clubSlug)}`)
  const ctaText = opts.buttonOverride?.text || copy.cta

  const defaultIntro =
    `<h1 style="margin:0 0 8px;font-size:22px;color:#18181b;">${renderTemplateVars(copy.title, { nombre: escapeHtml(opts.athleteName) })}</h1>` +
    `<p style="margin:0 0 24px;font-size:16px;color:#52525b;line-height:1.6;">${renderTemplateVars(copy.intro, { club: escapeHtml(opts.clubName) })}</p>`

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${copy.banner} – ${opts.clubName}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">

          ${buildHeader(opts.clubName, opts.logoUrl, bg, fg)}

          <!-- Status banner -->
          <tr>
            <td style="background:${copy.bannerBg};padding:12px 40px;border-bottom:1px solid ${copy.bannerBorder};">
              <p style="margin:0;font-size:14px;color:${copy.bannerFg};text-align:center;font-weight:600;">
                ${copy.banner}
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              ${opts.introOverride ? renderIntroHtml(opts.introOverride) : defaultIntro}

              ${hasDetails ? `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border:1px solid #e4e4e7;border-radius:8px;margin-bottom:24px;">
                <tr>
                  <td style="padding:24px;">
                    ${opts.planName ? `<p style="margin:0 0 8px;font-size:13px;color:#71717a;text-transform:uppercase;letter-spacing:0.5px;">Plan</p>
                    <p style="margin:0 0 16px;font-size:16px;color:#18181b;font-weight:600;">${escapeHtml(opts.planName)}</p>` : ''}
                    ${opts.effectiveDate ? `<p style="margin:0 0 8px;font-size:13px;color:#71717a;text-transform:uppercase;letter-spacing:0.5px;">${copy.dateLabel}</p>
                    <p style="margin:0;font-size:16px;color:#18181b;font-weight:600;">${escapeHtml(opts.effectiveDate)}</p>` : ''}
                  </td>
                </tr>
              </table>` : ''}

              ${ctaUrl ? `<table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:${bg};border-radius:8px;text-align:center;">
                    <a href="${ctaUrl}"
                       style="display:inline-block;padding:14px 28px;color:${fg};font-size:15px;font-weight:600;text-decoration:none;">
                      ${ctaText}
                    </a>
                  </td>
                </tr>
              </table>` : ''}

              <p style="margin:24px 0 0;font-size:14px;color:#52525b;line-height:1.6;">
                ${copy.note}
              </p>
            </td>
          </tr>

          ${buildFooter(opts.clubName)}

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

/**
 * Avisa al alumno de un cambio en su membresía: suspensión (pausa temporal), baja de la academia
 * o reactivación. `variant` decide el color, el banner y el texto por defecto.
 */
export async function sendMembershipStatusEmail(opts: {
  variant: MembershipVariant
  to: string
  athleteName: string
  clubName: string
  clubSlug: string
  planName?: string
  effectiveDate?: string
  logoUrl?: string | null
  brandColor?: string | null
  replyTo?: string | null
  subjectOverride?: string
  introOverride?: string
  buttonOverride?: { text: string; url: string }
  showDetails?: boolean
}): Promise<SendEmailResult> {
  if (!process.env.RESEND_API_KEY) {
    console.warn('[email] RESEND_API_KEY no configurada — aviso de membresía no enviado')
    return { success: false, error: 'RESEND_API_KEY no configurada' }
  }

  const defaultSubject =
    opts.variant === 'suspended'
      ? `Tu membresía quedó suspendida – ${opts.clubName}`
      : opts.variant === 'reactivated'
        ? `Tu membresía en ${opts.clubName} está activa de nuevo`
        : `Tu membresía en ${opts.clubName} fue dada de baja`

  try {
    const replyTo = resolveReplyTo(opts.replyTo)
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: opts.to,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: opts.subjectOverride?.trim() || defaultSubject,
      html: buildMembershipStatusHtml(opts),
    })

    if (error) {
      console.error('[email] Error al enviar aviso de membresía:', error)
      return { success: false, error: error.message }
    }

    console.log(`[email] Aviso de membresía (${opts.variant}) enviado a ${opts.to} (id: ${data?.id})`)
    return { success: true, id: data?.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido'
    console.error('[email] Excepción al enviar aviso de membresía:', message)
    return { success: false, error: message }
  }
}

// ---------------------------------------------------------------------------
// Cuentas: código para entrar e invitación al equipo
// ---------------------------------------------------------------------------

type AccountEmail = { to: string; clubName?: string; logoUrl?: string | null; brandColor?: string | null }

/** Un correo de la cuenta. `body` ya viene en HTML. */
async function sendAccountEmail(opts: AccountEmail & { subject: string; title: string; body: string }): Promise<SendEmailResult> {
  const name = escapeHtml(opts.clubName ?? 'ApexLeap')
  const { bg, fg } = getClubBranding(opts.brandColor)
  const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;"><tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="max-width:100%;background:#ffffff;border-radius:12px;overflow:hidden;">
      ${buildHeader(name, opts.logoUrl, bg, fg)}
      <tr><td style="padding:40px;font-size:16px;color:#52525b;line-height:1.6;">
        <h1 style="margin:0 0 16px;font-size:22px;color:#18181b;">${opts.title}</h1>
        ${opts.body}
      </td></tr>
      ${buildFooter(name)}
    </table>
  </td></tr></table>
</body>
</html>`
  try {
    const { data, error } = await getResend().emails.send({ from: FROM_EMAIL, to: opts.to, subject: opts.subject, html })
    return error ? { success: false, error: error.message } : { success: true, id: data?.id }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Error desconocido' }
  }
}

/** El código para confirmar el correo de una cuenta nueva o elegir otra contraseña. */
export function sendAccessCodeEmail({ code, purpose, ...opts }: AccountEmail & { code: string; purpose: 'signup' | 'recovery' }) {
  return sendAccountEmail({
    ...opts,
    subject: `${code} es tu código de ${opts.clubName ?? 'ApexLeap'}`,
    title: purpose === 'signup' ? 'Confirma tu correo' : 'Elige una contraseña nueva',
    body: `<p style="margin:0 0 16px;">Escribe este código donde te lo pidió la app:</p>
        <p style="margin:0 0 16px;font-size:32px;font-weight:700;letter-spacing:6px;color:#18181b;">${code}</p>
        <p style="margin:0;font-size:14px;">Dura una hora. No se lo des a nadie. Si no lo pediste, ignora este correo.</p>`,
  })
}

/** Invita a alguien al equipo de un club. Entra con el rol que le dieron al usar el enlace. */
export function sendTeamInvitationEmail({ clubSlug, ...opts }: AccountEmail & { clubName: string; clubSlug: string }) {
  const { bg, fg } = getClubBranding(opts.brandColor)
  const name = escapeHtml(opts.clubName)
  return sendAccountEmail({
    ...opts,
    subject: `Te invitaron al equipo de ${opts.clubName}`,
    title: `Te invitaron al equipo de ${name}`,
    body: `<p style="margin:0 0 24px;">Entra con este mismo correo, o crea tu cuenta con él, y quedarás en el equipo.</p>
        <p style="margin:0;"><a href="${APP_URL}/${encodeURIComponent(clubSlug)}/signup" style="display:inline-block;padding:14px 28px;border-radius:8px;background:${bg};color:${fg};font-weight:600;text-decoration:none;">Aceptar invitación</a></p>`,
  })
}
