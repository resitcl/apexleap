'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowUp, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { useShell } from './shell-context'

type Message = { id: string; role: 'user' | 'assistant'; content: string }

const PAGE_SUGGESTIONS: Record<string, string[]> = {
  '/dashboard': ['Resumen del día', '¿Quién tiene pagos vencidos?', '¿Cómo funciona esta página?'],
  '/dashboard/athletes': ['¿Quién no ha pagado?', '¿Quiénes no tienen un plan activo?', '¿Cómo busco a alguien?'],
  '/dashboard/graduations': ['¿Quién está listo para graduarse?', '¿A quién le falta poco?', '¿Cómo funciona esta página?'],
  '/dashboard/payments': ['¿Cuánto se debe en total?', '¿Quiénes deben más?', '¿Cómo registro un pago?'],
  '/dashboard/subscriptions': ['¿Qué suscripciones están por vencer?', '¿Quién lleva más tiempo sin renovar?', '¿Cuántas bajas hubo este mes?'],
  '/dashboard/attendance': ['¿Quién no vino esta semana?', 'Porcentaje de asistencia', '¿Cómo funciona el registro con QR?'],
  '/dashboard/documents': ['¿Qué documentos están por vencer?', '¿Quién no tiene ficha médica?', '¿Cómo subo un documento?'],
  '/dashboard/finances': ['Resumen de gastos', '¿Cuánto se gastó este mes?', 'Balance del mes'],
  '/dashboard/calendar': ['Clases de hoy', '¿Cómo creo una clase recurrente?', 'Horario de la semana'],
  '/dashboard/coach': ['¿Quién está lesionado?', '¿Quién está en observación?', '¿Cómo registro una lesión?'],
  '/dashboard/rosters': ['¿Cómo armo una nómina?', '¿Quiénes están disponibles?', '¿Cómo descargo una nómina en PDF?'],
  '/dashboard/competitions': ['Últimos resultados', '¿Cómo registro un partido?', 'Historial de competencias'],
  '/dashboard/inventory': ['¿Qué falta reponer?', '¿Qué materiales hay disponibles?', '¿Cómo agrego un artículo?'],
}
const DEFAULT_SUGGESTIONS = ['¿Cómo funciona esta página?', '¿Quién tiene pagos vencidos?', 'Resumen del día']

/** El del club solo responde. El de la administración general además crea y cambia clubes. */
const ASSISTANTS = {
  club: {
    endpoint: '/api/chat',
    intro: 'Responde con tus datos y explica cómo usar cada pantalla.',
    unavailable: 'El asistente no está disponible por ahora. Si sigue así, avisa a soporte de ApexLeap.',
    suggestions: (pathname: string) => PAGE_SUGGESTIONS[pathname.split('/').slice(0, 3).join('/')] ?? DEFAULT_SUGGESTIONS,
    makesChanges: false,
  },
  admin: {
    endpoint: '/api/super-admin/chat',
    intro: 'Conoce todos los clubes. También puede crear uno, cambiar sus datos o agregarle personas: te pregunta lo que falte.',
    unavailable: 'El asistente no está disponible por ahora. Revisa que la clave OPENAI_API_KEY esté configurada en Vercel.',
    suggestions: () => ['Lista todos los clubes', 'Crea un club nuevo', '¿Cuántos clubes activos hay?'],
    makesChanges: true,
  },
}

const OFFLINE = 'No se pudo conectar. Revisa tu conexión e intenta de nuevo.'

/**
 * Asistente, en un panel a la derecha. No bloquea la pantalla: se puede seguir usando la
 * página mientras responde. Queda montado al cerrarse, así que la conversación no se pierde.
 */
export function AssistantPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const pathname = usePathname()
  const router = useRouter()
  const { menu } = useShell()
  const { endpoint, intro, unavailable, suggestions, makesChanges } = ASSISTANTS[menu.id === 'admin' ? 'admin' : 'club']
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, open])

  const send = useCallback(async (text: string) => {
    const question = text.trim()
    if (!question || busy) return

    const answerId = crypto.randomUUID()
    const write = (update: (current: string) => string) =>
      setMessages((prev) => prev.map((m) => (m.id === answerId ? { ...m, content: update(m.content) } : m)))

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: 'user', content: question },
      { id: answerId, role: 'assistant', content: '' },
    ])
    setInput('')
    setBusy(true)
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: question,
          pagePath: pathname,
          history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        }),
      })
      const reader = res.ok ? res.body?.getReader() : undefined
      if (!reader) {
        write(() => unavailable)
        return
      }
      const decoder = new TextDecoder()
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        const piece = decoder.decode(chunk.value, { stream: true })
        write((current) => current + piece)
      }
      if (makesChanges) router.refresh()
    } catch (err) {
      if ((err as Error).name !== 'AbortError') write(() => OFFLINE)
    } finally {
      if (abortRef.current === controller) setBusy(false)
    }
  }, [busy, messages, pathname, endpoint, unavailable, makesChanges, router])

  function restart() {
    abortRef.current?.abort()
    abortRef.current = null
    setMessages([])
    setBusy(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        title="Asistente"
        overlay={false}
        onInteractOutside={(e) => e.preventDefault()}
        action={messages.length > 0 && (
          <Button variant="ghost" size="sm" onClick={restart} className="max-md:h-11">Nueva conversación</Button>
        )}
      >
        <div aria-live="polite" className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 pb-4">
          {messages.length === 0 ? (
            <>
              <p className="text-muted-foreground">{intro}</p>
              <ul className="space-y-2">
                {suggestions(pathname).map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      onClick={() => send(s)}
                      className="min-h-11 w-full rounded-lg border px-3 py-2 text-left font-medium transition-colors hover:bg-accent md:min-h-9"
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={cn(
                  'max-w-[88%] rounded-xl px-3.5 py-2.5 whitespace-pre-wrap',
                  m.role === 'user' ? 'self-end bg-primary-soft' : 'self-start bg-muted',
                )}
              >
                {m.content || (
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 aria-hidden className="size-4 animate-spin" /> Pensando…
                  </span>
                )}
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); send(input) }}
          className="flex shrink-0 items-center gap-2 border-t p-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Tu pregunta"
            placeholder="Escribe tu pregunta"
            className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-base outline-none placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-9 md:text-sm"
          />
          <Button type="submit" size="icon" aria-label="Enviar" disabled={!input.trim() || busy} className="max-md:size-11">
            {busy ? <Loader2 className="animate-spin" /> : <ArrowUp />}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  )
}
