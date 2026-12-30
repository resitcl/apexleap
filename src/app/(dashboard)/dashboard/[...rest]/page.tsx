import { notFound } from 'next/navigation'

/**
 * Recoge las direcciones del panel que no existen. Sin esta ruta, Next las resuelve fuera del panel y
 * la persona se queda sin menú; aquí `not-found.tsx` se muestra dentro del armazón de siempre.
 */
export default function UnknownDashboardPage() {
  notFound()
}
