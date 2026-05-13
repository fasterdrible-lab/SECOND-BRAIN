import { NextRequest, NextResponse } from 'next/server'
import { verifyJWT, getUserById } from '@/lib/auth'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const token = req.cookies.get('sb_session')?.value
  if (!token) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const payload = await verifyJWT(token)
  if (!payload) return NextResponse.json({ error: 'Sessão inválida' }, { status: 401 })

  const user = await getUserById(payload.sub)
  if (!user) return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })

  return NextResponse.json({ user })
}
