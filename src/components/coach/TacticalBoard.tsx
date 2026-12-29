'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type PointerEvent } from 'react'
import {
  Circle, Eraser, FolderOpen, Maximize2, Minimize2, Minus, MousePointer, MoveRight, Pencil, Play, Plus, Save, Square, Trash2, Undo2, UserMinus,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/shell/PageHeader'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FilterRow, Page, chipClass } from '@/components/ui/page-kit'
import { cn } from '@/lib/utils'

export type Sport = 'basketball' | 'soccer' | 'futsal' | 'volleyball' | 'handball' | 'generic'
type Tool = 'select' | 'pen' | 'arrow' | 'line' | 'eraser'
type Team = 'home' | 'away'
/** En píxeles de la cancha que se ve. */
interface Pt { x: number; y: number }
interface Player { id: string; x: number; y: number; team: Team; num: number }
interface Stroke { tool: 'pen' | 'arrow' | 'line'; pts: Pt[]; color: string; w: number }
interface DrawnPath extends Stroke { id: string }
interface SavedPlay { id: string; name: string; sport: Sport; players: Player[]; paths: DrawnPath[] }
interface PositionSlot { id: number; players: Player[] | null }
interface RecordedFrame { players: Player[]; timestamp: number }

const SPORT_LABELS: Record<Sport, string> = {
  basketball: 'Básquetbol', soccer: 'Fútbol', futsal: 'Futsal', volleyball: 'Vóleibol', handball: 'Handball', generic: 'Sin cancha',
}

const TOOLS: { id: Tool; label: string; icon: LucideIcon }[] = [
  { id: 'select', label: 'Mover jugadores', icon: MousePointer },
  { id: 'pen', label: 'Dibujar', icon: Pencil },
  { id: 'arrow', label: 'Flecha', icon: MoveRight },
  { id: 'line', label: 'Línea', icon: Minus },
  { id: 'eraser', label: 'Borrar trazos', icon: Eraser },
]

const COLORS = [
  { value: '#ffffff', label: 'Blanco' },
  { value: '#facc15', label: 'Amarillo' },
  { value: '#f87171', label: 'Rojo' },
  { value: '#4ade80', label: 'Verde' },
  { value: '#60a5fa', label: 'Azul' },
  { value: '#e879f9', label: 'Fucsia' },
  { value: '#fb923c', label: 'Naranja' },
  { value: '#000000', label: 'Negro' },
]

/** Los colores de las fichas, que también se ven en los botones para agregarlas. */
const TEAMS: Record<Team, { label: string; color: string; add: string }> = {
  home: { label: 'Local', color: '#2563eb', add: 'Agregar un jugador local' },
  away: { label: 'Visita', color: '#dc2626', add: 'Agregar un jugador de la visita' },
}
const RADIUS = 16

const PLAYS_KEY = 'tactical_plays'
const slotsKey = (sport: Sport) => `tactical_slots_${sport}`

const NOT_STORED = 'Tu navegador no permite guardar en este dispositivo.'

/** Guarda en este dispositivo. Un navegador en modo privado, o sin espacio, puede no permitirlo. */
function store(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function drawCourt(ctx: CanvasRenderingContext2D, sport: Sport, w: number, h: number) {
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  if (sport === 'basketball') {
    // Background
    ctx.fillStyle = '#c68642'; ctx.fillRect(0, 0, w, h)
    // Wood lines
    for (let i = 0; i < h; i += 8) {
      ctx.fillStyle = i % 16 === 0 ? '#b87333' : '#c9954a'
      ctx.fillRect(0, i, w, 4)
    }
    // Court lines
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2
    const p = 20
    ctx.strokeRect(p, p, w - p*2, h - p*2)
    // Center
    ctx.beginPath(); ctx.moveTo(w/2, p); ctx.lineTo(w/2, h - p); ctx.stroke()
    ctx.beginPath(); ctx.arc(w/2, h/2, h*0.13, 0, Math.PI*2); ctx.stroke()
    // Paint areas
    const pw = w * 0.17, ph = h * 0.38
    ctx.strokeRect(p, h/2 - ph/2, pw, ph)
    ctx.strokeRect(w - p - pw, h/2 - ph/2, pw, ph)
    // 3-pt arcs
    ctx.beginPath(); ctx.arc(p + pw*0.3, h/2, h*0.4, -Math.PI/2.1, Math.PI/2.1); ctx.stroke()
    ctx.beginPath(); ctx.arc(w - p - pw*0.3, h/2, h*0.4, Math.PI - Math.PI/2.1, Math.PI + Math.PI/2.1); ctx.stroke()
  } else if (sport === 'soccer' || sport === 'futsal') {
    ctx.fillStyle = '#3d7a3d'; ctx.fillRect(0, 0, w, h)
    // Stripes
    const sw = w / 12
    for (let i = 0; i < 12; i++) {
      if (i % 2 === 0) { ctx.fillStyle = 'rgba(0,0,0,0.05)'; ctx.fillRect(i*sw, 0, sw, h) }
    }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2
    const p = 18
    ctx.strokeRect(p, p, w - p*2, h - p*2)
    ctx.beginPath(); ctx.moveTo(w/2, p); ctx.lineTo(w/2, h-p); ctx.stroke()
    ctx.beginPath(); ctx.arc(w/2, h/2, h*0.14, 0, Math.PI*2); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(w/2, h/2 - 4); ctx.lineTo(w/2, h/2 + 4); ctx.stroke()
    // Penalty areas
    const bw = w * 0.1, bh = h * 0.52, gw = w * 0.05, gh = h * 0.24
    ctx.strokeRect(p, h/2 - bh/2, bw, bh)
    ctx.strokeRect(w - p - bw, h/2 - bh/2, bw, bh)
    ctx.strokeRect(p, h/2 - gh/2, gw, gh)
    ctx.strokeRect(w - p - gw, h/2 - gh/2, gw, gh)
    ctx.beginPath(); ctx.arc(p + bw, h/2, h*0.13, -Math.PI/2.5, Math.PI/2.5); ctx.stroke()
    ctx.beginPath(); ctx.arc(w - p - bw, h/2, h*0.13, Math.PI - Math.PI/2.5, Math.PI + Math.PI/2.5); ctx.stroke()
  } else if (sport === 'volleyball') {
    ctx.fillStyle = '#d4a96a'; ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < h; i += 10) {
      ctx.fillStyle = i % 20 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.03)'
      ctx.fillRect(0, i, w, 5)
    }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2
    const p = 20
    ctx.strokeRect(p, p, w - p*2, h - p*2)
    ctx.beginPath(); ctx.moveTo(w/2, p); ctx.lineTo(w/2, h-p); ctx.stroke()
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffffffcc'
    ctx.beginPath(); ctx.moveTo(w/2, p); ctx.lineTo(w/2, h-p); ctx.stroke()
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'
    const att = w * 0.19
    ctx.beginPath(); ctx.moveTo(p + att, p); ctx.lineTo(p + att, h-p); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(w - p - att, p); ctx.lineTo(w - p - att, h-p); ctx.stroke()
  } else if (sport === 'handball') {
    ctx.fillStyle = '#c8a46e'; ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2
    const p = 18
    ctx.strokeRect(p, p, w - p*2, h - p*2)
    ctx.beginPath(); ctx.moveTo(w/2, p); ctx.lineTo(w/2, h-p); ctx.stroke()
    ctx.beginPath(); ctx.arc(w/2, h/2, h*0.13, 0, Math.PI*2); ctx.stroke()
    const gr = h * 0.48
    ctx.beginPath(); ctx.arc(p, h/2, gr, -Math.PI/2.2, Math.PI/2.2); ctx.stroke()
    ctx.beginPath(); ctx.arc(w-p, h/2, gr, Math.PI - Math.PI/2.2, Math.PI + Math.PI/2.2); ctx.stroke()
    ctx.setLineDash([6, 4])
    ctx.beginPath(); ctx.arc(p, h/2, gr + h*0.1, -Math.PI/2.2, Math.PI/2.2); ctx.stroke()
    ctx.beginPath(); ctx.arc(w-p, h/2, gr + h*0.1, Math.PI - Math.PI/2.2, Math.PI + Math.PI/2.2); ctx.stroke()
    ctx.setLineDash([])
    const gw = w * 0.04, gh = h * 0.22
    ctx.fillStyle = 'rgba(255,255,255,0.15)'
    ctx.fillRect(p - gw, h/2 - gh/2, gw, gh)
    ctx.fillRect(w - p, h/2 - gh/2, gw, gh)
  } else {
    // Generic chalkboard
    ctx.fillStyle = '#1a2e1a'; ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1
    const grid = 40
    for (let x = 0; x < w; x += grid) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
    for (let y = 0; y < h; y += grid) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
    // Border
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 3
    ctx.strokeRect(8, 8, w-16, h-16)
  }
  ctx.restore()
}

