'use client'

import { useOptimistic, useTransition } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { monthName, shiftMonth } from './months'

/** El mes que se mira: flechas para el anterior y el siguiente, y la lista para saltar a otro. */
export function MonthPicker({ month, current }: { month: string; current: string }) {
  const router = useRouter()
  const params = useSearchParams()
  // Muestra el mes elegido al tiro, sin esperar a que lleguen sus cifras.
  const [shown, setShown] = useOptimistic(month)
  const [, startTransition] = useTransition()

  function hrefFor(to: string) {
    const next = new URLSearchParams(params.toString())
    next.set('month', to)
    // Las fechas del filtro son de un mes: en otro no calzaría ningún gasto.
    for (const key of ['page', 'dateFrom', 'dateTo']) next.delete(key)
    return `/dashboard/finances?${next}`
  }

  function jump(to: string) {
    startTransition(() => {
      setShown(to)
      router.push(hrefFor(to), { scroll: false })
    })
  }

  const recent = Array.from({ length: 25 }, (_, i) => shiftMonth(current, 1 - i))
  const months = [...new Set([...recent, month])].sort().reverse()

  const step = (by: number, label: string, icon: React.ReactNode) => (
    <Button asChild variant="outline" size="icon">
      <Link href={hrefFor(shiftMonth(month, by))} scroll={false} aria-label={label}>{icon}</Link>
    </Button>
  )

  return (
    <div className="flex items-center gap-1 max-md:w-full">
      {step(-1, 'Mes anterior', <ChevronLeft />)}
      <select aria-label="Mes" value={shown} onChange={(e) => jump(e.target.value)} className="field max-md:flex-1">
        {months.map((m) => <option key={m} value={m}>{sentence(monthName(m, true))}</option>)}
      </select>
      {step(1, 'Mes siguiente', <ChevronRight />)}
    </div>
  )
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
