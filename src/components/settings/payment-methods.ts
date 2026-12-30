import type { updatePaymentSettings } from '@/lib/actions/settings'
import { getEnabledPaymentMethodIdsFromClubSettings } from '@/lib/payment-methods'

/** Lo que se guarda en `clubs.settings.payment_settings`. Se escribe completo cada vez. */
export type PaymentSettings = Required<Parameters<typeof updatePaymentSettings>[0]>
export type Gateway = PaymentSettings['flow']
export type GatewayId = 'flow' | 'mercadopago' | 'webpay' | 'khipu'
export type MethodId = 'transfer' | 'cash' | GatewayId

type GatewayInfo = {
  /** La app cobra con esta pasarela. Webpay y Khipu solo guardan sus claves: no se ofrecen al pagar. */
  connected: boolean
  /** Tal como se llaman en el sitio de cada una: hay que encontrarlas ahí. */
  keys: { key: 'api_key' | 'secret_key' | 'commerce_code'; label: string; secret?: boolean }[]
}

export const GATEWAYS: Record<GatewayId, GatewayInfo> = {
  flow: {
    connected: true,
    keys: [{ key: 'api_key', label: 'API Key' }, { key: 'secret_key', label: 'Secret Key', secret: true }],
  },
  mercadopago: {
    connected: true,
    keys: [{ key: 'api_key', label: 'Public Key' }, { key: 'secret_key', label: 'Access Token', secret: true }],
  },
  webpay: {
    connected: false,
    keys: [
      { key: 'commerce_code', label: 'Código de comercio' },
      { key: 'api_key', label: 'API Key' },
      { key: 'secret_key', label: 'Secret Key', secret: true },
    ],
  },
  khipu: {
    connected: false,
    keys: [{ key: 'api_key', label: 'Receiver ID' }, { key: 'secret_key', label: 'Secret', secret: true }],
  },
}

export const METHODS: { id: MethodId; label: string; description: string }[] = [
  { id: 'transfer', label: 'Transferencia', description: 'Envían el comprobante y tú confirmas el pago.' },
  { id: 'cash', label: 'Efectivo', description: 'Tú confirmas el pago cuando lo recibes.' },
  { id: 'flow', label: 'Flow', description: 'Pagan en línea y el pago se confirma solo.' },
  { id: 'mercadopago', label: 'Mercado Pago', description: 'Pagan en línea y el pago se confirma solo.' },
  { id: 'webpay', label: 'Webpay', description: 'Todavía no se puede cobrar con Webpay desde la app.' },
  { id: 'khipu', label: 'Khipu', description: 'Todavía no se puede cobrar con Khipu desde la app.' },
]

const isOffline = (id: MethodId): id is 'transfer' | 'cash' => id === 'transfer' || id === 'cash'

export function isMethodOn(id: MethodId, settings: PaymentSettings): boolean {
  return isOffline(id) ? settings.enabled_methods.includes(id) : settings[id].enabled
}

/** Lo que hay que cambiar para ofrecer un medio o dejar de hacerlo. */
export function switchMethod(id: MethodId, settings: PaymentSettings, on: boolean): Partial<PaymentSettings> {
  if (!isOffline(id)) return { [id]: { ...settings[id], enabled: on } }
  const others = settings.enabled_methods.filter((m) => m !== id)
  return { enabled_methods: on ? [...others, id] : others }
}

/** Con estas claves la pasarela no cobra de verdad. */
export function isTestMode(id: GatewayId, gateway: Gateway): boolean {
  // Mercado Pago no usa el interruptor: lo deciden las claves (ver src/lib/mercadopago.ts).
  if (id === 'mercadopago') return gateway.secret_key.trim().startsWith('TEST-')
  return gateway.sandbox
}

export function methodStatus(id: MethodId, settings: PaymentSettings): { label: string; variant: 'success' | 'warning' | 'secondary' } {
  if (!isOffline(id) && !GATEWAYS[id].connected) return { label: 'No disponible', variant: 'secondary' }
  if (!isMethodOn(id, settings)) return { label: 'Apagado', variant: 'secondary' }
  // La misma regla con que el portal decide qué ofrecer.
  if (!getEnabledPaymentMethodIdsFromClubSettings({ payment_settings: settings })?.includes(id)) return { label: 'Faltan datos', variant: 'warning' }
  if (!isOffline(id) && isTestMode(id, settings[id])) return { label: 'En prueba', variant: 'warning' }
  return { label: 'Activo', variant: 'success' }
}

const NO_BANK: Required<PaymentSettings['bank_info']> = {
  bank_name: '', account_type: '', account_number: '', account_holder: '', rut: '', email: '', whatsapp_phone: '',
}
const NO_GATEWAY: Gateway = { enabled: false, sandbox: true, api_key: '', secret_key: '', commerce_code: '', checkout_url: '' }

/** Completa lo guardado con los valores de partida, sin perder lo que esta pantalla no muestra. */
export function toPaymentSettings(saved?: Partial<PaymentSettings> | null): PaymentSettings {
  return {
    ...saved,
    enabled_methods: saved?.enabled_methods ?? ['transfer', 'cash'],
    bank_info: { ...NO_BANK, ...saved?.bank_info },
    flow: { ...NO_GATEWAY, ...saved?.flow },
    webpay: { ...NO_GATEWAY, ...saved?.webpay },
    mercadopago: { ...NO_GATEWAY, ...saved?.mercadopago },
    khipu: { ...NO_GATEWAY, ...saved?.khipu },
    cash_instructions: saved?.cash_instructions ?? '',
    billing_policy: saved?.billing_policy === 'accumulate' ? 'accumulate' : 'suspend',
    reminders_enabled: saved?.reminders_enabled === true,
  }
}
