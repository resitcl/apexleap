import { redirect } from "next/navigation"

/** Repetía el tablero de Pagos y ningún enlace llevaba aquí; se mantiene la dirección por si quedó guardada. */
export default function PaymentsOverviewPage() {
  redirect("/dashboard/payments")
}
