import { NextRequest, NextResponse } from 'next/server'
import { listSessions, revokeOtherSessions } from '@/lib/sessions'

export const runtime = 'nodejs'

const NO_STORE = { 'cache-control': 'no-store' }

// Passa pelo Proxy: x-user-id e x-session-id vêm de uma sessão já validada no banco.
function identity(req: NextRequest) {
  const userId = req.headers.get('x-user-id')
  const sid = req.headers.get('x-session-id')
  return userId && sid ? { userId, sid } : null
}

/** Sessões ativas do usuário (a atual marcada com current: true). */
export async function GET(req: NextRequest) {
  const me = identity(req)
  if (!me) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  return NextResponse.json({ sessions: await listSessions(me.userId, me.sid) }, { headers: NO_STORE })
}

/** Encerra todas as outras sessões do usuário (mantém a atual). Corpo: { action: "revoke-others" }. */
export async function POST(req: NextRequest) {
  const me = identity(req)
  if (!me) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  let body: { action?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }
  if (body.action !== 'revoke-others') return NextResponse.json({ error: 'Ação inválida' }, { status: 400 })
  const ended = await revokeOtherSessions(me.userId, me.sid, 'others')
  return NextResponse.json({ ok: true, ended }, { headers: NO_STORE })
}
