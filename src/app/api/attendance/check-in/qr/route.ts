import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { checkIn, CheckInError, PEOPLE_COOKIE, readPeople, withPerson } from '@/lib/attendance/check-in'

const text = z.string().trim().min(1).max(100)
const body = z.object({
  code: z.union([z.object({ qrToken: text }), z.object({ venueId: text })]),
  person: z.string().uuid().optional(),
  document: text.optional(),
  position: z.object({ lat: z.number(), lng: z.number(), accuracy: z.number().min(0).optional() }).optional(),
  scheduleId: z.string().uuid().optional(),
  replaces: z.string().uuid().optional(),
}).refine(({ replaces, scheduleId }) => !replaces || scheduleId)

const FAILED = 'No se pudo registrar tu asistencia. Inténtalo de nuevo.'

/** Marca la asistencia de quien escaneó el código de la sede, con su cuenta, con su RUT o porque ya marcó desde ese celular. */
export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: FAILED }, { status: 400 })

  const people = readPeople(req.cookies.get(PEOPLE_COOKIE)?.value)
  try {
    const result = await checkIn(parsed.data, people)
    const res = NextResponse.json(result)
    res.cookies.set(PEOPLE_COOKIE, withPerson(people, result.person), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    })
    return res
  } catch (error) {
    if (error instanceof CheckInError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('[asistencia] QR:', error)
    return NextResponse.json({ error: FAILED }, { status: 500 })
  }
}
