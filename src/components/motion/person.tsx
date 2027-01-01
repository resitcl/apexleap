'use client'

import { ViewTransition, type ComponentProps, type ReactNode } from 'react'
import Link from 'next/link'

export type TravelingPerson = { id: string; name: string; photoUrl?: string | null }

/** A quién se acaba de tocar: su ficha muestra la foto y el nombre al instante, antes de que responda el servidor. */
let touched: TravelingPerson | null = null

export const touchedPerson = (id: string) => (touched?.id === id ? touched : null)

/** Enlace a la ficha de una persona desde una lista. */
export function PersonLink({ person, ...props }: { person: TravelingPerson } & Omit<ComponentProps<typeof Link>, 'href'>) {
  return <Link href={`/dashboard/athletes/${person.id}`} onClick={() => { touched = person }} {...props} />
}

/**
 * Lo que identifica a una persona y viaja entre pantallas: la foto y el nombre de la lista pasan a ser los
 * de su ficha. Cada `part` puede estar una sola vez por persona en la pantalla.
 */
export function PersonTravel({ id, part, children }: { id: string; part: 'photo' | 'name'; children: ReactNode }) {
  return <ViewTransition name={`person-${part}-${id}`} share="travel" default="none">{children}</ViewTransition>
}
