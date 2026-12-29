import { redirect } from "next/navigation"

/** La lista de clubes ahora es la portada de la administración general. */
export default function SuperAdminClubsPage() {
  redirect("/super-admin")
}
