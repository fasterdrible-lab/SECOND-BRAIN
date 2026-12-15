import { NextRequest, NextResponse } from 'next/server'
import { countActiveAdmins, deleteUser, getUserById, updateUserAccess, updateUserPassword } from '@/lib/auth'
import { requireAdmin } from '@/lib/adminGuard'
import { revokeAllSessions, revokeOtherSessions } from '@/lib/sessions'

export const runtime = 'nodejs'

const ROLES = new Set(['admin', 'user'])
const STATUSES = new Set(['pending', 'active', 'disabled'])
const PLANS = new Set(['free', 'pro'])

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Acesso restrito a administradores' }, { status: 403 })

  const { id } = await context.params
  const target = await getUserById(id)
  if (!target) return NextResponse.json({ error: 'Usuario nao encontrado' }, { status: 404 })

  const body = await req.json() as {
    role?: string
    status?: string
    plan?: string
    password?: string
    revokeSessions?: boolean
  }

  if (id === admin.id && body.status && body.status !== 'active') {
    return NextResponse.json({ error: 'Administrador nao pode desativar a propria conta' }, { status: 400 })
  }
  if (id === admin.id && body.revokeSessions) {
    return NextResponse.json({ error: 'Use "Encerrar outras sessões" para as suas próprias sessões' }, { status: 400 })
  }
  if (id === admin.id && body.role && body.role !== 'admin') {
    return NextResponse.json({ error: 'Administrador nao pode remover o proprio acesso admin' }, { status: 400 })
  }

  if (body.role && !ROLES.has(body.role)) return NextResponse.json({ error: 'Perfil invalido' }, { status: 400 })
  if (body.status && !STATUSES.has(body.status)) return NextResponse.json({ error: 'Status invalido' }, { status: 400 })
  if (body.plan && !PLANS.has(body.plan)) return NextResponse.json({ error: 'Plano invalido' }, { status: 400 })

  if (body.password !== undefined) {
    if (body.password.length < 8) return NextResponse.json({ error: 'Senha deve ter pelo menos 8 caracteres' }, { status: 400 })
    await updateUserPassword(id, body.password)
  }

  await updateUserAccess(id, {
    role: body.role as 'admin' | 'user' | undefined,
    status: body.status as 'pending' | 'active' | 'disabled' | undefined,
    plan: body.plan as 'free' | 'pro' | undefined,
  })

  // Senha redefinida, conta sem acesso ou pedido explícito: todas as sessões do usuário caem já.
  let sessionsEnded = 0
  if (body.password !== undefined) {
    const currentSid = req.headers.get('x-session-id')
    // A própria senha: mantém a sessão de quem está redefinindo, encerra as outras.
    sessionsEnded += id === admin.id && currentSid
      ? await revokeOtherSessions(id, currentSid, 'password_change')
      : await revokeAllSessions(id, 'admin_password_reset')
  }
  if (body.status && body.status !== 'active') {
    sessionsEnded += await revokeAllSessions(id, 'admin_disabled')
  }
  if (body.revokeSessions === true) {
    sessionsEnded += await revokeAllSessions(id, 'admin_revoke')
  }

  const updated = await getUserById(id)
  return NextResponse.json({ ok: true, user: updated, sessionsEnded })
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Acesso restrito a administradores' }, { status: 403 })

  const { id } = await context.params
  const target = await getUserById(id)
  if (!target) return NextResponse.json({ error: 'Usuario nao encontrado' }, { status: 404 })

  if (id === admin.id) {
    return NextResponse.json({ error: 'Administrador nao pode excluir a propria conta' }, { status: 400 })
  }

  if (target.role === 'admin') {
    const activeAdmins = await countActiveAdmins()
    if (activeAdmins <= 1) {
      return NextResponse.json({ error: 'Nao e possivel excluir o ultimo administrador ativo' }, { status: 400 })
    }
  }

  await deleteUser(id)
  return NextResponse.json({ ok: true })
}
