'use client'

import { leave } from './leave'

export function SignOutButton({ className }: { className?: string }) {
  return <button type="button" className={className} onClick={() => void leave()}>Cerrar sesión</button>
}