function drawArrowHead(ctx: CanvasRenderingContext2D, from: Pt, to: Pt) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const len = 14
  ctx.beginPath()
  ctx.moveTo(to.x, to.y)
  ctx.lineTo(to.x - len * Math.cos(angle - 0.4), to.y - len * Math.sin(angle - 0.4))
  ctx.moveTo(to.x, to.y)
  ctx.lineTo(to.x - len * Math.cos(angle + 0.4), to.y - len * Math.sin(angle + 0.4))
  ctx.stroke()
}

function drawPaths(ctx: CanvasRenderingContext2D, paths: DrawnPath[], current: Stroke | null) {
  const all = current && current.pts.length > 1
    ? [...paths, { id: 'cur', ...current }]
    : paths
  for (const p of all) {
    if (p.pts.length < 2) continue
    ctx.save()
    ctx.strokeStyle = p.color; ctx.lineWidth = p.w
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    if (p.tool === 'pen') {
      ctx.beginPath(); ctx.moveTo(p.pts[0].x, p.pts[0].y)
      for (const pt of p.pts.slice(1)) ctx.lineTo(pt.x, pt.y)
      ctx.stroke()
    } else if (p.tool === 'arrow' || p.tool === 'line') {
      const a = p.pts[0], b = p.pts[p.pts.length - 1]
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
      if (p.tool === 'arrow') drawArrowHead(ctx, a, b)
    }
    ctx.restore()
  }
}

