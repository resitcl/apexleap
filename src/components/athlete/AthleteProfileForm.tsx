'use client'

import { useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { PersonalFields, type PersonalData } from "@/components/athlete/PersonalFields"
import { SportFieldInput } from "@/components/athlete/SportFieldInput"
import { MartialArtsTournamentHistory } from "@/components/athletes/MartialArtsTournamentHistory"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/page-kit"
import { saveAthleteProfileSelf } from "@/lib/actions/athlete-enrollment"
import { errorText } from "@/lib/error-text"
import type { SportConfig, TournamentHistoryEntry } from "@/lib/sport-fields"
import {
  cleanTournamentHistoryEntries,
  isMartialArtsAcademySport,
  parseTournamentHistory,
} from "@/lib/sport-fields"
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
  tournaments: TournamentHistoryEntry[]
}

function toForm(athlete: Props["athlete"], withTournaments: boolean): FormState {
  const techMeta = { ...(athlete.technical_meta ?? {}) }
  // Los torneos se editan aparte y se vuelven a juntar al guardar.
  if (withTournaments) delete techMeta.tournament_history
  return {
    person: {
      name: athlete.name ?? "",
      phone: athlete.phone ?? "",
      birthDate: athlete.birth_date ?? "",
      emergencyContact: athlete.emergency_contact ?? "",
      emergencyPhone: athlete.emergency_phone ?? "",
    },
    techMeta,
    tournaments: withTournaments ? parseTournamentHistory(athlete.technical_meta ?? {}) : [],
  }
}

/** «Torneos y logros» trae hasta aquí. El salto del navegador no alcanza: el formulario aparece después. */
const TOURNAMENTS_ID = "torneos"
const scrollIfLinked = (el: HTMLElement | null) => {
  if (window.location.hash === `#${TOURNAMENTS_ID}`) el?.scrollIntoView()
}

export function AthleteProfileForm({ athlete, sportConfig, sportType }: Props) {
  const showMartialArtsTournaments = isMartialArtsAcademySport(sportType ?? undefined)
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const [saved, setSaved] = useState(() => toForm(athlete, showMartialArtsTournaments))
  const [form, setForm] = useState(saved)
  const { person, techMeta, tournaments } = form
  const hasChanges = form !== saved

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    startTransition(async () => {
      try {
        const technical_meta: Record<string, unknown> = { ...techMeta }
        if (showMartialArtsTournaments) {
          const th = cleanTournamentHistoryEntries(tournaments)
          if (th) technical_meta.tournament_history = th
          else delete technical_meta.tournament_history
          delete technical_meta.competition_record
          delete technical_meta.fights
        }

        await saveAthleteProfileSelf({
          name: person.name,
          phone: person.phone || undefined,
          birth_date: person.birthDate || undefined,
          emergency_contact: person.emergencyContact || undefined,
          emergency_phone: person.emergencyPhone || undefined,
          technical_meta,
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

      {sportConfig && sportConfig.fields.length > 0 && (
        <Panel title="Ficha deportiva">
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {sportConfig.fields.map((field) => (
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
      )}

      {showMartialArtsTournaments && sportType && (
        <div id={TOURNAMENTS_ID} ref={scrollIfLinked} className="scroll-mt-4">
          <Panel title="Torneos y logros">
            <MartialArtsTournamentHistory
              sportType={sportType}
              entries={tournaments}
              onChange={(entries) => setForm((prev) => ({ ...prev, tournaments: entries }))}
            />
          </Panel>
        </div>
      )}

      {/* Con cambios sin guardar, los botones quedan a la vista aunque el formulario siga hacia abajo. */}
      <div className={cn("flex gap-3", hasChanges && "sticky bottom-0 -mx-4 border-t bg-background px-4 py-3 md:mx-0 md:px-0")}>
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
