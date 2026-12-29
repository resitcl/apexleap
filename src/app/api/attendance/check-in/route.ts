import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Check-in vía token de un solo uso (almacenado en `check_in_tokens`).
 * Requiere `scheduleId` asociado al token. NO acepta `athleteId` directo
 * porque sería un canal sin autenticación que permitiría marcar a cualquiera.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { token, documentNumber, lat, lng } = body as {
      token?: string
      documentNumber?: string
      lat?: number
      lng?: number
    }

    if (!token) {
      return NextResponse.json({ error: 'Este código ya no sirve. Pide uno nuevo a tu entrenador.' }, { status: 400 })
    }
    if (!documentNumber) {
      return NextResponse.json({ error: 'Escribe tu RUT o número de documento.' }, { status: 400 })
    }

    const supabase = createAdminClient()

    const { data: tokenRecord } = await supabase
      .from('check_in_tokens')
      .select('club_id, schedule_id, expires_at')
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .single()

    if (!tokenRecord) {
      return NextResponse.json({ error: 'Este código ya no sirve. Pide uno nuevo a tu entrenador.' }, { status: 401 })
    }

    if (!tokenRecord.schedule_id) {
      return NextResponse.json({
        error: 'Este código no tiene una clase asociada. Pide uno nuevo a tu entrenador.',
      }, { status: 400 })
    }

    // Validar que la sesión exista, sea del club y esté activa.
    const { data: schedule } = await supabase
      .from('schedules')
      .select('id')
      .eq('id', tokenRecord.schedule_id)
      .eq('club_id', tokenRecord.club_id)
      .eq('is_active', true)
      .maybeSingle()

    if (!schedule) {
      return NextResponse.json({ error: 'Esta clase ya no está disponible. Avisa a tu entrenador.' }, { status: 404 })
    }

    const cleanDoc = documentNumber.trim().replace(/[.-]/g, '').toLowerCase()

    const { data: athlete } = await supabase
      .from('athletes')
      .select('id, name, club_id, status, health_status, archived_at')
      .eq('club_id', tokenRecord.club_id)
      .ilike('document_number', cleanDoc)
      .is('archived_at', null)
      .single()

    if (!athlete) {
      return NextResponse.json({ error: 'No encontramos a nadie con ese documento. Revísalo o avisa a tu entrenador.' }, { status: 404 })
    }
    if (athlete.status !== 'active') {
      return NextResponse.json({ error: 'Tu inscripción no está activa. Habla con la administración de tu club.' }, { status: 403 })
    }
    if (athlete.health_status === 'injured') {
      return NextResponse.json({ error: 'Tienes una lesión registrada. Habla con tu entrenador antes de entrenar.' }, { status: 403 })
    }

    // Duplicado: mismo atleta + misma sesión + mismo día (UTC; suficiente porque la
    // sesión sólo se imparte una vez por día por construcción del schedule).
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)

    const { data: existing } = await supabase
      .from('attendance')
      .select('id')
      .eq('athlete_id', athlete.id)
      .eq('schedule_id', tokenRecord.schedule_id)
      .gte('checked_in_at', today.toISOString())
      .lt('checked_in_at', tomorrow.toISOString())
      .maybeSingle()

    if (existing) {
      return NextResponse.json(
        { error: 'Ya registraste tu asistencia a esta clase hoy.', athleteName: athlete.name },
        { status: 409 }
      )
    }

    const { error: insertErr } = await supabase.from('attendance').insert({
      club_id: tokenRecord.club_id,
      athlete_id: athlete.id,
      schedule_id: tokenRecord.schedule_id,
      checked_in_at: new Date().toISOString(),
      check_in_lat: lat ?? null,
      check_in_lng: lng ?? null,
      is_valid: true,
    })

    if (insertErr) {
      console.error('Check-in error:', insertErr)
      return NextResponse.json({ error: 'No se pudo registrar tu asistencia. Inténtalo de nuevo.' }, { status: 500 })
    }

    return NextResponse.json({ success: true, athleteName: athlete.name })
  } catch (error) {
    console.error('Check-in error:', error)
    return NextResponse.json({ error: 'No se pudo registrar tu asistencia. Inténtalo de nuevo.' }, { status: 500 })
  }
}
