import { NextRequest, NextResponse } from 'next/server'
import { getUserByEmail, verifyPassword, isJwtConfigured } from '@/lib/auth'
import { clientIp } from '@/lib/clientIp'
import { LIMITS } from '@/lib/limits'
import { isRateLimited, rateLimitResponse, recordHit, resetRateLimit, retryAfterSeconds } from '@/lib/rateLimit'
import { logError } from '@/lib/safeLog'
import { startSession } from '@/lib/sessions'

export const runtime = 'nodejs'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const WRONG = 'E-mail ou senha incorretos'
const TOO_MANY = 'Muitas tentativas de login. Aguarde alguns minutos e tente de novo.'
// Hash de uma senha qualquer: e-mail inexistente custa o mesmo tempo que senha errada
// (não dá para descobrir quem tem conta medindo o tempo da resposta).
const DUMMY_HASH = '00112233445566778899aabbccddeeff:' + '0'.repeat(64)

export async function POST(req: NextRequest) {
  try {
    if (!isJwtConfigured()) {
      return NextResponse.json({ error: 'Autenticação indisponível. Avise o administrador.' }, { status: 500 })
    }
    let body: { email?: unknown; password?: unknown; remember?: unknown }
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }
    const email = typeof body.email === 'string' ? body.email.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'E-mail inválido' }, { status: 400 })
    }
    if (!password) {
      return NextResponse.json({ error: 'Senha obrigatória' }, { status: 400 })
    }

    const ipKey = `login-ip:${clientIp(req.headers)}`
    const emailKey = `login-email:${email.toLowerCase()}`
    const { loginFailuresPerIp: perIp, loginFailuresPerEmail: perEmail } = LIMITS
    if (isRateLimited(ipKey, perIp.max, perIp.windowMs)) {
      return rateLimitResponse(retryAfterSeconds(ipKey, perIp.max, perIp.windowMs), TOO_MANY)
    }
    if (isRateLimited(emailKey, perEmail.max, perEmail.windowMs)) {
      return rateLimitResponse(retryAfterSeconds(emailKey, perEmail.max, perEmail.windowMs), TOO_MANY)
    }

    const user = await getUserByEmail(email)
    const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH)
    if (!user || !valid) {
      recordHit(ipKey, perIp.windowMs)
      recordHit(emailKey, perEmail.windowMs)
      return NextResponse.json({ error: WRONG }, { status: 401 })
    }
    resetRateLimit(emailKey)

    if (user.status === 'pending') {
      return NextResponse.json({ error: 'Cadastro aguardando liberacao do administrador' }, { status: 403 })
    }
    if (user.status === 'disabled') {
      return NextResponse.json({ error: 'Usuario desativado. Fale com o administrador.' }, { status: 403 })
    }

    const res = NextResponse.json({
      ok: true,
      user: { id: user.id, name: user.name, email: user.email, plan: user.plan, role: user.role, status: user.status },
    })
    // Só "remember: false" explícito encurta a sessão; quem não manda o campo segue como antes.
    await startSession(req, res, user, body.remember !== false)
    return res
  } catch (err) {
    // Só tipo e mensagem mascarada no log (o erro do mysql2 traz a consulta com o e-mail).
    logError('auth/login', err)
    return NextResponse.json({ error: 'Erro interno ao entrar. Tente novamente.' }, { status: 500 })
  }
}
