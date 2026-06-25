import { NextRequest, NextResponse } from 'next/server'

const PUBLIC = ['/login', '/register', '/api/auth/', '/_next/', '/icons/', '/favicon', '/manifest.json', '/sw.js', '/logo.png']

// Inline JWT verification — does NOT import mysql2, safe for Edge runtime
async function verifyJWTEdge(token: string): Promise<{ sub: string; email: string; name: string; plan: string; role?: string } | null> {
  try {
    const secret = process.env.JWT_SECRET ?? 'second-brain-insecure-default'
    const [headerB64, payloadB64, sigB64] = token.split('.')
    if (!headerB64 || !payloadB64 || !sigB64) return null

    const enc = new TextEncoder()
    const keyData = enc.encode(secret)
    const key = await crypto.subtle.importKey('raw', keyData, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])

    const data = enc.encode(`${headerB64}.${payloadB64}`)
    const sig = Uint8Array.from(atob(sigB64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    const valid = await crypto.subtle.verify('HMAC', key, sig, data)
    if (!valid) return null

    const payload = JSON.parse(atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>
    if (typeof payload.exp === 'number' && payload.exp < Math.floor(Date.now() / 1000)) return null

    return payload as { sub: string; email: string; name: string; plan: string; role?: string }
  } catch {
    return null
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Public paths — no auth needed
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next()

  const token = req.cookies.get('sb_session')?.value
  if (!token) return deny(req)

  const payload = await verifyJWTEdge(token)
  if (!payload) return deny(req)

  // Inject userId into request header so route handlers can read it
  const headers = new Headers(req.headers)
  headers.set('x-user-id', payload.sub)
  headers.set('x-user-plan', payload.plan)
  headers.set('x-user-role', payload.role ?? 'user')

  return NextResponse.next({ request: { headers } })
}

function deny(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }
  return NextResponse.redirect(new URL('/login', req.url))
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js|logo\\.png).*)'],
}
