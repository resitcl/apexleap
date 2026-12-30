'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Panel } from '@/components/ui/page-kit'
import { updateLandingSettings, type LandingInput } from '@/lib/actions/landing'
import { TextAreaField, TextField } from './fields'
import { SettingSwitch } from './SettingSwitch'
import { SettingsBlock, useBlock } from './SettingsBlock'
import { errorText } from '@/lib/error-text'
import type { SportVocab } from '@/lib/sport-vocab'

/** Lo mismo que se guarda, pero con textos siempre definidos para poder editarlos. */
type Landing = { [K in keyof LandingInput]-?: NonNullable<LandingInput[K]> }

const DEFAULTS: Landing = {
  landing_enabled: false,
  landing_headline: '',
  landing_description: '',
  landing_cta_label: '',
  landing_show_about: true,
  landing_show_team: true,
  landing_show_athletes: false,
  landing_show_stats: false,
  landing_show_results: false,
  landing_show_schedule: false,
  landing_show_media: false,
  landing_trial_enabled: false,
  landing_trial_description: '',
  landing_trial_contact: '',
  analytics_ga4_id: '',
}
const KEYS = Object.keys(DEFAULTS) as (keyof Landing)[]

const toLanding = (saved: Partial<LandingInput>) =>
  Object.fromEntries(KEYS.map((key) => [key, saved[key] ?? DEFAULTS[key]])) as Landing

/** Un texto vacío va como `null`: la página pública solo usa su texto de siempre cuando no hay ninguno. */
const toInput = (landing: Landing) =>
  Object.fromEntries(KEYS.map((key) => {
    const value = landing[key]
    return [key, typeof value === 'string' ? value.trim() || null : value]
  })) as LandingInput

type BlockProps = {
  saved: Landing
  save: (patch: Partial<Landing>) => Promise<void>
  busy: boolean
}

export function LandingSettingsForm({ path, clubName, initial, vocab }: {
  /** Dirección de la página pública. */
  path: string
  clubName: string
  initial: Partial<LandingInput>
  vocab: SportVocab
}) {
  const [saved, setSaved] = useState(() => toLanding(initial))
  const [busy, setBusy] = useState(false)

  // Todo se guarda en un mismo registro: mientras un bloque se guarda, los demás esperan.
  async function save(patch: Partial<Landing>) {
    const next = { ...saved, ...patch }
    setSaved(next)
    setBusy(true)
    try {
      const result = await updateLandingSettings(toInput(next))
      if (!result.ok) throw new Error(result.error)
    } catch (err) {
      setSaved(saved)
      throw err
    } finally {
      setBusy(false)
    }
  }

  async function publish(landing_enabled: boolean) {
    try {
      await save({ landing_enabled })
      toast.success(landing_enabled ? 'Página publicada' : 'La página ya no se puede ver')
    } catch (err) {
      toast.error(errorText(err, 'No se pudo cambiar. Inténtalo de nuevo.'))
    }
  }

  const block = { saved, save, busy }
  return (
    <>
      <Panel title="Publicación">
        <SettingSwitch
          label="Página publicada"
          description={saved.landing_enabled ? `Está en ${path}. Por ahora pide iniciar sesión para verla.` : 'Por ahora nadie puede verla.'}
          checked={saved.landing_enabled}
          onCheckedChange={publish}
          disabled={busy}
        />
      </Panel>
      <ContentBlock {...block} clubName={clubName} />
      <SectionsBlock {...block} vocab={vocab} />
      <TrialBlock {...block} />
      <AnalyticsBlock {...block} />
    </>
  )
}

function ContentBlock({ saved, save, busy, clubName }: BlockProps & { clubName: string }) {
  const { landing_headline, landing_description, landing_cta_label } = saved
  const block = useBlock({ landing_headline, landing_description, landing_cta_label })
  const { values, set } = block

  return (
    <SettingsBlock title="Contenido" block={block} busy={busy} save={() => save(values)} done="Contenido guardado">
      <TextField label="Título" maxLength={120} value={values.landing_headline} onChange={(v) => set({ landing_headline: v })} placeholder={`Bienvenido a ${clubName}`} />
      <TextAreaField
        label="Descripción"
        maxLength={1000}
        value={values.landing_description}
        onChange={(v) => set({ landing_description: v })}
        hint="Si la dejas vacía, se muestra la descripción que está en General."
      />
      <TextField
        label="Texto del botón"
        maxLength={40}
        value={values.landing_cta_label}
        onChange={(v) => set({ landing_cta_label: v })}
        placeholder="Iniciar sesión"
        hint="Es el botón para entrar a la app."
      />
    </SettingsBlock>
  )
}

