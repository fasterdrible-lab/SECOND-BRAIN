import { NextRequest, NextResponse } from 'next/server'

async function computeToken(): Promise<string> {
  const secret = process.env.AUTH_SECRET ?? 'insecure-default'
  const data = new TextEncoder().encode(`${secret}:sb-v1`)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

const PUBLIC = ['/login', '/api/auth/', '/_next/', '/icons/', '/favicon', '/manifest.json', '/sw.js']

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Auth not configured → open access
  if (!process.env.AUTH_PASSWORD) return NextResponse.next()

  // Public paths
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next()

  const cookie = req.cookies.get('sb_session')?.value
  if (!cookie) return deny(req)

  const expected = await computeToken()
  if (cookie !== expected) return deny(req)

  return NextResponse.next()
}

function deny(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }
  return NextResponse.redirect(new URL('/login', req.url))
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js).*)'],
}
