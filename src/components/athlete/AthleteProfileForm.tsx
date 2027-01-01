'use client'

import { useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { PersonalFields, type PersonalData } from "@/components/athlete/PersonalFields"
import { SportFieldInput } from "@/components/athlete/SportFieldInput"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/page-kit"
import { saveAthleteProfileSelf } from "@/lib/actions/athlete-enrollment"
import { isBjj, isRankField, rankName, readRank } from "@/lib/belt-progression"
import { errorText } from "@/lib/error-text"
import type { SportConfig } from "@/lib/sport-fields"
import { cn } from "@/lib/utils"

interface Props {
  athlete: {
    id: string
    name: string
    phone: string | null
    birth_date: string | null
    emergency_contact: string | null
    emergency_phone: string | null
    technical_meta: Record<string, unknown> | null
  }
  sportConfig: SportConfig | null
  sportType: string | null
}

type FormState = {
  person: PersonalData
  techMeta: Record<string, unknown>
}

function toForm(athlete: Props["athlete"]): FormState {
  return {
    person: {
      name: athlete.name ?? "",
      phone: athlete.phone ?? "",
      birthDate: athlete.birth_date ?? "",
      emergencyContact: athlete.emergency_contact ?? "",
      emergencyPhone: athlete.emergency_phone ?? "",
    },
    techMeta: athlete.technical_meta ?? {},
  }
}

/** Quien llega por un enlace a esta parte baja directo a ella: el formulario se dibuja después que la página. */
function scrollIfLinked(node: HTMLElement | null) {
  if (node && window.location.hash === `#${node.id}`) node.scrollIntoView()
}

export function AthleteProfileForm({ athlete, sportConfig, sportType }: Props) {
  /** En jiu-jitsu, una vez registrado, el cinturón lo cambia el profesor. */
  const rank = isBjj(sportType) ? readRank(athlete.technical_meta) : null
  const sportFields = (sportConfig?.fields ?? []).filter((field) => !(rank && isRankField(field)))
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const [saved, setSaved] = useState(() => toForm(athlete))
  const [form, setForm] = useState(saved)
  const { person, techMeta } = form
  const hasChanges = form !== saved

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    startTransition(async () => {
      try {
        await saveAthleteProfileSelf({
          name: person.name,
          phone: person.phone || undefined,
          birth_date: person.birthDate || undefined,
          emergency_contact: person.emergencyContact || undefined,
          emergency_phone: person.emergencyPhone || undefined,
          technical_meta: techMeta,
        })
        setSaved(form)
        toast.success("Perfil actualizado")
        router.refresh()
      } catch (err) {
        toast.error(errorText(err, "No pudimos guardar tu perfil. Vuelve a intentarlo."))
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-3xl flex-col gap-6">
      <PersonalFields
        data={person}
        onChange={(patch) => setForm((prev) => ({ ...prev, person: { ...prev.person, ...patch } }))}
        required={["name"]}
      />

      {sportFields.length > 0 && (
        <div id="ficha-deportiva" ref={scrollIfLinked} className="scroll-mt-4">
          <Panel title="Ficha deportiva">
            {rank && (
              <p className="mb-4 text-muted-foreground">
                <span className="font-medium text-foreground">Cinturón {rankName(rank).toLowerCase()}.</span> Lo actualiza tu profesor cuando te gradúas.
              </p>
            )}
            <div className="grid items-start gap-4 sm:grid-cols-2">
              {sportFields.map((field) => (
                <div key={field.key} className={field.type === "multiselect" ? "sm:col-span-2" : undefined}>
                  <SportFieldInput
                    field={field}
                    value={techMeta[field.key] ?? null}
                    onChange={(value) => setForm((prev) => ({ ...prev, techMeta: { ...prev.techMeta, [field.key]: value } }))}
                  />
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* Con cambios sin guardar, los botones quedan a la vista aunque el formulario siga hacia abajo. */}
      <div className={cn("flex gap-3", hasChanges && "sticky bottom-[calc(-2rem-var(--nav-space,0px))] mb-[calc(-2rem-var(--nav-space,0px))] -mx-4 bg-background px-4 pt-3 pb-[calc(0.75rem+var(--nav-space,0px))] md:mx-0 md:px-0")}>
        <Button type="submit" disabled={isPending || !hasChanges || !person.name.trim()} className="max-md:flex-1">
          {isPending ? "Guardando…" : "Guardar cambios"}
        </Button>
        {hasChanges && (
          <Button type="button" variant="outline" onClick={() => setForm(saved)} disabled={isPending}>
            Descartar
          </Button>
        )}
      </div>
    </form>
  )
}
