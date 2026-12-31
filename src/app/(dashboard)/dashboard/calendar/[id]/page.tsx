import Link from "next/link"
import { notFound } from "next/navigation"
import { Pencil } from "lucide-react"
import { ACCESS_RULES, dayNames, timeRange } from "@/components/calendar/format"
import { DeactivateScheduleButton, ReactivateScheduleButton } from "@/components/calendar/ScheduleActions"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DataList, Page, Panel } from "@/components/ui/page-kit"
import { getClubId, requireClubStaffPage } from "@/lib/actions/club-context"
import { formatDay } from "@/lib/format"
import { recordTitle } from "@/lib/page-title"
import { createAdminClient } from "@/lib/supabase/admin"

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return recordTitle("schedules", (await params).id, "Clase")
}

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function ScheduleDetailPage({ params }: PageProps) {
  await requireClubStaffPage()
  const { id } = await params
  const clubId = await getClubId()
  const admin = createAdminClient()

  const { data: schedule, error } = await admin
    .from("schedules")
    .select("*, venues(id, name)")
    .eq("id", id)
    .eq("club_id", clubId)
    .single()

  if (error || !schedule) notFound()

  // Attendance count for this schedule in the last 30 days
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  const { count: attendanceCount } = await admin
    .from('attendance')
    .select('id', { count: 'exact', head: true })
    .eq('schedule_id', id)
    .eq('club_id', clubId)
    .gte('checked_in_at', thirtyDaysAgo.toISOString())

  const venue = schedule.venues as { id: string; name: string } | null
  const fullDate = (ymd: string) => formatDay(ymd, { day: "numeric", month: "long", year: "numeric" })
  const edit = (variant?: "outline") => (
    <Button asChild variant={variant}><Link href={`/dashboard/calendar/${id}/edit`}><Pencil />Editar</Link></Button>
  )

  return (
    <Page>
      <PageHeader
        back={{ href: "/dashboard/calendar", label: "Calendario" }}
        title={schedule.name}
        status={!schedule.is_active && <Badge variant="secondary">Desactivada</Badge>}
        description={schedule.description || undefined}
        more={schedule.is_active ? <DeactivateScheduleButton scheduleId={id} name={schedule.name} /> : edit("outline")}
        actions={schedule.is_active ? edit() : <ReactivateScheduleButton scheduleId={id} name={schedule.name} />}
      />

      <Panel
        title="Datos de la clase"
        className="w-full max-w-xl"
        aside={
          <Link href={`/dashboard/attendance?tab=history&scheduleId=${id}`} className="font-medium text-muted-foreground hover:text-foreground max-md:py-3">
            Ver asistencia
          </Link>
        }
      >
        <DataList
          items={[
            { label: "Días", value: dayNames(schedule.day_of_week as number[]) },
            { label: "Horario", value: timeRange(schedule.start_time, schedule.end_time) },
            { label: "Sede", value: venue?.name ?? "Sin sede" },
            { label: "Cupo", value: schedule.capacity ?? "Sin límite" },
            { label: "Acceso", value: ACCESS_RULES[schedule.access_rule] ?? "Con perfil completo" },
            { label: "Desde", value: fullDate(schedule.start_date) },
            { label: "Hasta", value: schedule.end_date ? fullDate(schedule.end_date) : "Sin fecha de término" },
            { label: "Asistencias en los últimos 30 días", value: attendanceCount ?? 0 },
          ]}
        />
      </Panel>
    </Page>
  )
}
