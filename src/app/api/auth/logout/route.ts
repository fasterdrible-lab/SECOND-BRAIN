import { NextRequest, NextResponse } from 'next/server'
import { verifyJWT } from '@/lib/jwt'
import { clearSessionCookie, revokeSession, SESSION_COOKIE } from '@/lib/sessions'
import { logError } from '@/lib/safeLog'

export const runtime = 'nodejs'

/** Encerra a sessão atual no servidor (o token deixa de valer mesmo se alguém tiver copiado). */
export async function POST(req: NextRequest) {
  const payload = await verifyJWT(req.cookies.get(SESSION_COOKIE)?.value)
  if (payload) {
    try {
      await revokeSession(payload.sid, payload.sub, 'logout')
    } catch (err) {
      logError('auth/logout', err, 'falha ao revogar sessão:')
      const res = NextResponse.json({ error: 'Não foi possível encerrar a sessão no servidor. Tente de novo.' }, { status: 503 })
      clearSessionCookie(res)
      return res
    }
  }
  const res = NextResponse.json({ ok: true })
  clearSessionCookie(res)
  return res
}
