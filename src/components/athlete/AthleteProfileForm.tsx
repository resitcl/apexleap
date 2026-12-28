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
        <Label htmlFor={field.key} className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground/60">{field.label}{field.required && <span className="text-destructive ml-1">*</span>}</Label>
        <select
          id={field.key}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value || null)}
          className="w-full h-12 rounded-xl border border-input bg-background px-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/50 text-foreground transition-colors hover:bg-muted/50"
        >
          <option value="">Seleccionar...</option>
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {field.helpText && <p className="text-[11px] text-muted-foreground mt-1">{field.helpText}</p>}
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
        <Label className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground/60">{field.label}</Label>
        <div className="flex flex-wrap gap-2 mt-1">
          {field.options?.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => toggle(o.value)}
              className={`px-4 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all border ${
                selected.includes(o.value)
                  ? "bg-primary text-primary-foreground border-primary shadow-[0_0_15px_rgba(var(--primary),0.3)]"
                  : "bg-muted/30 border-input text-muted-foreground hover:border-primary/50 hover:bg-muted/50"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        {field.helpText && <p className="text-[11px] text-muted-foreground mt-1">{field.helpText}</p>}
      </div>
    )
  }

  if (field.type === "number") {
    return (
      <div className="space-y-1.5 flex flex-col justify-end">
        <Label htmlFor={field.key} className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground/60">{field.label}</Label>
        <Input
          id={field.key}
          type="number"
          placeholder={field.placeholder}
          min={field.min}
          max={field.max}
          value={value != null ? String(value) : ""}
          onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
          className={`h-12 rounded-xl border-input font-black focus-visible:ring-primary/50 transition-colors ${
            isStripes ? 'bg-primary text-primary-foreground placeholder:text-primary-foreground/50 text-center text-xl shadow-[0_4px_20px_rgba(var(--primary),0.2)]' : 'bg-background text-base hover:bg-muted/50'
          }`}
        />
      </div>
    )
  }

  return (
    <div className="space-y-1.5 flex flex-col justify-end">
      <Label htmlFor={field.key} className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground/60">{field.label}</Label>
      <Input
        id={field.key}
        type="text"
        placeholder={field.placeholder}
        value={String(value ?? "")}
        onChange={(e) => onChange(e.target.value || null)}
        className="h-12 rounded-xl bg-background border-input font-semibold focus-visible:ring-primary/50 hover:bg-muted/50 transition-colors"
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
          <div className="shrink-0 w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <PenLine className="w-6 h-6 text-primary" aria-hidden />
          </div>
          <div className="min-w-0">
            <h1 className="text-4xl md:text-5xl font-black tracking-tighter leading-[1.05] text-foreground">
              Mi perfil
            </h1>
            <p className="text-sm md:text-base text-muted-foreground/80 mt-3 max-w-2xl font-medium">
              Actualiza tus credenciales atléticas y métricas personales de contacto.
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-4 w-full lg:w-auto mt-4 lg:mt-0">
          <button 
            type="button" 
            onClick={handleDiscard}
            disabled={isPending}
            className="flex-1 lg:flex-none px-6 py-3.5 text-xs font-black uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
          >
            Descartar
          </button>
          
          <Button 
            onClick={handleSubmit}
            disabled={isPending || !name.trim()} 
            className="flex-1 lg:flex-none h-auto px-8 py-3.5 rounded-xl bg-primary text-primary-foreground font-black uppercase tracking-widest text-xs hover:bg-primary/90 hover:scale-[1.02] shadow-[0_0_20px_rgba(var(--primary),0.3)] transition-all disabled:opacity-50 disabled:hover:scale-100 disabled:shadow-none"
          >
            {isPending ? "Configurando..." : "Guardar Cambios"}
          </Button>
        </div>
      </div>

      {success && (
        <div className="mb-8 text-sm font-bold text-primary bg-primary/10 border border-primary/20 rounded-xl px-5 py-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5" /> Perfil actualizado correctamente.
        </div>
      )}
      {error && (
        <div className="mb-8 text-sm font-bold text-destructive bg-destructive/10 border border-destructive/20 rounded-xl px-5 py-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5" /> {error}
        </div>
      )}

      {/* GRID LAYOUT */}
      <div className="grid lg:grid-cols-3 gap-6">
        
        {/* LEFT CARD: AVATAR / ATHLETE ID */}
        <div className="lg:col-span-1">
          <Card className="rounded-2xl border-border bg-card shadow-sm overflow-hidden h-full flex flex-col items-center justify-center p-8 relative">
            
            <div className="relative group mb-6">
              <div className="w-40 h-40 rounded-3xl bg-muted/40 border-2 border-border overflow-hidden flex flex-col items-center justify-center transition-all group-hover:border-primary/50 relative">
                {/* Fallback avatar visual */}
                <User className="w-16 h-16 text-muted-foreground/30 group-hover:scale-110 transition-transform duration-500" />
                <div className="absolute inset-x-0 bottom-0 top-1/2 bg-gradient-to-t from-background/90 to-transparent dark:from-black/80" />
              </div>
              <button className="absolute -bottom-3 -right-3 w-12 h-12 bg-primary rounded-xl flex items-center justify-center text-primary-foreground shadow-[0_4px_15px_rgba(var(--primary),0.4)] hover:scale-105 active:scale-95 transition-all">
                <Camera className="w-5 h-5" />
              </button>
            </div>
            
            <div className="text-center mt-2">
              <p className="text-[11px] uppercase font-black tracking-[0.2em] text-muted-foreground/50 mb-1">Athlete ID</p>
              <p className="text-sm font-black text-foreground tracking-widest">{athleteIdString}</p>
            </div>
          </Card>
        </div>

        {/* RIGHT CARD: PERSONAL INFORMATION */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="rounded-2xl border-border bg-card shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-8">
              <Contact className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-black uppercase tracking-widest text-foreground">Información Personal</h2>
            </div>
            
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-6">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="name" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground/60">Nombre completo <span className="text-destructive">*</span></Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required className="h-12 rounded-xl bg-background border-input font-semibold text-foreground focus-visible:ring-primary/50 transition-colors" />
              </div>
              
              <div className="space-y-1.5">
                <Label htmlFor="phone" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground/60">Télefono Personal</Label>
                <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+56 9 1234 5678" className="h-12 rounded-xl bg-background border-input font-semibold text-foreground focus-visible:ring-primary/50 transition-colors" />
              </div>
              
              <div className="space-y-1.5">
                <Label htmlFor="birth_date" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground/60">Día de Nacimiento</Label>
                <Input id="birth_date" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="h-12 rounded-xl bg-background border-input font-semibold text-muted-foreground focus-visible:ring-primary/50 transition-colors" />
              </div>
            </div>
            
            <div className="mt-10 mb-8 border-t border-border" />
            
            <div className="flex items-center gap-3 mb-8">
              <Shield className="w-5 h-5 text-amber-500" />
              <h2 className="text-lg font-black uppercase tracking-widest text-foreground">Contacto de Emergencia</h2>
            </div>
            
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-6">
              <div className="space-y-1.5">
                <Label htmlFor="ec_name" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground/60">Nombre del contacto</Label>
                <Input id="ec_name" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="Ej: María Pérez" className="h-12 rounded-xl bg-background border-input font-semibold text-foreground focus-visible:ring-primary/50 transition-colors" />
              </div>
              
              <div className="space-y-1.5">
                <Label htmlFor="ec_phone" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground/60">Télefono de emergencia</Label>
                <Input id="ec_phone" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} placeholder="+56 9 8765 4321" className="h-12 rounded-xl bg-background border-input font-semibold text-foreground focus-visible:ring-primary/50 transition-colors" />
              </div>
            </div>
          </Card>
        </div>

        {/* BOTTOM CARD: MARTIAL ARTS DETAILS */}
        {sportConfig && sportConfig.fields.length > 0 && (
          <div className="lg:col-span-3">
            <Card className="rounded-2xl border-border bg-card shadow-sm p-6 sm:p-10">
              <div className="flex items-center gap-3 mb-10">
                <span className="text-xl leading-none">🥋</span>
                <h2 className="text-lg font-black uppercase tracking-widest text-foreground">{sportConfig.sectionTitle}</h2>
                <Badge className="ml-2 text-[11px] uppercase tracking-widest bg-muted text-muted-foreground pointer-events-none border-border">Sports Data</Badge>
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
            <Card className="rounded-2xl border-border bg-card shadow-sm p-6 sm:p-10">
              <div className="flex items-center gap-3 mb-8">
                <span className="text-xl leading-none">🏅</span>
                <h2 className="text-lg font-black uppercase tracking-widest text-foreground">Torneos y logros</h2>
                <Badge className="ml-2 text-[11px] uppercase tracking-widest bg-muted text-muted-foreground border-border pointer-events-none">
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
                  Guarda los torneos en tu perfil. Este botón guarda <span className="text-foreground/90 font-semibold">toda la ficha</span>{' '}
                  (datos personales, disciplina y torneos).
                </p>
                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isPending || !name.trim()}
                  className="shrink-0 h-auto px-8 py-3.5 rounded-xl bg-primary text-primary-foreground font-black uppercase tracking-widest text-xs"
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
