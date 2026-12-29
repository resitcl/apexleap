import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/page-kit'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { accountTypeLabel, supplierCategoryLabel } from './labels'
import { NewSupplierButton, SupplierActions, type Supplier } from './SupplierDialog'

/** Proveedores del club, con lo que se necesita para llamarlos o transferirles. */
export function SupplierList({ suppliers }: { suppliers: Supplier[] }) {
  if (suppliers.length === 0) {
    return (
      <EmptyState
        title="Todavía no hay proveedores"
        description="Guarda sus datos una vez y tendrás a mano el teléfono y la cuenta para transferirles."
        action={<NewSupplierButton />}
      />
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border">
      <Table>
        <TableHeader className="max-md:hidden">
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-5">Proveedor</TableHead>
            <TableHead>Contacto</TableHead>
            <TableHead>Datos para transferirle</TableHead>
            <TableHead><span className="sr-only">Acciones</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {suppliers.map((supplier) => {
            const contact = [supplier.phone, supplier.email].filter(Boolean)
            const account = [
              supplier.bank_name,
              [accountTypeLabel(supplier.account_type), supplier.account_number].filter(Boolean).join(' '),
              supplier.rut && `RUT ${supplier.rut}`,
            ].filter(Boolean)
            return (
              <TableRow key={supplier.id} className="align-top">
                <TableCell className="w-full max-w-0 pl-4 align-top whitespace-normal md:pl-5">
                  <span className="flex flex-wrap items-center gap-x-2">
                    <span className="min-w-0 font-medium break-words">{supplier.name}</span>
                    {!supplier.is_active && <Badge variant="secondary">Inactivo</Badge>}
                  </span>
                  <span className="block text-muted-foreground">{supplierCategoryLabel(supplier.category)}</span>
                  {/* Lo que en computador va en columnas. */}
                  {[...contact, ...account].map((line) => <span key={line} className="block break-words text-muted-foreground md:hidden">{line}</span>)}
                  {supplier.notes && <span className="block text-xs break-words text-subtle-foreground">{supplier.notes}</span>}
                </TableCell>
                <Lines lines={contact} empty="Sin contacto" />
                <Lines lines={account} empty="Sin datos" />
                <TableCell className="py-1 pr-2 pl-0 align-top md:pr-3"><SupplierActions supplier={supplier} /></TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

function Lines({ lines, empty }: { lines: (string | null)[]; empty: string }) {
  return (
    <TableCell className="align-top text-muted-foreground max-md:hidden">
      {lines.length > 0
        // Se copian para llamar o transferir: van completos, sin puntos suspensivos.
        ? lines.map((line) => <span key={line} className="block w-max max-w-64 break-words whitespace-normal tabular-nums">{line}</span>)
        : <span className="text-subtle-foreground">{empty}</span>}
    </TableCell>
  )
}
