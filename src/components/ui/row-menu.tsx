'use client'

import { Fragment } from 'react'
import Link from 'next/link'
import { Ellipsis, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export type RowMenuItem = {
  label: string
  icon: LucideIcon
  disabled?: boolean
  /** Va al final, separada y en rojo. */
  destructive?: boolean
} & ({ onSelect: () => void; href?: never } | { href: string; onSelect?: never })

/**
 * Menú «…» de una fila. Los diálogos que abren sus opciones van fuera de él y se controlan con estado:
 * al cerrarse, el menú desmonta todo lo que tiene dentro.
 */
export function RowMenu({ label, items, className }: {
  /** De qué son las acciones: «Acciones para Ana Soto». */
  label: string
  items: (RowMenuItem | false | null | undefined)[]
  className?: string
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} className={className ?? 'max-md:size-11'}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {items.map((item, i) => item && (
          <Fragment key={item.label}>
            {item.destructive && i > 0 && <DropdownMenuSeparator />}
            {item.href !== undefined ? (
              <DropdownMenuItem asChild className="max-md:min-h-11">
                <Link href={item.href}><item.icon />{item.label}</Link>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                variant={item.destructive ? 'destructive' : 'default'}
                disabled={item.disabled}
                className="max-md:min-h-11"
                // El menú tiene que cerrarse antes: si no, recupera el foco y cierra el diálogo recién abierto.
                onSelect={() => setTimeout(item.onSelect, 0)}
              >
                <item.icon />
                {item.label}
              </DropdownMenuItem>
            )}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
