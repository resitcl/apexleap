import type { ReactNode } from 'react'
import { ClubMark } from '@/components/shell/ClubMark'
import { clubThemeCss } from '@/lib/club-branding'
import type { getClubBySlug } from '@/lib/actions/onboarding'

type Club = NonNullable<Awaited<ReturnType<typeof getClubBySlug>>>

/** Página de ingreso de un club: su logo, su nombre y el formulario, con su color. */
export function TenantAuthPage({ club, title, children }: { club: Club; title: string; children: ReactNode }) {
  const themeCss = clubThemeCss(club.primary_color, club.use_brand_primary_for_ui)
  const about = [club.sport_type, club.city].filter(Boolean).join(' en ')
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      {themeCss && <style dangerouslySetInnerHTML={{ __html: themeCss }} />}
      <div className="flex max-w-md flex-col items-center text-center">
        <ClubMark name={club.name} logoUrl={club.logo_url?.trim() || null} size="lg" />
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.01em] text-balance">{title}</h1>
        {about && <p className="mt-1 text-sm text-muted-foreground">{about}</p>}
      </div>
      {children}
    </main>
  )
}
