import { NextRequest, NextResponse } from 'next/server'
import { getUserByEmail, getUserById, updateUserName, updateUserPassword, verifyPassword } from '@/lib/auth'
import { authenticateRequest, refreshSessionCookie, revokeOtherSessions } from '@/lib/sessions'
import { LIMITS } from '@/lib/limits'
import { isRateLimited, rateLimitResponse, recordHit, resetRateLimit, retryAfterSeconds } from '@/lib/rateLimit'

export const runtime = 'nodejs'

export async function PATCH(req: NextRequest) {
  const session = await authenticateRequest(req)
  if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const userId = session.user.id

  const body = await req.json() as {
    name?: string
    currentPassword?: string
    newPassword?: string
  }

  if (body.name !== undefined) {
    const name = body.name.trim()
    if (name.length < 2) {
      return NextResponse.json({ error: 'Nome deve ter pelo menos 2 caracteres' }, { status: 400 })
    }
    await updateUserName(userId, name)
  }

  let otherSessionsEnded = 0
  if (body.newPassword !== undefined) {
    if (!body.currentPassword) {
      return NextResponse.json({ error: 'Senha atual obrigatória' }, { status: 400 })
    }
    if (body.newPassword.length < 8) {
      return NextResponse.json({ error: 'Nova senha deve ter pelo menos 8 caracteres' }, { status: 400 })
    }

    const full = await getUserByEmail(session.user.email)
    if (!full || full.id !== userId) return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })

    const key = `password-fail:${userId}`
    const { max, windowMs } = LIMITS.passwordFailuresPerUser
    if (isRateLimited(key, max, windowMs)) {
      return rateLimitResponse(retryAfterSeconds(key, max, windowMs), 'Muitas tentativas com a senha atual errada. Aguarde alguns minutos.')
    }
    const valid = await verifyPassword(body.currentPassword, full.passwordHash)
    if (!valid) {
      recordHit(key, windowMs)
      return NextResponse.json({ error: 'Senha atual incorreta' }, { status: 401 })
    }
    resetRateLimit(key)

    await updateUserPassword(userId, body.newPassword)
    // Senha nova: todas as outras sessões (outros aparelhos) deixam de valer; esta continua.
    otherSessionsEnded = await revokeOtherSessions(userId, session.sid, 'password_change')
  }

  const updated = await getUserById(userId)
  if (!updated) return NextResponse.json({ error: 'Erro ao atualizar' }, { status: 500 })

  const res = NextResponse.json({ ok: true, user: updated, otherSessionsEnded })
  await refreshSessionCookie(res, session.sid, updated)
  return res
}
