import { NextRequest, NextResponse } from 'next/server'
import { clearSessionCookie, revokeSession } from '@/lib/sessions'

export const runtime = 'nodejs'

/** Encerra uma sessão do próprio usuário. Se for a atual, também apaga o cookie (logout). */
export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = req.headers.get('x-user-id')
  const currentSid = req.headers.get('x-session-id')
  if (!userId || !currentSid) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const { id } = await context.params
  // Sessão de outro usuário ou inexistente: mesma resposta (não revela ids alheios).
  if (!(await revokeSession(id, userId, 'user'))) {
    return NextResponse.json({ error: 'Sessão não encontrada' }, { status: 404 })
  }
  const res = NextResponse.json({ ok: true, current: id === currentSid })
  if (id === currentSid) clearSessionCookie(res)
  return res
}
