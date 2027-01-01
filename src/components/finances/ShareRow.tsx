import Link from 'next/link'
import { Meter, type Tone } from '@/components/ui/page-kit'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Qué parte del total es cada monto. Va dentro del `<ul>` de un `Panel flush`. */
export function ShareRow({ label, note, amount, total, tone, href }: {
  label: string
  /** Un dato más, al lado del nombre: «12 pagos». */
  note?: string
  amount: number
  total: number
  /** Sin tono, la barra es gris. */
  tone?: Tone
  href?: string
}) {
  const share = total > 0 ? (amount / total) * 100 : 0
  const percent = share > 0 && share < 1 ? 'menos del 1%' : `${Math.round(share)}%`
  const className = 'grid gap-1.5 px-5 py-2.5 md:px-6'
  const body = (
    <>
      <span className="flex justify-between gap-4">
        <span className="min-w-0 truncate"><span className="font-medium">{label}</span>{note && <span className="text-muted-foreground"> {note}</span>}</span>
        <span className="shrink-0 tabular-nums">{formatMoney(amount)} <span aria-hidden className="text-muted-foreground">{percent}</span></span>
      </span>
      <Meter value={share} label={`${percent} del total`} tone={tone} className={tone ? undefined : '[&>*]:bg-subtle-foreground/70'} />
    </>
  )

  return (
    <li className="border-t border-row">
      {href
        ? <Link href={href} className={cn(className, 'outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset')}>{body}</Link>
        : <div className={className}>{body}</div>}
    </li>
  )
}
