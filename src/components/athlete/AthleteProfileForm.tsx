'use client'

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Save, User, Phone, Calendar, Contact, MapPin, X, Camera, Shield, CheckCircle2, AlertTriangle, PenLine } from "lucide-react"
import type { SportConfig, SportField, TournamentHistoryEntry } from "@/lib/sport-fields"
import {
  cleanTournamentHistoryEntries,
  isMartialArtsAcademySport,
  parseTournamentHistory,
} from "@/lib/sport-fields"
import { MartialArtsTournamentHistory } from "@/components/athletes/MartialArtsTournamentHistory"
import { saveAthleteProfileSelf } from "@/lib/actions/athlete-enrollment"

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

function SportFieldInput({ field, value, onChange }: {
  field: SportField
  value: unknown
  onChange: (val: unknown) => void
}) {
  // If the field is "stripes" (Grados) and it's a number, we can give it that massive green block look.
  const isStripes = field.key === "stripes"

  if (field.type === "select") {
    return (
      <div className="space-y-1.5 flex flex-col justify-end">
        <Label htmlFor={field.key} className="text-xs font-semibold text-muted-foreground">{field.label}{field.required && <span className="text-destructive ml-1">*</span>}</Label>
        <select
          id={field.key}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value || null)}
          className="w-full h-12 rounded-lg border border-input bg-background px-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/50 text-foreground transition-colors hover:bg-accent"
        >
          <option value="">Seleccionar...</option>
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {field.helpText && <p className="text-xs text-muted-foreground mt-1">{field.helpText}</p>}
      </div>
    )
  }

  if (field.type === "multiselect") {
    const selected = Array.isArray(value) ? (value as string[]) : []
    const toggle = (v: string) => {
      if (selected.includes(v)) onChange(selected.filter((s) => s !== v))
      else onChange([...selected, v])
    }
    return (
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold text-muted-foreground">{field.label}</Label>
        <div className="flex flex-wrap gap-2 mt-1">
          {field.options?.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => toggle(o.value)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors border ${
                selected.includes(o.value)
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-muted/50 border-input text-muted-foreground hover:border-input hover:bg-accent"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        {field.helpText && <p className="text-xs text-muted-foreground mt-1">{field.helpText}</p>}
      </div>
    )
  }

  if (field.type === "number") {
    return (
      <div className="space-y-1.5 flex flex-col justify-end">
        <Label htmlFor={field.key} className="text-xs font-semibold text-muted-foreground">{field.label}</Label>
        <Input
          id={field.key}
          type="number"
          placeholder={field.placeholder}
          min={field.min}
          max={field.max}
          value={value != null ? String(value) : ""}
          onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
          className={`h-12 rounded-lg border-input font-semibold focus-visible:ring-primary/50 transition-colors ${
            isStripes ? 'bg-primary text-primary-foreground placeholder:text-primary-foreground/50 text-center text-base' : 'bg-background text-base hover:bg-accent'
          }`}
        />
      </div>
    )
  }

  return (
    <div className="space-y-1.5 flex flex-col justify-end">
      <Label htmlFor={field.key} className="text-xs font-semibold text-muted-foreground">{field.label}</Label>
      <Input
        id={field.key}
        type="text"
        placeholder={field.placeholder}
        value={String(value ?? "")}
        onChange={(e) => onChange(e.target.value || null)}
        className="h-12 rounded-lg bg-background border-input font-semibold focus-visible:ring-primary/50 hover:bg-accent transition-colors"
      />
    </div>
  )
}

export function AthleteProfileForm({ athlete, sportConfig, sportType }: Props) {
  const showMartialArtsTournaments = isMartialArtsAcademySport(sportType ?? undefined)
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [name, setName] = useState(athlete.name ?? "")
  const [phone, setPhone] = useState(athlete.phone ?? "")
  const [birthDate, setBirthDate] = useState(athlete.birth_date ?? "")
  const [emergencyContact, setEmergencyContact] = useState(athlete.emergency_contact ?? "")
  const [emergencyPhone, setEmergencyPhone] = useState(athlete.emergency_phone ?? "")
  const [techMeta, setTechMeta] = useState<Record<string, unknown>>(() => {
    const m = { ...(athlete.technical_meta ?? {}) }
    if (showMartialArtsTournaments) delete m.tournament_history
    return m
  })
  const [tournamentEntries, setTournamentEntries] = useState<TournamentHistoryEntry[]>(() =>
    showMartialArtsTournaments ? parseTournamentHistory(athlete.technical_meta ?? {}) : []
  )

  const updateField = (key: string, val: unknown) => {
    setTechMeta((prev) => ({ ...prev, [key]: val }))
  }

  // Determine an athlete ID stub for visual purposes
  const athleteIdString = `KP-${athlete.id.slice(0, 4).toUpperCase()}-WS`

  const handleSubmit = async () => {
    setError(null)
    setSuccess(false)
    startTransition(async () => {
      try {
        const technical_meta: Record<string, unknown> = { ...techMeta }
        if (showMartialArtsTournaments) {
          const th = cleanTournamentHistoryEntries(tournamentEntries)
          if (th) technical_meta.tournament_history = th
          else delete technical_meta.tournament_history
          delete technical_meta.competition_record
          delete technical_meta.fights
        }

        await saveAthleteProfileSelf({
          name,
          phone: phone || undefined,
          birth_date: birthDate || undefined,
          emergency_contact: emergencyContact || undefined,
          emergency_phone: emergencyPhone || undefined,
          technical_meta,
        })
        setSuccess(true)
        window.scrollTo({ top: 0, behavior: 'smooth' })
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error al guardar")
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    })
  }

  const handleDiscard = () => {
    // Reset to initial
    setName(athlete.name ?? "")
    setPhone(athlete.phone ?? "")
    setBirthDate(athlete.birth_date ?? "")
    setEmergencyContact(athlete.emergency_contact ?? "")
    setEmergencyPhone(athlete.emergency_phone ?? "")
    setTechMeta(() => {
      const m = { ...(athlete.technical_meta ?? {}) }
      if (showMartialArtsTournaments) delete m.tournament_history
      return m
    })
    setTournamentEntries(showMartialArtsTournaments ? parseTournamentHistory(athlete.technical_meta ?? {}) : [])
    setError(null)
    setSuccess(false)
  }

  return (
    <div className="w-full">
      {/* HEADER & TOP ACTIONS */}
      <div className="flex flex-col lg:flex-row items-start lg:items-end justify-between gap-6 mb-10">
        <div className="flex gap-4 min-w-0">
          <div className="shrink-0 w-12 h-12 rounded-xl bg-primary-soft border border-primary/30 flex items-center justify-center">
            <PenLine className="w-6 h-6 text-primary" aria-hidden />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold leading-tight text-foreground">
              Mi perfil
            </h1>
            <p className="text-sm md:text-base text-muted-foreground mt-3 max-w-2xl font-medium">
              Actualiza tus credenciales atléticas y métricas personales de contacto.
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-4 w-full lg:w-auto mt-4 lg:mt-0">
          <button 
            type="button" 
            onClick={handleDiscard}
            disabled={isPending}
            className="flex-1 lg:flex-none px-6 py-3.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
          >
            Descartar
          </button>
          
          <Button 
            onClick={handleSubmit}
            disabled={isPending || !name.trim()} 
            className="flex-1 lg:flex-none h-auto bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {isPending ? "Configurando..." : "Guardar Cambios"}
          </Button>
        </div>
      </div>

      {success && (
        <div className="mb-8 text-sm font-semibold text-primary bg-primary-soft border border-primary/30 rounded-lg px-5 py-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5" /> Perfil actualizado correctamente.
        </div>
      )}
      {error && (
        <div className="mb-8 text-sm font-semibold text-destructive bg-danger-soft border border-danger/30 rounded-lg px-5 py-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5" /> {error}
        </div>
      )}

      {/* GRID LAYOUT */}
      <div className="grid lg:grid-cols-3 gap-6">
        
        {/* LEFT CARD: AVATAR / ATHLETE ID */}
        <div className="lg:col-span-1">
          <Card className="border-border bg-card overflow-hidden h-full flex flex-col items-center justify-center p-8 relative">
            
            <div className="relative group mb-6">
              <div className="w-40 h-40 rounded-xl bg-muted/50 border-2 border-border overflow-hidden flex flex-col items-center justify-center transition-colors group-hover:border-input relative">
                {/* Fallback avatar visual */}
                <User className="w-16 h-16 text-muted-foreground transition-transform duration-500" />
                <div className="absolute inset-x-0 bottom-0 top-1/2 bg-gradient-to-t from-background/90 to-transparent dark:from-black/80" />
              </div>
              <button className="absolute -bottom-3 -right-3 w-12 h-12 bg-primary rounded-lg flex items-center justify-center text-primary-foreground transition-colors">
                <Camera className="w-5 h-5" />
              </button>
            </div>
            
            <div className="text-center mt-2">
              <p className="text-xs font-semibold text-muted-foreground mb-1">Athlete ID</p>
              <p className="text-sm font-semibold text-foreground">{athleteIdString}</p>
            </div>
          </Card>
        </div>

        {/* RIGHT CARD: PERSONAL INFORMATION */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-border bg-card p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-8">
              <Contact className="w-5 h-5 text-primary" />
              <h2 className="text-base font-semibold text-foreground">Información Personal</h2>
            </div>
            
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-6">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="name" className="text-xs font-semibold text-muted-foreground">Nombre completo <span className="text-destructive">*</span></Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required className="h-12 rounded-lg bg-background border-input font-semibold text-foreground focus-visible:ring-primary/50 transition-colors" />
              </div>
              
              <div className="space-y-1.5">
                <Label htmlFor="phone" className="text-xs font-semibold text-muted-foreground">Télefono Personal</Label>
                <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+56 9 1234 5678" className="h-12 rounded-lg bg-background border-input font-semibold text-foreground focus-visible:ring-primary/50 transition-colors" />
              </div>
              
              <div className="space-y-1.5">
                <Label htmlFor="birth_date" className="text-xs font-semibold text-muted-foreground">Día de Nacimiento</Label>
                <Input id="birth_date" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="h-12 rounded-lg bg-background border-input font-semibold text-muted-foreground focus-visible:ring-primary/50 transition-colors" />
              </div>
            </div>
            
            <div className="mt-10 mb-8 border-t border-border" />
            
            <div className="flex items-center gap-3 mb-8">
              <Shield className="w-5 h-5 text-warning" />
              <h2 className="text-base font-semibold text-foreground">Contacto de Emergencia</h2>
            </div>
            
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-6">
              <div className="space-y-1.5">
                <Label htmlFor="ec_name" className="text-xs font-semibold text-muted-foreground">Nombre del contacto</Label>
                <Input id="ec_name" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="Ej: María Pérez" className="h-12 rounded-lg bg-background border-input font-semibold text-foreground focus-visible:ring-primary/50 transition-colors" />
              </div>
              
              <div className="space-y-1.5">
                <Label htmlFor="ec_phone" className="text-xs font-semibold text-muted-foreground">Télefono de emergencia</Label>
                <Input id="ec_phone" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} placeholder="+56 9 8765 4321" className="h-12 rounded-lg bg-background border-input font-semibold text-foreground focus-visible:ring-primary/50 transition-colors" />
              </div>
            </div>
          </Card>
        </div>

        {/* BOTTOM CARD: MARTIAL ARTS DETAILS */}
        {sportConfig && sportConfig.fields.length > 0 && (
          <div className="lg:col-span-3">
            <Card className="border-border bg-card p-6 sm:p-10">
              <div className="flex items-center gap-3 mb-10">
                <span className="text-base leading-tight">🥋</span>
                <h2 className="text-base font-semibold text-foreground">{sportConfig.sectionTitle}</h2>
                <Badge className="ml-2 text-xs bg-muted text-muted-foreground pointer-events-none border-border">Sports Data</Badge>
              </div>
              
              <div className="grid sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-8 items-end">
                {sportConfig.fields.map((field) => (
                  <div key={field.key} className={field.type === "multiselect" ? "sm:col-span-2 md:col-span-3 xl:col-span-4" : ""}>
                    <SportFieldInput
                      field={field}
                      value={techMeta[field.key] ?? null}
                      onChange={(val) => updateField(field.key, val)}
                    />
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {showMartialArtsTournaments && sportType && (
          <div className="lg:col-span-3">
            <Card className="border-border bg-card p-6 sm:p-10">
              <div className="flex items-center gap-3 mb-8">
                <span className="text-base leading-tight">🏅</span>
                <h2 className="text-base font-semibold text-foreground">Torneos y logros</h2>
                <Badge className="ml-2 text-xs bg-muted text-muted-foreground border-border pointer-events-none">
                  Competencia
                </Badge>
              </div>
              <MartialArtsTournamentHistory
                sportType={sportType}
                entries={tournamentEntries}
                onChange={setTournamentEntries}
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-8 mt-8 border-t border-border">
                <p className="text-xs text-muted-foreground max-w-xl">
                  Guarda los torneos en tu perfil. Este botón guarda <span className="text-foreground font-semibold">toda la ficha</span>{' '}
                  (datos personales, disciplina y torneos).
                </p>
                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isPending || !name.trim()}
                  className="shrink-0 h-auto bg-primary text-primary-foreground"
                >
                  {isPending ? 'Guardando...' : 'Guardar torneos y perfil'}
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  )
}
