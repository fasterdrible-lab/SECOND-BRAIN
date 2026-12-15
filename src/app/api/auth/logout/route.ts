import { NextRequest, NextResponse } from 'next/server'
import { verifyJWT } from '@/lib/jwt'
import { clearSessionCookie, revokeSession, SESSION_COOKIE } from '@/lib/sessions'

export const runtime = 'nodejs'

/** Encerra a sessão atual no servidor (o token deixa de valer mesmo se alguém tiver copiado). */
export async function POST(req: NextRequest) {
  const payload = await verifyJWT(req.cookies.get(SESSION_COOKIE)?.value)
  if (payload) {
    try {
      await revokeSession(payload.sid, payload.sub, 'logout')
    } catch (err) {
      console.error('[auth/logout] falha ao revogar sessão:', err instanceof Error ? err.message : err)
      const res = NextResponse.json({ error: 'Não foi possível encerrar a sessão no servidor. Tente de novo.' }, { status: 503 })
      clearSessionCookie(res)
      return res
    }
  }
  const res = NextResponse.json({ ok: true })
  clearSessionCookie(res)
  return res
}
