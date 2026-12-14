import { NextRequest, NextResponse } from 'next/server'
import { createUser, signJWT, countUsers, isJwtConfigured } from '@/lib/auth'

export const runtime = 'nodejs'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(req: NextRequest) {
  try {
    if (!isJwtConfigured()) {
      return NextResponse.json({ error: 'Autenticação indisponível. Avise o administrador.' }, { status: 500 })
    }
    const body = await req.json() as { name?: string; email?: string; password?: string }
    const { name, email, password } = body

    if (!name?.trim() || name.trim().length < 2) {
      return NextResponse.json({ error: 'Nome deve ter pelo menos 2 caracteres' }, { status: 400 })
    }
    if (!email?.trim() || !EMAIL_RE.test(email.trim())) {
      return NextResponse.json({ error: 'E-mail inválido' }, { status: 400 })
    }
    if (!password || password.length < 8) {
      return NextResponse.json({ error: 'Senha deve ter pelo menos 8 caracteres' }, { status: 400 })
    }

    const isFirstUser = (await countUsers()) === 0

    const user = await createUser(name.trim(), email.trim(), password, {
      role: isFirstUser ? 'admin' : 'user',
      status: isFirstUser ? 'active' : 'pending',
      plan: isFirstUser ? 'pro' : 'free',
    })

    if (!isFirstUser) {
      return NextResponse.json({
        ok: true,
        pending: true,
        message: 'Cadastro enviado. Aguarde um administrador permitir seu usuario.',
      })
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
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
