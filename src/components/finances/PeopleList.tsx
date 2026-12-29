import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/page-kit'
import { PersonAvatar } from '@/components/ui/person-avatar'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { getExpenses } from '@/lib/actions/finances'
import { formatMoney, plural } from '@/lib/format'
import { salaryTypeLabel } from './labels'
import { EditPersonButton, NewPersonButton, type PaidPerson } from './PersonDialog'

/** A quiénes les paga el club, cuánto y qué se les ha pagado este mes. */
export function PeopleList({ people, expenses, month }: {
  people: PaidPerson[]
  /** Los gastos del mes en curso. */
  expenses: Awaited<ReturnType<typeof getExpenses>>['expenses']
  /** «diciembre» */
  month: string
}) {
  if (people.length === 0) {
    return (
      <EmptyState
        title="Todavía no hay nadie en sueldos"
        description="Agrega a quienes trabajan en el club para saber cuánto se les paga cada mes."
        action={<NewPersonButton />}
      />
    )
  }

  const fixed = people.filter((p) => p.is_active && p.salary_type === 'fixed' && p.salary_amount)
  const payroll = fixed.reduce((sum, p) => sum + Number(p.salary_amount), 0)
  const paidTo = (name: string) => expenses
    .filter((e) => e.paid_to && e.paid_to.toLowerCase().includes(name.toLowerCase()))
    .reduce((sum, e) => sum + Number(e.amount), 0)

  return (
    <>
      {payroll > 0 && (
        <p className="-mb-2 text-muted-foreground">
          <span className="font-medium text-foreground tabular-nums">{formatMoney(payroll)} al mes</span> en {plural(fixed.length, 'sueldo fijo', 'sueldos fijos')}
        </p>
      )}
      <div className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader className="max-md:hidden">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">Nombre</TableHead>
              <TableHead className="max-lg:hidden">Contacto</TableHead>
              <TableHead>Cómo se le paga</TableHead>
              <TableHead className="text-right">Pagado en {month}</TableHead>
              <TableHead><span className="sr-only">Editar</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {people.map((person) => {
              const paid = paidTo(person.name)
              const pay = payOf(person)
              return (
                <TableRow key={person.id}>
                  <TableCell className="w-full max-w-0 pl-4 md:pl-5">
                    <span className="flex items-center gap-3">
                      <PersonAvatar name={person.name} className="max-md:size-10" />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-medium">{person.name}</span>
                          {!person.is_active && <Badge variant="secondary">Inactivo</Badge>}
                        </span>
                        {person.specialty && <span className="block truncate text-muted-foreground max-md:hidden">{person.specialty}</span>}
                        <span className="block truncate text-muted-foreground md:hidden">{pay}</span>
                        {paid > 0 && <span className="block truncate text-muted-foreground md:hidden">{formatMoney(paid)} pagado en {month}</span>}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground max-lg:hidden">
                    <span className="block max-w-60 truncate">{person.email}</span>
                    {person.phone}
                  </TableCell>
                  <TableCell className="tabular-nums max-md:hidden">{pay}</TableCell>
                  <TableCell className="text-right tabular-nums max-md:hidden">
                    {paid > 0 ? formatMoney(paid) : <span className="text-subtle-foreground">Sin pagos</span>}
                  </TableCell>
                  <TableCell className="py-1 pr-2 pl-0 md:pr-3"><EditPersonButton person={person} /></TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">
        Lo pagado sale de los gastos de {month} que llevan su nombre en «Pagado a».
      </p>
    </>
  )
}

/** «$450.000 al mes», «$15.000 por clase», «20% de los ingresos». */
function payOf({ salary_type: type, salary_amount: amount }: PaidPerson): string {
  if (!amount) return salaryTypeLabel(type)
  if (type === 'percentage') return `${Number(amount).toLocaleString('es-CL')}% de los ingresos`
  return `${formatMoney(amount)} ${type === 'per_session' ? 'por clase' : 'al mes'}`
}
