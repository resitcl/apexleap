import { NextResponse, type NextRequest } from 'next/server'
import { GOOGLE_COOKIE, hasGoogle, startGoogle } from '@/lib/auth/google'
import { safePath } from '@/lib/auth/safe-path'

export function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl
  const from = safePath(searchParams.get('from'), '/sign-in')
  if (!hasGoogle()) return NextResponse.redirect(new URL(from, origin))

  const { url, attempt } = startGoogle(origin, safePath(searchParams.get('to'), '/post-auth'), from)
  const response = NextResponse.redirect(url)
  response.cookies.set(GOOGLE_COOKIE, JSON.stringify(attempt), {
    path: '/api/auth/google',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 15,
  })
  return response
}
