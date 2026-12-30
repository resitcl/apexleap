'use client'

import { TextAreaField } from '@/components/settings/fields'
import { SettingsBlock, useBlock } from '@/components/settings/SettingsBlock'
import { updateClubNotes } from '@/lib/actions/super-admin'

export function ClubNotesForm({ clubId, notes }: { clubId: string; notes: string }) {
  const block = useBlock({ notes })
  return (
    <SettingsBlock title="Notas internas" block={block} save={() => updateClubNotes(clubId, block.values.notes)} done="Notas guardadas">
      <TextAreaField
        label={<span className="sr-only">Notas sobre el club</span>}
        rows={4}
        value={block.values.notes}
        onChange={(value) => block.set({ notes: value })}
        hint="Solo se ven aquí: el club no las lee."
      />
    </SettingsBlock>
  )
}
