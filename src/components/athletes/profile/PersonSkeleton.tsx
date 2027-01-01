'use client'

import { usePathname } from 'next/navigation'
import { PersonTravel, touchedPerson } from '@/components/motion/person'
import { PageHeader } from '@/components/shell/PageHeader'
import { BlockSkeleton, PageSkeleton } from '@/components/shell/PageSkeleton'
import { Page } from '@/components/ui/page-kit'
import { PersonAvatar } from '@/components/ui/person-avatar'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Mientras llega una ficha. Si se entró tocando a la persona en una lista, su foto y su nombre ya se
 * conocen: van de inmediato en su lugar definitivo y solo falta el resto.
 */
export function PersonSkeleton() {
  // Por la dirección y no por los parámetros: la carga de la lista también la usa, y ahí todavía no hay `id`.
  const id = usePathname().split('/')[3] ?? ''
  const person = touchedPerson(id)
  if (!person) return <PageSkeleton />

  return (
    <Page loading>
      <span role="status" className="sr-only">Cargando…</span>
      <PageHeader
        back={{ href: '/dashboard/athletes' }}
        title={<PersonTravel id={id} part="name"><span className="inline-block">{person.name}</span></PersonTravel>}
        current={person.name}
        lead={<PersonTravel id={id} part="photo"><PersonAvatar name={person.name} photoUrl={person.photoUrl} className="size-16 md:size-20" /></PersonTravel>}
        description={<Skeleton className="mt-1 h-4 w-44 max-w-full" />}
        tabs={<Skeleton className="h-6 w-80 max-w-full" />}
      />
      <div aria-busy="true" className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-6"><BlockSkeleton rows={2} /><BlockSkeleton rows={5} /></div>
        <BlockSkeleton rows={6} />
      </div>
    </Page>
  )
}
