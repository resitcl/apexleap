import Link from 'next/link'
import { DocumentActions } from '@/components/documents/DocumentActions'
import { categoryLabel, isExpired, statusLabel } from '@/components/documents/documents'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState, Panel, rowClass } from '@/components/ui/page-kit'
import { daysBetweenYmd } from '@/lib/billing-utils'
import { formatDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { AthleteProfile } from './data'

const STATUS_BADGE: Record<string, 'success' | 'destructive'> = { approved: 'success', expired: 'destructive', rejected: 'destructive' }

/** Con cuánta anticipación se avisa que un documento va a vencer. */
export const SOON_DAYS = 30

export function DocumentsTab({ profile, today, athleteLabel }: { profile: AthleteProfile; today: string; athleteLabel: string }) {
  const { documents } = profile
  if (documents.length === 0) {
    return (
      <EmptyState
        title="No tiene documentos"
        description="Su ficha médica, sus autorizaciones y otros papeles se guardan en Documentos."
        action={<Button asChild variant="outline"><Link href="/dashboard/documents">Ir a Documentos</Link></Button>}
      />
    )
  }

  return (
    <Panel
      flush
      title="Documentos"
      aside={<Link href={`/dashboard/documents?search=${encodeURIComponent(profile.name)}`} className="font-medium text-primary hover:underline">Ver en Documentos</Link>}
    >
      <ul>
        {documents.map((doc) => {
          const state = isExpired(doc, today) ? 'expired' : doc.status
          const days = doc.expiry_date ? daysBetweenYmd(today, doc.expiry_date) : null
          return (
            <li key={doc.id} className={cn(rowClass, 'border-t')}>
              <div className="min-w-0 flex-1 basis-40">
                {doc.file_url
                  ? <a href={doc.file_url} target="_blank" rel="noopener noreferrer" className="font-medium break-words hover:underline">{doc.name}</a>
                  : <span className="font-medium break-words">{doc.name}</span>}
                <p className="text-muted-foreground">
                  {categoryLabel(doc.category)}
                  {doc.expiry_date && days !== null && (
                    <span className={days >= 0 && days <= SOON_DAYS ? 'text-warning' : undefined}>
                      {`, ${days < 0 ? 'venció' : 'vence'} el ${formatDay(doc.expiry_date, { day: 'numeric', month: 'short', year: 'numeric' })}`}
                    </span>
                  )}
                </p>
              </div>
              <Badge variant={STATUS_BADGE[state] ?? 'secondary'}>{statusLabel(state)}</Badge>
              <DocumentActions doc={doc} athletes={[{ id: profile.id, name: profile.name }]} athleteLabel={athleteLabel} />
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
