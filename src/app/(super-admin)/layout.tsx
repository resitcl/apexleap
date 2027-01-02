export const dynamic = "force-dynamic"

import type { ReactNode } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { AppShell } from "@/components/shell/AppShell"
import { getAccountIdentity } from "@/lib/actions/club-context"
import { isSuperAdmin } from "@/lib/actions/super-admin"
import { MINI_COOKIE } from "@/lib/menu-cookie"
import { ADMIN_MENU } from "@/lib/navigation"

const ROLE = "Administración general"

/** Administración general: todos los clubes de ApexLeap. Usa el mismo armazón que el panel de un club. */
export default async function SuperAdminLayout({ children }: { children: ReactNode }) {
  if (!(await isSuperAdmin())) redirect("/dashboard")
  const { name, email, photoUrl } = await getAccountIdentity()

  return (
    <AppShell
      data={{
        club: { name: "ApexLeap", logoUrl: null },
        user: { name: name ?? email ?? "Tu cuenta", email, photoUrl },
        roles: { club: ROLE, portal: ROLE },
        menus: { club: ADMIN_MENU, portal: null },
        notices: [],
        mini: (await cookies()).get(MINI_COOKIE)?.value === "1",
        isSuperAdmin: true,
      }}
    >
      {children}
    </AppShell>
  )
}
