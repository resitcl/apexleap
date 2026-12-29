import { resolveBjjFederationLogoSrc } from '@/lib/bjj-federation-logos'
import { cn } from '@/lib/utils'

/** Logo de la federación, si es de las conocidas. Es un adorno: el nombre va siempre escrito al lado. */
export function BjjFederationLogo({ federation, className }: { federation: string; className?: string }) {
  const src = resolveBjjFederationLogoSrc(federation)
  if (!src) return null

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={cn('h-10 w-25 shrink-0 rounded-lg border object-cover', className)} />
  )
}
