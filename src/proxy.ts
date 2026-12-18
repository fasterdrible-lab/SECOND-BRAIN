import { NextRequest, NextResponse } from 'next/server'
import { IDENTITY_HEADERS } from '@/lib/requestUser'
import { authenticateRequest } from '@/lib/sessions'
import { logError } from '@/lib/safeLog'

// Só o que funciona sem sessão. As demais rotas de /api/auth (me, profile, sessions) passam
// pela guarda como qualquer outra.
const PUBLIC = [
  '/login', '/register', '/redefinir-senha',
  '/api/auth/login', '/api/auth/register', '/api/auth/recover', '/api/auth/reset', '/api/auth/google', '/api/auth/logout',
  '/_next/', '/icons/', '/favicon', '/manifest.json', '/sw.js', '/logo.png', '/logo.svg', '/logo-s.svg',
  '/.well-known/assetlinks.json', // prova de que o aplicativo Android é deste site
]

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Navegadores mandam Sec-Fetch-Site e Origin em requisições que alteram dados. Sem nenhum dos dois
 * (curl, scripts) a requisição segue: ela ainda precisa do cookie de sessão, que um site de
 * terceiros não consegue anexar (SameSite=Strict).
 */
export function isSameOrigin(req: NextRequest): boolean {
  const site = req.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') return false
  const origin = req.headers.get('origin')
  if (!origin) return true
  try {
    return new URL(origin).host === (req.headers.get('host') ?? req.nextUrl.host)
  } catch {
    return false // "null" (iframe sandbox, arquivo local) ou lixo
  }
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  // CSRF (Tarefa 1.7): o cookie já é SameSite=Strict; além disso, requisição que altera dados
  // vinda de outro site é recusada aqui, inclusive no login e no cadastro.
  if (UNSAFE_METHODS.has(req.method) && pathname.startsWith('/api/') && !isSameOrigin(req)) {
    return NextResponse.json({ error: 'Origem não permitida' }, { status: 403 })
  }

  // Cabeçalhos de identidade só podem vir daqui: os que o cliente mandar são descartados,
  // inclusive nas rotas públicas.
  const headers = new Headers(req.headers)
  for (const h of IDENTITY_HEADERS) headers.delete(h)

  // Public paths — no auth needed
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next({ request: { headers } })

  // Assinatura do token (sem JWT_SECRET válido, nada passa) + sessão viva no banco + usuário ativo.
  let session
  try {
    session = await authenticateRequest(req)
  } catch (err) {
    // Banco fora do ar: nunca deixar passar sem conferir a sessão.
    logError('proxy', err, 'falha ao validar sessão:')
    return unavailable(req)
  }
  if (!session) return deny(req)

  // Identidade injetada para as rotas; papel e plano vêm do banco (não do token).
  headers.set('x-user-id', session.user.id)
  headers.set('x-session-id', session.sid)
  headers.set('x-user-plan', session.user.plan)
  headers.set('x-user-role', session.user.role)

  return NextResponse.next({ request: { headers } })
}

function deny(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }
  // Guarda a tela pedida para voltar a ela depois do login (validada em src/lib/nextPath.ts).
  const login = new URL('/login', req.url)
  const { pathname, search } = req.nextUrl
  // Inclui "/?voz=1" (atalho "Falar com o SB"): depois do login, já abre ouvindo.
  if (pathname !== '/' || search) login.searchParams.set('next', pathname + search)
  return NextResponse.redirect(login)
}

function unavailable(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Serviço temporariamente indisponível' }, { status: 503 })
  }
  return new NextResponse('Serviço temporariamente indisponível. Tente de novo em instantes.', {
    status: 503,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  })
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js|logo\\.png).*)'],
}