function SectionsBlock({ saved, save, busy, vocab }: BlockProps & { vocab: SportVocab }) {
  const { landing_show_about, landing_show_team, landing_show_athletes, landing_show_stats, landing_show_results, landing_show_schedule, landing_show_media } = saved
  const { athletes, coachPlural, isTeamSport } = vocab
  const block = useBlock({ landing_show_about, landing_show_team, landing_show_athletes, landing_show_stats, landing_show_results, landing_show_schedule, landing_show_media })

  const sections: { key: keyof typeof block.values; label: string; description: string; hidden?: boolean }[] = [
    { key: 'landing_show_about', label: 'Quiénes somos', description: 'Deporte, descripción y categorías.' },
    { key: 'landing_show_team', label: coachPlural, description: 'Nombre, foto, especialidad y presentación.' },
    { key: 'landing_show_athletes', label: athletes, description: 'Cualquiera verá el nombre y la foto de hasta 20 personas.' },
    { key: 'landing_show_stats', label: 'En cifras', description: isTeamSport ? `${athletes} activos, partidos jugados y victorias.` : `Cuántos ${athletes.toLowerCase()} activos hay.` },
    // Sin partidos en el club solo se ofrecen si ya estaban activas, para poder apagarlas.
    { key: 'landing_show_results', label: 'Últimos resultados', description: 'Los 5 partidos más recientes, con su marcador.', hidden: !isTeamSport && !landing_show_results },
    { key: 'landing_show_schedule', label: 'Próximos partidos', description: 'Los 5 que vienen.', hidden: !isTeamSport && !landing_show_schedule },
    { key: 'landing_show_media', label: 'Galería', description: 'Los 6 últimos videos o fotos que publiques desde Contenido.' },
  ]

  return (
    <SettingsBlock title="Qué se muestra" block={block} busy={busy} save={() => save(block.values)} done="Secciones guardadas">
      {sections.map(({ key, label, description, hidden }) => !hidden && (
        <SettingSwitch key={key} label={label} description={description} checked={block.values[key]} onCheckedChange={(on) => block.set({ [key]: on })} />
      ))}
    </SettingsBlock>
  )
}

function TrialBlock({ saved, save, busy }: BlockProps) {
  const { landing_trial_enabled, landing_trial_description, landing_trial_contact } = saved
  const block = useBlock({ landing_trial_enabled, landing_trial_description, landing_trial_contact })
  const { values, set } = block

  return (
    <SettingsBlock title="Clase de prueba" block={block} busy={busy} save={() => save(values)} done="Clase de prueba guardada">
      <SettingSwitch
        label="Ofrecer una clase de prueba"
        description="Agrega un formulario para pedirla."
        checked={values.landing_trial_enabled}
        onCheckedChange={(on) => set({ landing_trial_enabled: on })}
      />
      {values.landing_trial_enabled && (
        <>
          <TextAreaField
            label="Descripción"
            maxLength={500}
            value={values.landing_trial_description}
            onChange={(v) => set({ landing_trial_description: v })}
            placeholder="¡Ven a conocernos sin compromiso! Reserva tu primera clase gratuita."
          />
          <TextField
            label="Contacto directo (opcional)"
            maxLength={200}
            value={values.landing_trial_contact}
            onChange={(v) => set({ landing_trial_contact: v })}
            placeholder="+56 9 1234 5678"
            hint="Se muestra junto al formulario, para quien prefiera escribir o llamar."
          />
        </>
      )}
    </SettingsBlock>
  )
}

function AnalyticsBlock({ saved, save, busy }: BlockProps) {
  const block = useBlock({ analytics_ga4_id: saved.analytics_ga4_id })
  return (
    <SettingsBlock title="Google Analytics" block={block} busy={busy} save={() => save(block.values)} done="Google Analytics guardado">
      <TextField
        label="ID de medición (opcional)"
        maxLength={30}
        spellCheck={false}
        value={block.values.analytics_ga4_id}
        onChange={(v) => block.set({ analytics_ga4_id: v })}
        placeholder="G-XXXXXXXXXX"
        hint="Para medir las visitas a la página. Está en Google Analytics, en los flujos de datos de tu sitio."
      />
    </SettingsBlock>
  )
}
