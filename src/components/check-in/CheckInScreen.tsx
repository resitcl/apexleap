import type { ReactNode } from 'react'
import { Check, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/** Lo que se ve al escanear un QR: una sola cosa a la vez, para leerla de pie en la puerta. */
export function CheckInScreen({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10 text-sm">
      <div className="w-full max-w-sm">{children}</div>
    </main>
  )
}

export function CheckInHeading({ children }: { children?: ReactNode }) {
  return (
    <div className="text-center">
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">Registra tu asistencia</h1>
      {children && <p className="mt-1 text-muted-foreground">{children}</p>}
    </div>
  )
}

export function CheckInWorking({ message, hint }: { message: string; hint?: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 text-center">
      <Loader2 aria-hidden className="size-8 animate-spin text-muted-foreground" />
      <p className="text-base font-semibold">{message}</p>
      {hint && <p className="text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function CheckInDone({ name, already, details, progress, action }: {
  name: string
  /** Ya la había registrado antes: no es una falla, y no hay que volver a marcarla. */
  already: boolean
  details: (string | null | undefined)[]
  /** Cuánto le falta para su próximo grado o cinturón. */
  progress?: string
  action?: ReactNode
}) {
  return (
    <div role="status" className="flex flex-col items-center text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
        <Check aria-hidden className="size-8" />
      </span>
      <h1 className="mt-5 text-2xl font-semibold tracking-[-0.01em]">
        {already ? 'Tu asistencia ya estaba registrada' : 'Asistencia registrada'}
      </h1>
      {name && <p className="mt-1 text-base font-medium">{name}</p>}
      <p className="mt-1 text-muted-foreground">{details.filter(Boolean).join(', ')}</p>
      {progress && <p className="mt-6 w-full rounded-xl border px-4 py-3 font-medium">{progress}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function CheckInFailed({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-danger-soft text-danger">
        <X aria-hidden className="size-8" />
      </span>
      <h1 className="mt-5 text-2xl font-semibold tracking-[-0.01em]">No se registró tu asistencia</h1>
      <p className="mt-1 text-muted-foreground">{message}</p>
      {onRetry && <Button type="button" onClick={onRetry} className="mt-6 h-11">Intentar de nuevo</Button>}
    </div>
  )
}

/** El RUT y el botón de marcar, para los QR que se usan sin cuenta. */
export function DocumentForm({ value, onChange, onSubmit, autoFocus, children }: {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  autoFocus?: boolean
  children?: ReactNode
}) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (value.trim()) onSubmit() }} className="mt-6 flex flex-col gap-5">
      {children}
      <div className="grid gap-1.5">
        <Label htmlFor="document">RUT o documento</Label>
        <Input id="document" required autoFocus={autoFocus} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Ej.: 12345678-9" className="md:h-11" />
      </div>
      <Button type="submit" className="h-11">Marcar asistencia</Button>
    </form>
  )
}
