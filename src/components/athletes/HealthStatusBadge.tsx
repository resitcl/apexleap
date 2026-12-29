'use client'

import { Badge } from "@/components/ui/badge"

interface Props {
  status: 'healthy' | 'injured' | 'observation'
  size?: 'sm' | 'md'
}

const config = {
  healthy: { label: '🟢 Apto', className: 'bg-success-soft text-success border-success/30' },
  observation: { label: '🟡 Observación', className: 'bg-warning-soft text-warning border-warning/30' },
  injured: { label: '🔴 Lesionado', className: 'bg-danger-soft text-danger border-danger/30' },
}

export function HealthStatusBadge({ status }: Props) {
  const { label, className } = config[status] ?? config.healthy
  return (
    <Badge variant="outline" className={className}>
      {label}
    </Badge>
  )
}
