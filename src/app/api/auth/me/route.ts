import { NextRequest, NextResponse } from 'next/server'
import { getUserById } from '@/lib/auth'
import { authenticateRequest } from '@/lib/sessions'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const session = await authenticateRequest(req)
  if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const user = await getUserById(session.user.id)
  if (!user) return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })

  return NextResponse.json({ user })
}
