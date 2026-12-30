import { PersonAvatar } from '@/components/ui/person-avatar'
import { rowClass } from '@/components/ui/page-kit'
import type { SportVocab } from '@/lib/sport-vocab'
import { MemberActions } from './TeamActions'
import { roleLabel, type TeamRole } from './team-roles'

type Member = { user_id: string; role: string; name: string | null; email: string | null }

/** Las cuentas de un club, con su rol y el menú para cambiarlo. Va dentro de un `Panel flush`. */
export function MemberList({ members, me, vocab, canChangeRole, clubId }: {
  members: Member[]
  /** La cuenta de quien mira. */
  me: string | null
  vocab: SportVocab
  canChangeRole: boolean
  /** Solo en la administración general: el club que se está viendo. Sin él, es el de la sesión. */
  clubId?: string
}) {
  return (
    <ul>
      {members.map((m) => {
        const name = m.name ?? m.email ?? 'Sin nombre'
        const isMe = m.user_id === me
        return (
          <li key={m.user_id} className={`${rowClass} border-t`}>
            <PersonAvatar name={name} />
            <div className="min-w-0 flex-1">
              <p className="font-medium break-words">{name}{isMe && <span className="font-normal text-muted-foreground"> (tú)</span>}</p>
              <p className="flex flex-wrap gap-x-1.5 text-muted-foreground">
                <span>{roleLabel(m.role, vocab)}</span>
                {m.email && m.email !== name && (
                  <>
                    <span aria-hidden className="max-sm:hidden">·</span>
                    <span className="min-w-0 break-words max-sm:w-full">{m.email}</span>
                  </>
                )}
              </p>
            </div>
            <MemberActions
              member={{ userId: m.user_id, name, role: m.role as TeamRole }}
              vocab={vocab}
              canChangeRole={canChangeRole}
              canRemove={!isMe || !!clubId}
              clubId={clubId}
            />
          </li>
        )
      })}
    </ul>
  )
}
