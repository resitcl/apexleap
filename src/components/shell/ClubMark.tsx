import Image from 'next/image'

/** Logo del club o, si no tiene, sus iniciales sobre el color de marca. */
export function ClubMark({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  if (logoUrl) {
    return <Image src={logoUrl} alt="" width={28} height={28} className="size-7 shrink-0 rounded-lg object-cover" />
  }
  return (
    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
      {initials(name)}
    </span>
  )
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'AL'
}
