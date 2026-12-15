import { NextRequest, NextResponse } from 'next/server'
import { isJwtConfigured } from '@/lib/auth'
import { getRegistrationMode, registerAccount } from '@/lib/registration'
import { startSession } from '@/lib/sessions'
import { clientIp } from '@/lib/clientIp'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'
import { logError } from '@/lib/safeLog'

export const runtime = 'nodejs'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PENDING_MESSAGE = 'Cadastro enviado. Aguarde um administrador permitir seu usuário.'

/** Público: a tela de cadastro pergunta se ele está aberto (não revela mais nada). */
export async function GET() {
  try {
    const { mode } = await getRegistrationMode()
    return NextResponse.json({ open: mode === 'open' }, { headers: { 'cache-control': 'no-store' } })
  } catch (err) {
    logError('auth/register', err, 'status:')
    return NextResponse.json({ error: 'Indisponível' }, { status: 503 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { max, windowMs } = LIMITS.registerPerIp
    const limited = limitOrNull(`register-ip:${clientIp(req.headers)}`, max, windowMs, 'Muitas tentativas de cadastro. Tente de novo mais tarde.')
    if (limited) return limited
    if (!isJwtConfigured()) {
      return NextResponse.json({ error: 'Autenticação indisponível. Avise o administrador.' }, { status: 500 })
    }
    let body: { name?: unknown; email?: unknown; password?: unknown }
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }
    // Só nome, e-mail e senha são lidos: papel, status e plano enviados pelo cliente são ignorados.
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const email = typeof body.email === 'string' ? body.email.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''

    if (name.length < 2) {
      return NextResponse.json({ error: 'Nome deve ter pelo menos 2 caracteres' }, { status: 400 })
    }
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'E-mail inválido' }, { status: 400 })
    }
    if (password.length < 8) {
      return NextResponse.json({ error: 'Senha deve ter pelo menos 8 caracteres' }, { status: 400 })
    }

    const result = await registerAccount(name, email, password)
    switch (result.kind) {
      case 'admin': {
        const { user } = result
        const res = NextResponse.json({
          ok: true,
          user: { id: user.id, name: user.name, email: user.email, plan: user.plan, role: user.role, status: user.status },
        })
        await startSession(req, res, user)
        return res
      }
      case 'pending':
      case 'duplicate':
        // Mesma resposta para e-mail já cadastrado: não revela quem tem conta.
        return NextResponse.json({ ok: true, pending: true, message: PENDING_MESSAGE })
      case 'closed':
        return NextResponse.json({ error: 'O cadastro de novos usuários está fechado. Fale com o administrador.' }, { status: 403 })
      case 'no-admin':
        return NextResponse.json({ error: 'Esta instalação ainda não tem administrador. O responsável precisa configurar o servidor.' }, { status: 403 })
      case 'busy':
        return NextResponse.json({ error: 'Muitos cadastros ao mesmo tempo. Tente de novo em instantes.' }, { status: 503 })
    }
  } catch (err) {
    // Detalhe só no log; o cliente nunca recebe mensagem interna do banco.
    logError('auth/register', err)
    return NextResponse.json({ error: 'Não foi possível concluir o cadastro. Tente novamente.' }, { status: 500 })
  }
}
