import { NextRequest, NextResponse } from 'next/server'
import { verifyJWT, updateUserName, updateUserPassword, verifyPassword, getUserById, signJWT } from '@/lib/auth'

export const runtime = 'nodejs'

export async function PATCH(req: NextRequest) {
  const token = req.cookies.get('sb_session')?.value
  if (!token) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const payload = await verifyJWT(token)
  if (!payload) return NextResponse.json({ error: 'Sessão inválida' }, { status: 401 })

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
    await updateUserName(payload.sub, name)
  }

  if (body.newPassword !== undefined) {
    if (!body.currentPassword) {
      return NextResponse.json({ error: 'Senha atual obrigatória' }, { status: 400 })
    }
    if (body.newPassword.length < 8) {
      return NextResponse.json({ error: 'Nova senha deve ter pelo menos 8 caracteres' }, { status: 400 })
    }

    const user = await getUserById(payload.sub)
    if (!user) return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })

    // Need password_hash — re-fetch with hash
    const { getUserByEmail } = await import('@/lib/auth')
    const full = await getUserByEmail(user.email)
    if (!full) return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })

    const valid = await verifyPassword(body.currentPassword, full.passwordHash)
    if (!valid) return NextResponse.json({ error: 'Senha atual incorreta' }, { status: 401 })

    await updateUserPassword(payload.sub, body.newPassword)
  }

  // Re-fetch updated user and re-issue token
  const updated = await getUserById(payload.sub)
  if (!updated) return NextResponse.json({ error: 'Erro ao atualizar' }, { status: 500 })

  const newToken = await signJWT({ sub: updated.id, email: updated.email, name: updated.name, plan: updated.plan, role: updated.role })

  const res = NextResponse.json({ ok: true, user: updated })
  res.cookies.set('sb_session', newToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  })
  return res
}
