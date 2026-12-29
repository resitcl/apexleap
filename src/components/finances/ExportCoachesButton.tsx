'use client'

import { toast } from 'sonner'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { todayYmd } from '@/lib/billing-utils'
import { plural } from '@/lib/format'
import { downloadCsv } from '@/lib/csv'
import { salaryTypeLabel } from './labels'
import type { PaidPerson } from './PersonDialog'

export function ExportCoachesButton({ people }: { people: (PaidPerson & { created_at: string })[] }) {
  function download() {
    if (people.length === 0) { toast.error('No hay sueldos que exportar'); return }
    try {
      downloadCsv(`sueldos-${todayYmd()}.csv`, [
        ['Nombre', 'Correo', 'Teléfono', 'Especialidad', 'Cómo se le paga', 'Monto', 'Activo', 'Registrado'],
        ...people.map((p) => [
          p.name,
          p.email ?? '',
          p.phone ?? '',
          p.specialty ?? '',
          salaryTypeLabel(p.salary_type),
          p.salary_amount != null ? Number(p.salary_amount).toFixed(2) : '',
          p.is_active ? 'Sí' : 'No',
          new Date(p.created_at).toLocaleDateString('es-CL'),
        ]),
      ])
      toast.success(plural(people.length, 'persona exportada', 'personas exportadas'))
    } catch {
      toast.error('No se pudo exportar. Inténtalo de nuevo.')
    }
  }

  return <Button type="button" variant="outline" onClick={download}><Download />Exportar sueldos</Button>
}
