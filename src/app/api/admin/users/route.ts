import { NextRequest, NextResponse } from 'next/server'
import { listUsers } from '@/lib/auth'
import { requireAdmin } from '@/lib/adminGuard'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Acesso restrito a administradores' }, { status: 403 })

  const users = await listUsers()
  return NextResponse.json({ users })
}
