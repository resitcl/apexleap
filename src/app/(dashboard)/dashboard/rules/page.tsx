export const dynamic = "force-dynamic"

import Link from "next/link"
import { getRules, getRuleAffectedCounts, getRuleLastTriggerDates } from "@/lib/actions/rules"
import { getClubVocab, requireClubCapabilityPage } from "@/lib/actions/club-context"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { PageHeader } from "@/components/shell/PageHeader"
import { Button } from "@/components/ui/button"
import { Callout, EmptyState, Page, Panel, rowClass } from "@/components/ui/page-kit"
import { ExportRulesButton } from "@/components/rules/ExportRulesButton"
import { NewRuleButton } from "@/components/rules/RuleForm"
import { RuleActions } from "@/components/rules/RuleActions"
import { RULE_TYPES, ruleSummary } from "@/components/rules/rule-text"

export const metadata = { title: "Reglas" }

const SEVERITY_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 }

/** Lo que hay hoy detrás de cada tipo de regla. Son pagos, personas o documentos: se dice cuál. */
const CASES: Record<string, (n: number) => string> = {
  financial: (n) => `${n} ${n === 1 ? 'pago vencido' : 'pagos vencidos'} hoy`,
  attendance: (n) => `${n} con baja asistencia`,
  discipline: (n) => `${n} con lesión o en observación`,
  documentation: (n) => `${n} ${n === 1 ? 'documento vencido' : 'documentos vencidos'} o por vencer`,
}

interface PageProps {
  searchParams: Promise<{ type?: string }>
}

export default async function RulesPage({ searchParams }: PageProps) {
  await requireClubCapabilityPage('rules')
  const { type } = await searchParams

  let rules: Awaited<ReturnType<typeof getRules>> = []
  let affected: Awaited<ReturnType<typeof getRuleAffectedCounts>> = { financial: 0, discipline: 0, documentation: 0, attendance: 0 }
  let lastTrigger: Awaited<ReturnType<typeof getRuleLastTriggerDates>> = { financial: null, attendance: null, documentation: null, discipline: null }
  let failed = false

  const [vocab, timeZone] = await Promise.all([getClubVocab(), getClubTimeZone()])
  try {
    ;[rules, affected, lastTrigger] = await Promise.all([
      getRules({ type: type || undefined }),
      getRuleAffectedCounts(),
      getRuleLastTriggerDates(),
    ])
  } catch {
    failed = true
  }

  const today = todayYmd(timeZone)
  const groups = RULE_TYPES.map(({ id, label }) => ({
    id,
    label,
    cases: affected[id],
    rules: rules
      .filter((r) => r.type === id)
      .sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 3) - (SEVERITY_ORDER[b.severity] ?? 3)),
  })).filter((group) => group.rules.length > 0)
  const showAll = type && <Button asChild variant="outline"><Link href="/dashboard/rules">Ver todas las reglas</Link></Button>

  return (
    <Page>
      <PageHeader
        description="Las reglas son una guía para tu equipo: la app no las aplica sola."
        more={rules.length > 0 && <ExportRulesButton rules={rules} affected={affected} lastTrigger={lastTrigger} />}
        actions={(rules.length > 0 || type) && <NewRuleButton />}
      />

      {failed ? (
        <Callout tone="danger">No se pudieron cargar las reglas. Actualiza la página para intentarlo de nuevo.</Callout>
      ) : groups.length === 0 ? (
        <EmptyState
          title={type ? 'No hay reglas de este tipo' : 'Aún no hay reglas'}
          description={type ? undefined : 'Crea la primera para saber qué hacer cuando alguien se atrasa en un pago, falta mucho o tiene un documento vencido.'}
          action={showAll || <NewRuleButton />}
        />
      ) : (
        <>
          {groups.map((group) => (
            <Panel
              key={group.id}
              flush
              title={group.label}
              aside={group.cases > 0 && <span className="text-muted-foreground tabular-nums">{CASES[group.id](group.cases)}</span>}
            >
              <ul>
                {group.rules.map((rule) => (
                  <li key={rule.id} className={`${rowClass} border-t`}>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-medium break-words">{rule.name}</h3>
                      <p className="text-muted-foreground">{ruleSummary(rule)}</p>
                    </div>
                    <RuleActions rule={rule} athleteLabel={vocab.athlete} today={today} />
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
          {showAll && <div>{showAll}</div>}
        </>
      )}
    </Page>
  )
}
