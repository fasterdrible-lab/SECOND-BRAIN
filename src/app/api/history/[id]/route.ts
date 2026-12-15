import { NextRequest, NextResponse } from 'next/server'
import { deleteConversation } from '@/lib/history'
import { notFound, requestUserId, unauthenticated } from '@/lib/requestUser'

export const runtime = 'nodejs'

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const { id } = await params
    if (!id) return NextResponse.json({ error: 'ID obrigatório' }, { status: 400 })
    // Conversa de outro usuário responde igual a uma inexistente.
    if (!(await deleteConversation(id, userId))) return notFound('Conversa')
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[history] falha ao apagar:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Erro ao apagar a conversa' }, { status: 500 })
  }
}