function drawPlayers(ctx: CanvasRenderingContext2D, players: Player[], selected: string | null) {
  for (const p of players) {
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 6
    ctx.fillStyle = TEAMS[p.team].color
    ctx.beginPath(); ctx.arc(p.x, p.y, RADIUS, 0, Math.PI*2); ctx.fill()
    if (selected === p.id) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5
      ctx.beginPath(); ctx.arc(p.x, p.y, RADIUS + 2, 0, Math.PI*2); ctx.stroke()
    }
    ctx.shadowBlur = 0
    ctx.fillStyle = '#fff'; ctx.font = `bold ${RADIUS * 0.9}px sans-serif`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(String(p.num), p.x, p.y + 1)
    ctx.restore()
  }
}

/** La formación con que parte la pizarra, para una cancha de W por H. */
function startingPlayers(sport: Sport, W: number, H: number): Player[] {
  const homePts: Pt[] = sport === 'basketball' ? [
    {x:W*0.15,y:H*0.5},{x:W*0.3,y:H*0.3},{x:W*0.3,y:H*0.7},{x:W*0.45,y:H*0.38},{x:W*0.45,y:H*0.62}
  ] : sport === 'volleyball' ? [
    {x:W*0.22,y:H*0.3},{x:W*0.22,y:H*0.5},{x:W*0.22,y:H*0.7},{x:W*0.36,y:H*0.2},{x:W*0.36,y:H*0.5},{x:W*0.36,y:H*0.8}
  ] : [
    {x:W*0.12,y:H*0.5},{x:W*0.25,y:H*0.25},{x:W*0.25,y:H*0.75},{x:W*0.35,y:H*0.4},{x:W*0.35,y:H*0.6},
    {x:W*0.2,y:H*0.38},{x:W*0.2,y:H*0.62},{x:W*0.3,y:H*0.2},{x:W*0.3,y:H*0.8},{x:W*0.4,y:H*0.5},{x:W*0.15,y:H*0.5}
  ]
  return [
    ...homePts.map((p, i) => ({ id: `h${i}`, x: p.x, y: p.y, team: 'home' as const, num: i + 1 })),
    ...homePts.map((p, i) => ({ id: `a${i}`, x: W - p.x, y: p.y, team: 'away' as const, num: i + 1 })),
  ]
}

