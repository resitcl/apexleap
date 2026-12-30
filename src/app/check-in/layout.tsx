import type { ReactNode } from 'react'

/** Las páginas de aquí corren en el navegador y no pueden declarar su propio título. */
export const metadata = { title: 'Registrar asistencia' }

export default function CheckInLayout({ children }: { children: ReactNode }) {
  return children
}
