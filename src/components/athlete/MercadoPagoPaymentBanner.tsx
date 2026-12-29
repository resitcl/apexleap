'use client'

import { useSearchParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { GatewayNotice } from '@/components/athlete/GatewayNotice'

export function MercadoPagoPaymentBanner() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const mp = searchParams.get('mp')
  const mpReason = searchParams.get('mp_reason')
  const mpRef = searchParams.get('mp_ref')
  const mpPid = searchParams.get('mp_pid')
  const [visible, setVisible] = useState(!!mp)

  useEffect(() => {
    if (!mp) return
    const t = setTimeout(() => {
      dismiss()
    }, mp === 'pending' ? 60_000 : 12_000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mp])

  useEffect(() => {
    if (mp !== 'pending' || !mpRef) return
    let cancelled = false
    let tries = 0
    const maxTries = 12 // ~36s (12 x 3s)

    const check = async () => {
      tries += 1
      try {
        const qs = new URLSearchParams({ ext: mpRef })
        if (mpPid) qs.set('mp_pid', mpPid)
        const res = await fetch(`/api/payments/mercadopago/reconcile?${qs.toString()}`, {
          method: 'GET',
          cache: 'no-store',
        })
        const data = (await res.json().catch(() => null)) as { state?: string; reason?: string } | null
        if (cancelled || !data?.state) return

        if (data.state === 'paid' || data.state === 'failed') {
          const nextUrl = new URL(window.location.href)
          nextUrl.searchParams.set('mp', data.state)
          if (data.reason) nextUrl.searchParams.set('mp_reason', data.reason)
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
  }, [mp, mpRef, mpPid, router])

  if (!mp || !visible) return null

  function dismiss() {
    setVisible(false)
    const url = new URL(window.location.href)
    url.searchParams.delete('mp')
    url.searchParams.delete('mp_reason')
    url.searchParams.delete('mp_ref')
    url.searchParams.delete('mp_pid')
    router.replace(url.pathname + url.search, { scroll: false })
  }

  return <GatewayNotice gateway="Mercado Pago" state={mp} reason={mpReason} onClose={dismiss} />
}
