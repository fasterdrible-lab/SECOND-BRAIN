import { createHmac } from 'node:crypto'
import { NextRequest } from 'next/server'

export const USERS = {
  admin: { id: 'syn-user-admin', email: 'admin.sintetico@example.test' },
  alice: { id: 'syn-user-alice', email: 'alice.sintetica@example.test' },
  bob: { id: 'syn-user-bob', email: 'bob.sintetico@example.test' },
  pendente: { id: 'syn-user-pend', email: 'pendente.sintetico@example.test' },
  desativado: { id: 'syn-user-desat', email: 'desativado.sintetico@example.test' },
} as const

/** Requisição como a rota recebe DEPOIS do Proxy (que injeta x-user-id). */
export function req(path: string, init: { method?: string; body?: unknown; userId?: string; sessionId?: string; cookie?: string; rawBody?: string } = {}) {
  const headers = new Headers()
  if (init.body !== undefined || init.rawBody !== undefined) headers.set('content-type', 'application/json')
  if (init.userId) headers.set('x-user-id', init.userId)
  if (init.sessionId) headers.set('x-session-id', init.sessionId)
  if (init.cookie) headers.set('cookie', init.cookie)
  return new NextRequest(new URL(path, 'http://localhost'), {
    method: init.method ?? 'GET',
    headers,
    body: init.rawBody ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
  })
}

/** JWT HS256 assinado com um segredo qualquer (para testar forja e expiração). */
export function signToken(secret: string, payload: Record<string, unknown>, header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' }) {
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const head = `${b(header)}.${b(payload)}`
  return `${head}.${createHmac('sha256', secret).update(head).digest('base64url')}`
}

export const routeCtx = (id: string) => ({ params: Promise.resolve({ id }) })

/** Cria uma sessão REAL no banco para o usuário e devolve o cookie assinado com o segredo de teste. */
export async function sessionCookie(
  secret: string,
  userId: string,
  extra: Record<string, unknown> = {},
): Promise<{ sid: string; cookie: string }> {
  const { createSession } = await import('@/lib/sessions')
  const sid = await createSession(userId, { userAgent: 'vitest', ip: '127.0.0.1' })
  const now = Math.floor(Date.now() / 1000)
  const token = signToken(secret, { sub: userId, sid, email: 'x@example.test', name: 'x', plan: 'free', role: 'user', iat: now, exp: now + 3600, ...extra })
  return { sid, cookie: `sb_session=${token}` }
}
