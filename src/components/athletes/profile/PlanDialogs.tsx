'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { setAthleteBillingDay } from '@/lib/actions/athletes'
import { createSubscription } from '@/lib/actions/subscriptions'
import {
  calculateNextPeriodStart,
  calculatePeriodStartForPayment,
  nowInTimeZone,
  parseYmd,
  todayYmd,
  ymdFromDate,
  type BillingCycle,
} from '@/lib/billing-utils'
import { errorText } from '@/lib/error-text'
import { formatDay, formatPlanPrice } from '@/lib/format'
import type { ProfilePlan } from './data'

const LONG: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }

type PlanProps = {
  athleteId: string
  person: string
  /** Los planes que hoy se pueden asignar. */
  plans: ProfilePlan[]
  /** El que tiene ahora, si tiene uno activo. */
  current: ProfilePlan | null
  timeZone: string
}

/** Asigna un plan o cambia el que tiene. */
export function PlanButton({ variant = 'link', ...props }: PlanProps & { variant?: 'link' | 'default' }) {
  const [open, setOpen] = useState(false)
  const label = props.current ? 'Cambiar plan' : 'Asignar plan'
  return (
    <>
      <Button type="button" variant={variant} size="sm" className={variant === 'link' ? 'px-0' : undefined} onClick={() => setOpen(true)}>{label}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <PlanForm {...props} title={label} onClose={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

function PlanForm({ athleteId, person, plans, current, timeZone, title, onClose }: PlanProps & { title: string; onClose: () => void }) {
  const options = plans.filter((p) => p.id !== current?.id)
  const [planId, setPlanId] = useState(options[0]?.id ?? '')
  const [startDate, setStartDate] = useState(() => todayYmd(timeZone))
  const [saving, setSaving] = useState(false)
  const plan = options.find((p) => p.id === planId)
  const next = plan && startDate ? calculateNextPeriodStart(parseYmd(startDate), plan.billing_cycle as BillingCycle) : null

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await createSubscription({ athlete_id: athleteId, plan_id: planId, status: 'active', start_date: startDate, auto_renew: true })
      toast.success(`${person} quedó con ${plan?.name}`)
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo asignar el plan. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {!plan ? (current ? 'El club no tiene otro plan activo.' : 'El club no tiene planes activos.')
            : current ? `Reemplaza a ${current.name}, que termina al guardar.`
            : `${person} empieza con este plan.`}
        </DialogDescription>
      </DialogHeader>
      {plan && (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor="profile-plan">Plan</Label>
            <select id="profile-plan" value={planId} onChange={(e) => setPlanId(e.target.value)} className="field w-full">
              {options.map((p) => <option key={p.id} value={p.id}>{p.name}, {formatPlanPrice(p.price, p.billing_cycle)}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="profile-plan-start">Empieza el</Label>
            <Input id="profile-plan-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </div>
          <p className="text-muted-foreground">
            El primer pago no se crea solo: regístralo con «Registrar pago».
            {next && ` La cuota siguiente se emite el ${formatDay(ymdFromDate(next), LONG)}.`}
          </p>
        </>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>{plan ? 'Cancelar' : 'Cerrar'}</Button>
        {plan && <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : title}</Button>}
      </DialogFooter>
    </form>
  )
}

type DayProps = {
  athleteId: string
  person: string
  /** Día del mes en que se le cobra hoy. */
  day: number | null
  cycle: string
  timeZone: string
}

/** Cambia el día del mes en que se emite la cuota. */
export function BillingDayButton(props: DayProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="link" size="sm" className="h-auto px-0 max-md:min-h-11" onClick={() => setOpen(true)}>Cambiar día</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <BillingDayForm {...props} onClose={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

function BillingDayForm({ athleteId, person, day: currentDay, cycle, timeZone, onClose }: DayProps & { onClose: () => void }) {
  const [day, setDay] = useState(Math.min(currentDay ?? 1, 28))
  const [saving, setSaving] = useState(false)
  // El mismo cálculo que hace el servidor al guardar.
  const { periodStart } = calculatePeriodStartForPayment(day, nowInTimeZone(timeZone), cycle as BillingCycle, null)
  const next = calculateNextPeriodStart(periodStart, cycle as BillingCycle)

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await setAthleteBillingDay(athleteId, day)
      toast.success(`A ${person} se le cobra el día ${day}`)
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo cambiar el día de cobro. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Cambiar día de cobro</DialogTitle>
        <DialogDescription>El día del mes en que se emite la cuota de {person}.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="billing-day">Día del mes</Label>
        <select id="billing-day" value={day} onChange={(e) => setDay(Number(e.target.value))} className="field w-full">
          {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        {next && <p className="text-muted-foreground">Su próxima cuota se emite el {formatDay(ymdFromDate(next), LONG)}.</p>}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
      </DialogFooter>
    </form>
  )
}
