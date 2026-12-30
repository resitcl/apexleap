/** Un plan solo se ofrece en el portal si está activo y visible. El club puede asignarlo igual. */
export function planStatus(plan: { is_active: boolean; is_visible: boolean }): { label: string; variant: 'success' | 'secondary' } {
  if (!plan.is_active) return { label: 'Inactivo', variant: 'secondary' }
  if (!plan.is_visible) return { label: 'Oculto', variant: 'secondary' }
  return { label: 'Activo', variant: 'success' }
}
