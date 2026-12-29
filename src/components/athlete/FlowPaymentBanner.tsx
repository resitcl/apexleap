'use client'

import { useSearchParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { CheckCircle2, XCircle, X, Clock } from 'lucide-react'

export function FlowPaymentBanner() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const flow = searchParams.get('flow')
  const flowReason = searchParams.get('flow_reason')
  const token = searchParams.get('token')
  const [visible, setVisible] = useState(!!flow)

  useEffect(() => {
    if (!flow) return
    const t = setTimeout(() => {
      dismiss()
    }, flow === 'pending' ? 60_000 : 12_000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow])

  useEffect(() => {
    if (flow !== 'pending' || !token) return
    let cancelled = false
    let tries = 0
    const maxTries = 12 // ~36s (12 x 3s)

    const check = async () => {
      tries += 1
      try {
        const res = await fetch(`/api/payments/flow/reconcile?token=${encodeURIComponent(token)}`, {
          method: 'GET',
          cache: 'no-store',
        })
        const data = (await res.json().catch(() => null)) as { state?: string; reason?: string } | null
        if (cancelled || !data?.state) return

        if (data.state === 'paid' || data.state === 'failed') {
          const nextUrl = new URL(window.location.href)
          nextUrl.searchParams.set('flow', data.state)
          if (data.reason) nextUrl.searchParams.set('flow_reason', data.reason)
          router.replace(nextUrl.pathname + nextUrl.search, { scroll: false })
          router.refresh()
          return
        }
      } catch {
        // retry silently
      }

      if (!cancelled && tries < maxTries) {
        setTimeout(check, 3000)
      }
    }

    const start = setTimeout(check, 2000)
    return () => {
      cancelled = true
      clearTimeout(start)
    }
  }, [flow, token, router])

  if (!flow || !visible) return null

  const paid = flow === 'paid'
  const pending = flow === 'pending'

  function dismiss() {
    setVisible(false)
    const url = new URL(window.location.href)
    url.searchParams.delete('flow')
    url.searchParams.delete('flow_reason')
    url.searchParams.delete('token')
    router.replace(url.pathname + url.search, { scroll: false })
  }

  return (
    <div
      className={`relative rounded-xl border px-5 py-4 flex items-center gap-4 animate-in fade-in slide-in-from-top-2 duration-300 ${
        paid
          ? 'border-success/30 bg-success-soft'
          : pending
            ? 'border-warning/30 bg-warning-soft'
            : 'border-danger/30 bg-danger-soft'
      }`}
    >
      <div
        className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${
          paid ? 'bg-success-soft' : pending ? 'bg-warning-soft' : 'bg-danger-soft'
        }`}
      >
        {paid ? (
          <CheckCircle2 className="w-6 h-6 text-success" />
        ) : pending ? (
          <Clock className="w-6 h-6 text-warning" />
        ) : (
          <XCircle className="w-6 h-6 text-destructive" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className={`text-sm font-semibold ${paid ? 'text-success' : pending ? 'text-warning' : 'text-destructive'}`}>
          {paid ? 'Pago confirmado por Flow' : pending ? 'Pago en validación' : 'Pago no confirmado'}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {paid
            ? 'Tu pago fue procesado exitosamente. La suscripción ya está activa.'
            : pending
              ? 'Estamos esperando la confirmación final de Flow. Esto puede tardar algunos segundos.'
              : 'El pago no pudo ser verificado. Si realizaste el pago, puede tardar unos minutos en reflejarse.'}
        </p>
        {flowReason && (
          <p className="text-xs mt-1 text-muted-foreground">Ref: {flowReason}</p>
        )}
      </div>

      <button
        onClick={dismiss}
        className="w-8 h-8 rounded-lg bg-muted/50 hover:bg-accent flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}
