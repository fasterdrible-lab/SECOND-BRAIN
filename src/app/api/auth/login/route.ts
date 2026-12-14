import { NextRequest, NextResponse } from 'next/server'
import { getUserByEmail, verifyPassword, signJWT, isJwtConfigured } from '@/lib/auth'

export const runtime = 'nodejs'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(req: NextRequest) {
  try {
    if (!isJwtConfigured()) {
      return NextResponse.json({ error: 'Autenticação indisponível. Avise o administrador.' }, { status: 500 })
    }
    const body = await req.json() as { email?: string; password?: string }
    const { email, password } = body

    if (!email?.trim() || !EMAIL_RE.test(email.trim())) {
      return NextResponse.json({ error: 'E-mail inválido' }, { status: 400 })
    }
    if (!password) {
      return NextResponse.json({ error: 'Senha obrigatória' }, { status: 400 })
    }

    const user = await getUserByEmail(email.trim())
    if (!user) {
      return NextResponse.json({ error: 'E-mail ou senha incorretos' }, { status: 401 })
    }

    const valid = await verifyPassword(password, user.passwordHash)
    if (!valid) {
      return NextResponse.json({ error: 'E-mail ou senha incorretos' }, { status: 401 })
    }

    if (user.status === 'pending') {
      return NextResponse.json({ error: 'Cadastro aguardando liberacao do administrador' }, { status: 403 })
    }
    if (user.status === 'disabled') {
      return NextResponse.json({ error: 'Usuario desativado. Fale com o administrador.' }, { status: 403 })
    }

    const token = await signJWT({ sub: user.id, email: user.email, name: user.name, plan: user.plan, role: user.role })

    const res = NextResponse.json({
      ok: true,
      user: { id: user.id, name: user.name, email: user.email, plan: user.plan, role: user.role, status: user.status },
    })
    res.cookies.set('sb_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    })
    return res
  } catch (err) {
    // Detalhe só no log do servidor; o cliente recebe mensagem genérica.
    console.error('[auth/login]', err)
    return NextResponse.json({ error: 'Erro interno ao entrar. Tente novamente.' }, { status: 500 })
  }
}
