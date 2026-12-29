export type Semaforo = 'green' | 'yellow' | 'red'

/**
 * Si una persona puede jugar y, si no, por qué. Nombra lesiones y pagos: se muestra solo a quien
 * administra el equipo.
 */
export function availability({ semaforo, health_status }: { semaforo: Semaforo; health_status?: string | null }) {
  if (semaforo === 'red') {
    return { label: `No puede jugar: ${health_status === 'injured' ? 'lesión' : 'pago vencido'}`, className: 'text-danger' }
  }
  if (semaforo === 'yellow') return { label: 'En observación', className: 'text-warning' }
  return { label: 'Apto', className: '' }
}

/** «10 citados» */
export const calledCount = (n: number) => `${n} ${n === 1 ? 'citado' : 'citados'}`

/** «10 citados: 7 aptos, 1 en observación, 2 no pueden jugar» */
export function availabilitySummary(people: { semaforo?: Semaforo }[]) {
  const count = (s: Semaforo) => people.filter((p) => p.semaforo === s).length
  const [ready, watch, out] = [count('green'), count('yellow'), count('red')]
  const parts = [
    ready && `${ready} ${ready === 1 ? 'apto' : 'aptos'}`,
    watch && `${watch} en observación`,
    out && `${out} no ${out === 1 ? 'puede' : 'pueden'} jugar`,
  ].filter(Boolean)
  return watch || out ? `${calledCount(people.length)}: ${parts.join(', ')}` : calledCount(people.length)
}
