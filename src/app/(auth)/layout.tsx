import Link from 'next/link'
import type { ReactNode } from 'react'
import { ClubMark } from '@/components/shell/ClubMark'

/** Entrar o crear una cuenta sin pasar por un club. Cada club tiene sus propias páginas, con su marca. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      <Link href="/" className="flex items-center gap-2.5 rounded-md text-base font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <ClubMark name="ApexLeap" logoUrl={null} />
        ApexLeap
      </Link>
      {children}
    </main>
  )
}
