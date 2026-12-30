'use client'

import { useEffect, useRef } from 'react'
import { Segmented } from '@/components/ui/page-kit'
import { FINANCE_TABS, financesHref, type FinanceTab } from './filters'

/** Las vistas de Finanzas. En celular no caben las cinco: se desplazan de lado, con la actual a la vista. */
export function FinanceViews({ tab, month }: { tab: FinanceTab; month: string | undefined }) {
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const box = boxRef.current
    const active = box?.querySelector<HTMLElement>('[aria-current]')
    if (box && active) box.scrollLeft = active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2
  }, [tab])

  return (
    <div
      ref={boxRef}
      className="relative max-md:-mx-4 max-md:w-screen max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden"
    >
      <div className="w-max">
        <Segmented
          label="Qué ver"
          items={FINANCE_TABS.map(({ key, label }) => ({
            label,
            href: financesHref({ tab: key === 'overview' ? '' : key, month }),
            active: key === tab,
          }))}
        />
      </div>
    </div>
  )
}
