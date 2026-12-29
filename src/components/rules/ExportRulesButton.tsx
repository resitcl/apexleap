'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Download } from 'lucide-react'
import { labelOf, RULE_ACTIONS, RULE_SEVERITIES, RULE_TYPES, ruleCondition } from './rule-text'

interface Rule {
  id: string
  name: string
  type: string
  severity: string
  action: string
  is_active: boolean
  trigger_condition: unknown
}

interface Props {
  rules: Rule[]
  affected?: Record<string, number>
  lastTrigger?: Record<string, string | null>
}

export function ExportRulesButton({ rules, affected = {}, lastTrigger = {} }: Props) {
  const [loading, setLoading] = useState(false)

  function handleExport() {
    if (rules.length === 0) { toast.error('No hay reglas para exportar'); return }
    setLoading(true)
    try {
      const headers = ['Nombre', 'Se basa en', 'Importancia', 'Acción', 'Activa', 'Casos hoy', 'Último caso', 'Condición']
      const rows = rules.map((r) => {
        const last = lastTrigger[r.type]
        return [
          r.name,
          labelOf(RULE_TYPES, r.type),
          labelOf(RULE_SEVERITIES, r.severity),
          labelOf(RULE_ACTIONS, r.action),
          r.is_active ? 'Sí' : 'No',
          String(affected[r.type] ?? 0),
          last ? new Date(last).toLocaleDateString('es-CL') : '',
          ruleCondition(r.trigger_condition),
        ]
      })

      const csv = [headers, ...rows]
        .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
        .join('\n')

      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `reglas-${new Date().toISOString().split('T')[0]}.csv`
      a.click()
      URL.revokeObjectURL(url)
      toast.success(rules.length === 1 ? '1 regla exportada' : `${rules.length} reglas exportadas`)
    } catch {
      toast.error('No se pudo exportar. Inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button type="button" variant="outline" onClick={handleExport} disabled={loading}>
      <Download />
      Exportar
    </Button>
  )
}
