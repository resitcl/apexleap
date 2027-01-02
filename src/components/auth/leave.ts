import { toast } from 'sonner'
import { signOut } from '@/lib/actions/account'

/** Cierra la sesión y carga todo de nuevo: nada de lo que vio esta cuenta queda en la memoria del navegador. */
export async function leave() {
  try {
    await signOut()
    window.location.assign('/')
  } catch {
    toast.error('No se pudo cerrar la sesión. Revisa tu conexión e inténtalo de nuevo.')
  }
}