const scalePlayers = (players: Player[], kx: number, ky: number) => players.map((p) => ({ ...p, x: p.x * kx, y: p.y * ky }))
const scalePaths = (paths: DrawnPath[], kx: number, ky: number) =>
  paths.map((path) => ({ ...path, pts: path.pts.map((pt) => ({ x: pt.x * kx, y: pt.y * ky })) }))

function subscribeToFullscreen(onChange: () => void) {
  document.addEventListener('fullscreenchange', onChange)
  return () => document.removeEventListener('fullscreenchange', onChange)
}

/** Cancha del deporte del club para mover jugadores y dibujar jugadas. Ocupa el alto que deja la pantalla. */
export function TacticalBoard({ sport }: { sport: Sport }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const courtRef = useRef<HTMLDivElement>(null)
  /** Las herramientas y la cancha: lo que pasa a pantalla completa. */
  const boardRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  const [tool, setTool] = useState<Tool>('select')
  const [penColor, setPenColor] = useState('#ffffff')
  const [penWidth, setPenWidth] = useState(3)
  const [players, setPlayers] = useState<Player[]>([])
  const [paths, setPaths] = useState<DrawnPath[]>([])
  const [undoStack, setUndoStack] = useState<{ players: Player[]; paths: DrawnPath[] }[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const [dialog, setDialog] = useState<'save' | 'saved' | null>(null)
  const [savedPlays, setSavedPlays] = useState<SavedPlay[]>([])
  const [positionSlots, setPositionSlots] = useState<PositionSlot[]>(
    Array.from({ length: 10 }, (_, i) => ({ id: i + 1, players: null })),
  )
  const [activeSlot, setActiveSlot] = useState<number | null>(null)

  const [isRecording, setIsRecording] = useState(false)
  const [hasRecording, setHasRecording] = useState(false)
  const [animPlaying, setAnimPlaying] = useState(false)
  const recordedFramesRef = useRef<RecordedFrame[]>([])
  const recordIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Lo que se está dibujando o arrastrando: en refs, para no volver a pintar los botones con cada movimiento.
  const drawingRef = useRef<Stroke | null>(null)
  const dragRef = useRef<{ id: string; offX: number; offY: number } | null>(null)

  const isFullscreen = useSyncExternalStore(subscribeToFullscreen, () => !!document.fullscreenElement, () => false)
  // Safari en iPhone no la ofrece: ahí el botón no se muestra.
  const canFullscreen = useSyncExternalStore(subscribeToFullscreen, () => !!document.fullscreenEnabled, () => false)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(slotsKey(sport))
      if (raw) setPositionSlots(JSON.parse(raw))
    } catch {}
  }, [sport])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PLAYS_KEY)
      if (raw) setSavedPlays(JSON.parse(raw))
    } catch {}
  }, [])

  // La cancha ocupa el espacio que haya. Al cambiar (girar el celular, pantalla completa), todo queda en su lugar.
  useEffect(() => {
    const court = courtRef.current
    if (!court) return
    let last: { w: number; h: number } | null = null
    const observer = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect
      if (!w || !h || (last?.w === w && last.h === h)) return
      if (last) {
        const kx = w / last.w, ky = h / last.h
        setPlayers((prev) => scalePlayers(prev, kx, ky))
        setPaths((prev) => scalePaths(prev, kx, ky))
        setUndoStack((prev) => prev.map((step) => ({ players: scalePlayers(step.players, kx, ky), paths: scalePaths(step.paths, kx, ky) })))
      } else {
        setPlayers(startingPlayers(sport, w, h))
      }
      last = { w, h }
      setSize(last)
    })
    observer.observe(court)
    return () => observer.disconnect()
  }, [sport])

  const draw = useCallback((shown: Player[], selected: string | null) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !size.w) return
    // Con los puntos reales de la pantalla: si no, en un celular las líneas se ven borrosas.
    const density = window.devicePixelRatio || 1
    const width = Math.round(size.w * density), height = Math.round(size.h * density)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    ctx.setTransform(density, 0, 0, density, 0, 0)
    drawCourt(ctx, sport, size.w, size.h)
    drawPaths(ctx, paths, drawingRef.current)
    drawPlayers(ctx, shown, selected)
  }, [sport, size, paths])

  useEffect(() => { draw(players, selectedId) }, [draw, players, selectedId])

  /** Ninguna ficha queda fuera de la cancha, donde no se podría volver a tomar. */
  function keepInside(player: Player): Player {
    return {
      ...player,
      x: Math.max(RADIUS, Math.min(player.x, size.w - RADIUS)),
      y: Math.max(RADIUS, Math.min(player.y, size.h - RADIUS)),
    }
  }

  function getCanvasPt(e: PointerEvent<HTMLCanvasElement>): Pt {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const pt = getCanvasPt(e)

    if (tool === 'select') {
      const hit = players.findLast((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 22)
      setSelectedId(hit?.id ?? null)
      if (hit) dragRef.current = { id: hit.id, offX: pt.x - hit.x, offY: pt.y - hit.y }
      return
    }
    if (tool === 'eraser') {
      setPaths((prev) => prev.slice(0, -1))
      return
    }
    drawingRef.current = { tool, pts: [pt], color: penColor, w: penWidth }
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary) return
    const pt = getCanvasPt(e)

    if (dragRef.current) {
      const { id, offX, offY } = dragRef.current
      setPlayers((prev) => prev.map((p) => (p.id === id ? keepInside({ ...p, x: pt.x - offX, y: pt.y - offY }) : p)))
      setActiveSlot(null)
      return
    }
    const stroke = drawingRef.current
    if (stroke) {
      stroke.pts = stroke.tool === 'pen' ? [...stroke.pts, pt] : [stroke.pts[0], pt]
      draw(players, selectedId)
    }
  }

  function onPointerUp(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary) return
    dragRef.current = null
    const stroke = drawingRef.current
    drawingRef.current = null
    if (stroke && stroke.pts.length > 1) {
      remember()
      setPaths((prev) => [...prev, { id: Date.now().toString(), ...stroke }])
    }
  }

  /** Deja el estado actual a un «Deshacer» de distancia. */
  function remember() {
    setUndoStack((prev) => [...prev.slice(-19), { players, paths }])
  }

  function undo() {
    const last = undoStack[undoStack.length - 1]
    if (!last) return
    setPlayers(last.players)
    setPaths(last.paths)
    setSelectedId(null)
    setUndoStack((prev) => prev.slice(0, -1))
  }

  function clearBoard() {
    remember()
    setPaths([])
  }

  function addPlayer(team: Team) {
    const num = players.filter((p) => p.team === team).length + 1
    setPlayers((prev) => [...prev, { id: `${team}_${Date.now()}`, x: size.w * (team === 'home' ? 0.25 : 0.75), y: size.h * 0.5, team, num }])
  }

  /** Quita al jugador elegido o, si no hay ninguno, al último que se agregó. */
  function removePlayer() {
    setPlayers((prev) => (selectedId ? prev.filter((p) => p.id !== selectedId) : prev.slice(0, -1)))
    setSelectedId(null)
  }

  function savePlay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name')).trim()
    if (!name) return
    const updated = [...savedPlays, { id: Date.now().toString(), name, sport, players, paths }]
    if (!store(PLAYS_KEY, updated)) { toast.error(NOT_STORED); return }
    setSavedPlays(updated)
    setDialog(null)
    toast.success('Jugada guardada')
  }

  function loadPlay(play: SavedPlay) {
    setPlayers(play.players.map(keepInside))
    setPaths(play.paths)
    setSelectedId(null)
    setActiveSlot(null)
    setDialog(null)
  }

  async function deletePlay(id: string) {
    const updated = savedPlays.filter((p) => p.id !== id)
    if (!store(PLAYS_KEY, updated)) throw new Error(NOT_STORED)
    setSavedPlays(updated)
  }

  function setSlot(id: number, value: Player[] | null) {
    const updated = positionSlots.map((slot) => (slot.id === id ? { ...slot, players: value } : slot))
    if (!store(slotsKey(sport), updated)) { toast.error(NOT_STORED); return }
    setPositionSlots(updated)
    setActiveSlot(value ? id : null)
  }

  function loadFromSlot(slot: PositionSlot) {
    if (!slot.players) return
    setPlayers(slot.players.map(keepInside))
    setSelectedId(null)
    setActiveSlot(slot.id)
  }

  function startRecording() {
    recordedFramesRef.current = [{ players: players.map((p) => ({ ...p })), timestamp: 0 }]
    setIsRecording(true)
    const startTime = Date.now()
    recordIntervalRef.current = setInterval(() => {
      recordedFramesRef.current.push({
        players: players.map((p) => ({ ...p })),
        timestamp: Date.now() - startTime,
      })
    }, 100)
  }

  function stopRecording() {
    if (recordIntervalRef.current) {
      clearInterval(recordIntervalRef.current)
      recordIntervalRef.current = null
    }
    setIsRecording(false)
    setHasRecording(recordedFramesRef.current.length > 1)
  }

  function playRecording() {
    const frames = recordedFramesRef.current
    if (frames.length < 2) return
    setAnimPlaying(true)
    let frameIndex = 0

    function step() {
      const frame = frames[frameIndex]
      draw(frame.players, null)
      frameIndex++
      if (frameIndex < frames.length) {
        setTimeout(step, frames[frameIndex].timestamp - frame.timestamp)
      } else {
        setAnimPlaying(false)
        draw(players, selectedId)
      }
    }
    step()
  }

  useEffect(() => () => {
    if (recordIntervalRef.current) clearInterval(recordIntervalRef.current)
  }, [])

  // Update recording when players move
  useEffect(() => {
    if (isRecording && recordedFramesRef.current.length > 0) {
      const startTime = recordedFramesRef.current[0].timestamp === 0
        ? Date.now() - 100
        : Date.now() - recordedFramesRef.current[recordedFramesRef.current.length - 1].timestamp
      recordedFramesRef.current.push({
        players: players.map((p) => ({ ...p })),
        timestamp: Date.now() - (Date.now() - recordedFramesRef.current[recordedFramesRef.current.length - 1].timestamp - startTime),
      })
    }
  }, [players, isRecording])

  function toggleFullscreen() {
    if (isFullscreen) document.exitFullscreen()
    else boardRef.current?.requestFullscreen().catch(() => toast.error('No se pudo pasar a pantalla completa.'))
  }

  const savedSlots = positionSlots.filter((slot) => slot.players)
  const freeSlot = positionSlots.find((slot) => !slot.players)

  return (
    <Page className="min-h-full gap-4">
      <PageHeader
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => setDialog('saved')}><FolderOpen />Jugadas guardadas</Button>
            <Button type="button" onClick={() => setDialog('save')}><Save />Guardar jugada</Button>
          </>
        }
      />

      <div ref={boardRef} className={cn('flex flex-1 flex-col gap-3', isFullscreen && 'bg-background p-4')}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div role="group" aria-label="Herramienta" className="flex gap-1 rounded-lg bg-muted p-1">
            {TOOLS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tool === id}
                aria-label={label}
                title={label}
                onClick={() => setTool(id)}
                className={cn(
                  'grid h-9 w-10 place-items-center rounded-md outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-7 md:w-9',
                  tool === id ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon aria-hidden className="size-4" />
              </button>
            ))}
          </div>

          <div className="flex gap-1">
            <Button type="button" variant="ghost" size="icon" aria-label="Deshacer" title="Deshacer" disabled={undoStack.length === 0} onClick={undo}>
              <Undo2 />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Quitar todos los trazos" title="Quitar todos los trazos" disabled={paths.length === 0} onClick={clearBoard}>
              <Trash2 />
            </Button>
          </div>

          {/* Solo lo que sirve con la herramienta elegida. */}
          <div className="flex min-h-11 flex-wrap items-center gap-1.5 md:min-h-9">
            {tool === 'select' ? (
              <>
                {(Object.keys(TEAMS) as Team[]).map((team) => (
                  <Button key={team} type="button" variant="outline" aria-label={TEAMS[team].add} title={TEAMS[team].add} onClick={() => addPlayer(team)} className="max-md:px-2.5">
                    <Plus />
                    <span aria-hidden className="size-3 rounded-full" style={{ background: TEAMS[team].color }} />
                    {TEAMS[team].label}
                  </Button>
                ))}
                <Button type="button" variant="ghost" disabled={players.length === 0} onClick={removePlayer}>
                  <UserMinus />
                  <span className="max-md:sr-only">{selectedId ? 'Quitar elegido' : 'Quitar último'}</span>
                </Button>
              </>
            ) : tool === 'eraser' ? (
              <p className="text-muted-foreground">Toca la cancha para quitar el último trazo.</p>
            ) : (
              <>
                <div role="group" aria-label="Color" className="flex">
                  {COLORS.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={penColor === value}
                      aria-label={label}
                      title={label}
                      onClick={() => setPenColor(value)}
                      className="grid h-11 w-8 place-items-center rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-9"
                    >
                      <span aria-hidden className={cn('size-5 rounded-full border', penColor === value && 'outline-2 outline-offset-2 outline-primary')} style={{ background: value }} />
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-muted-foreground">
                  <span className="max-md:sr-only">Grosor</span>
                  <input type="range" min={1} max={8} value={penWidth} onChange={(e) => setPenWidth(Number(e.target.value))} className="w-20 accent-primary max-md:h-11" />
                </label>
              </>
            )}
            {(tool === 'select' || isRecording) && (
              <Button type="button" variant={isRecording ? 'destructive' : 'ghost'} onClick={isRecording ? stopRecording : startRecording}>
                {isRecording ? <Square /> : <Circle />}
                <span className="max-md:sr-only">{isRecording ? 'Detener' : 'Grabar'}</span>
              </Button>
            )}
            {tool === 'select' && hasRecording && !isRecording && (
              <Button type="button" variant="ghost" disabled={animPlaying} onClick={playRecording}>
                <Play />
                <span className="max-md:sr-only">Reproducir</span>
              </Button>
            )}
          </div>
        </div>

        <div ref={courtRef} className="relative min-h-60 flex-1 overflow-hidden rounded-xl border">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`Cancha con ${players.filter((p) => p.team === 'home').length} jugadores locales y ${players.filter((p) => p.team === 'away').length} de la visita`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className={cn('absolute inset-0 size-full touch-none select-none', tool === 'select' ? 'cursor-grab' : 'cursor-crosshair')}
          />
          {canFullscreen && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Ver en pantalla completa'}
              title={isFullscreen ? 'Salir de pantalla completa' : 'Ver en pantalla completa'}
              onClick={toggleFullscreen}
              className="absolute top-3 right-3"
            >
              {isFullscreen ? <Minimize2 /> : <Maximize2 />}
            </Button>
          )}
          {(isRecording || animPlaying) && (
            <p role="status" className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-background px-3 py-1.5 font-medium">
              {isRecording ? 'Grabando: mueve a los jugadores' : 'Reproduciendo…'}
            </p>
          )}
        </div>
      </div>

      <FilterRow label="Posiciones de los jugadores">
        {freeSlot && (
          <Button type="button" variant="outline" size="sm" onClick={() => setSlot(freeSlot.id, players)} className="max-md:h-11">
            <Plus />
            Guardar posición
          </Button>
        )}
        {savedSlots.length === 0 && (
          <span className="text-muted-foreground max-md:hidden">Guarda dónde está cada jugador para volver ahí con un toque.</span>
        )}
        {savedSlots.map((slot) => (
          <button
            key={slot.id}
            type="button"
            aria-label={`Ir a la posición ${slot.id}`}
            aria-pressed={slot.id === activeSlot}
            onClick={() => loadFromSlot(slot)}
            className={cn(chipClass(slot.id === activeSlot), 'min-w-11 justify-center tabular-nums md:min-w-8')}
          >
            {slot.id}
          </button>
        ))}
        {activeSlot && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setSlot(activeSlot, null)} className="max-md:h-11">
            <Trash2 />
            Borrar la {activeSlot}
          </Button>
        )}
      </FilterRow>

      <Dialog open={dialog === 'save'} onOpenChange={() => setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={savePlay} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Guardar jugada</DialogTitle>
              <DialogDescription>Queda solo en este dispositivo: desde otro computador o celular no se ve.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="play-name">Nombre</Label>
              <Input id="play-name" name="name" required autoComplete="off" placeholder="Ej.: Salida de presión" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancelar</Button>
              <Button type="submit">Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'saved'} onOpenChange={() => setDialog(null)}>
        <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Jugadas guardadas</DialogTitle>
          </DialogHeader>
          {savedPlays.length === 0 ? (
            <p className="text-muted-foreground">Aún no guardas ninguna. Arma la jugada en la cancha y elige «Guardar jugada».</p>
          ) : (
            <ul className="overflow-hidden rounded-xl border">
              {savedPlays.toReversed().map((play) => (
                <li key={play.id} className="flex items-center gap-1 border-row pr-1.5 not-first:border-t">
                  <button
                    type="button"
                    onClick={() => loadPlay(play)}
                    className="min-h-11 min-w-0 flex-1 px-4 py-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
                  >
                    <span className="block font-medium break-words">{play.name}</span>
                    {play.sport !== sport && <span className="block text-muted-foreground">{SPORT_LABELS[play.sport]}</span>}
                  </button>
                  <DeletePlayButton name={play.name} onDelete={() => deletePlay(play.id)} />
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </Page>
  )
}

function DeletePlayButton({ name, onDelete }: { name: string; onDelete: () => Promise<void> }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="ghost" size="icon" aria-label={`Eliminar ${name}`} onClick={() => setOpen(true)} className="text-muted-foreground">
        <Trash2 />
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`¿Eliminar «${name}»?`}
        description="No se puede recuperar."
        action="Eliminar jugada"
        destructive
        run={onDelete}
        done="Jugada eliminada"
        failed="No se pudo eliminar la jugada. Inténtalo de nuevo."
      />
    </>
  )
}
