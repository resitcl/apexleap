'use client'

import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Panel } from '@/components/ui/page-kit'
import { createPlan, updatePlan } from '@/lib/actions/plans'
import type { PlanInput } from '@/lib/actions/plans'
import { DEFAULT_GRACE_DAYS } from '@/lib/athlete-enrollment-shared'

const optionalPositiveInt = z.preprocess(
  (value) => value === '' || value == null ? null : value,
  z.coerce.number().int().positive().nullable()
)

// Vacío no es 0: con 0 el portal se limita al primer día de atraso.
const graceDays = z.preprocess(
  (value) => value === '' || value == null ? DEFAULT_GRACE_DAYS : value,
  z.coerce.number().int().min(0)
)

const formSchema = z.object({
  name: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
  description: z.string().optional(),
  price: z.coerce.number().min(0, 'El precio no puede ser negativo'),
  enrollment_fee: z.coerce.number().min(0).default(0),
  billing_cycle: z.enum(['monthly', 'quarterly', 'semiannual', 'annual', 'single']),
  session_limit: optionalPositiveInt,
  multi_sede: z.boolean().default(false),
  content_level: z.string().optional().nullable(),
  grace_period_days: graceDays,
  is_visible: z.boolean().default(true),
  is_active: z.boolean().default(true),
})

type FormValues = z.infer<typeof formSchema>

interface Props {
  planId?: string
  defaultValues?: Partial<FormValues>
  /** «alumnos», «jugadores»: como les dice el club, en minúscula. */
  people: string
}

export function PlanForm({ planId, defaultValues, people }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const isEditing = !!planId

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      description: '',
      price: 0,
      enrollment_fee: 0,
      billing_cycle: 'monthly',
      session_limit: undefined,
      multi_sede: false,
      content_level: '',
      grace_period_days: DEFAULT_GRACE_DAYS,
      is_visible: true,
      is_active: true,
      ...defaultValues,
    },
  })

  async function onSubmit(values: FormValues) {
    setLoading(true)
    try {
      const input: PlanInput = {
        ...values,
        session_limit: values.session_limit ?? null,
        content_level: values.content_level || null,
      }

      if (isEditing) {
        await updatePlan(planId, input)
        toast.success('Plan guardado')
        router.push(`/dashboard/plans/${planId}`)
      } else {
        const plan = await createPlan(input)
        toast.success('Plan creado')
        router.push(`/dashboard/plans/${plan.id}`)
      }
    } catch {
      toast.error('No se pudo guardar el plan. Revisa los datos e inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  const { errors } = form.formState

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex max-w-xl flex-col gap-6">
      <Panel title="Datos del plan">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="name">Nombre</Label>
            <Input id="name" {...form.register('name')} aria-invalid={!!errors.name} placeholder="Ej.: Mensual adulto" />
            {errors.name && <p className="text-xs text-danger">{errors.name.message}</p>}
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="description">Descripción (opcional)</Label>
            <textarea
              id="description"
              {...form.register('description')}
              rows={2}
              className="field field-area w-full resize-none"
              placeholder="Qué incluye"
            />
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="price">Precio</Label>
            <Money id="price" invalid={!!errors.price} {...form.register('price')} />
            {errors.price && <p className="text-xs text-danger">{errors.price.message}</p>}
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="billing_cycle">Se cobra</Label>
            <select id="billing_cycle" {...form.register('billing_cycle')} className="field w-full">
              <option value="monthly">Cada mes</option>
              <option value="quarterly">Cada trimestre</option>
              <option value="semiannual">Cada semestre</option>
              <option value="annual">Cada año</option>
              <option value="single">Una sola vez</option>
            </select>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="enrollment_fee">Matrícula</Label>
            <Money id="enrollment_fee" {...form.register('enrollment_fee')} />
            <p className="text-xs text-muted-foreground">Se paga una vez, al inscribirse. Deja 0 si no cobras.</p>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="grace_period_days">Días de gracia</Label>
            <Input id="grace_period_days" type="number" inputMode="numeric" {...form.register('grace_period_days')} min="0" />
            <p className="text-xs text-muted-foreground">Con estos días de atraso, el portal se limita a Pagos y Mi plan.</p>
          </div>
        </div>
      </Panel>

      <Panel title="Qué incluye">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-1.5">
            <Label htmlFor="session_limit">Clases por ciclo (opcional)</Label>
            <Input id="session_limit" type="number" inputMode="numeric" {...form.register('session_limit')} min="1" placeholder="Sin límite" />
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="content_level">Nivel de contenido</Label>
            <select id="content_level" {...form.register('content_level')} className="field w-full">
              <option value="">Sin restricción</option>
              <option value="basic">Básico</option>
              <option value="intermediate">Intermedio</option>
              <option value="pro">Pro</option>
            </select>
          </div>
          <Check title="Todas las sedes" help="Permite entrenar en cualquiera de tus sedes." {...form.register('multi_sede')} />
        </div>
      </Panel>

      <Panel title="Venta">
        <div className="grid gap-4">
          <Check title="Activo" help="Desmárcalo para dejar de venderlo. Quienes ya lo tienen siguen igual." {...form.register('is_active')} />
          <Check title="Visible en el portal" help={`Tus ${people} lo ven y pueden elegirlo al inscribirse.`} {...form.register('is_visible')} />
        </div>
      </Panel>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={loading}>Cancelar</Button>
        <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Crear plan'}</Button>
      </div>
    </form>
  )
}

function Money({ invalid, ...props }: React.ComponentProps<'input'> & { invalid?: boolean }) {
  return (
    <div className="relative">
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">$</span>
      <Input type="number" inputMode="numeric" min="0" step="1" aria-invalid={invalid} className="pl-7" {...props} />
    </div>
  )
}

function Check({ title, help, ...props }: React.ComponentProps<'input'> & { title: string; help: string }) {
  return (
    <label className="flex cursor-pointer gap-3 sm:col-span-2">
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" {...props} />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-muted-foreground">{help}</span>
      </span>
    </label>
  )
}
