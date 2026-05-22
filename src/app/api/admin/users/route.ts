import { NextRequest, NextResponse } from 'next/server'
import { getUserById, listUsers } from '@/lib/auth'

export const runtime = 'nodejs'

async function requireAdmin(req: NextRequest) {
  const userId = req.headers.get('x-user-id')
  if (!userId) return null

  const user = await getUserById(userId)
  if (!user || user.role !== 'admin' || user.status !== 'active') return null

  return user
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Acesso restrito a administradores' }, { status: 403 })

  const users = await listUsers()
  return NextResponse.json({ users })
}
