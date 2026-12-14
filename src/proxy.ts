import { NextRequest, NextResponse } from 'next/server'
import { verifyJWT } from '@/lib/jwt'

const PUBLIC = ['/login', '/register', '/api/auth/', '/_next/', '/icons/', '/favicon', '/manifest.json', '/sw.js', '/logo.png']

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Public paths — no auth needed
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next()

  const token = req.cookies.get('sb_session')?.value
  if (!token) return deny(req)

  // Sem JWT_SECRET válido, verifyJWT devolve null para qualquer token (falha fechada).
  const payload = await verifyJWT(token)
  if (!payload) return deny(req)

  // Inject userId into request header so route handlers can read it
  const headers = new Headers(req.headers)
  headers.set('x-user-id', payload.sub)
  headers.set('x-user-plan', payload.plan)
  headers.set('x-user-role', payload.role)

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
