import { NextRequest, NextResponse } from 'next/server'
import { deleteConversation } from '@/lib/history'
import { rateAnswer } from '@/lib/answerMeta'
import { notFound, requestUserId, unauthenticated } from '@/lib/requestUser'
import { logError } from '@/lib/safeLog'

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
    logError('history', err, 'falha ao apagar:')
    return NextResponse.json({ error: 'Erro ao apagar a conversa' }, { status: 500 })
  }
}

/** Avalia a resposta: `{ rating: 1 }` útil, `{ rating: -1 }` não ajudou, `{ rating: null }` tira a avaliação. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const { id } = await params
    const body = await req.json().catch(() => null) as { rating?: unknown } | null
    const rating = body?.rating
    if (!body || !('rating' in body) || (rating !== 1 && rating !== -1 && rating !== null)) {
      return NextResponse.json({ error: 'Avaliação inválida.' }, { status: 400 })
    }
    const saved = await rateAnswer(id, userId, rating)
    if (saved === undefined) return notFound('Conversa')
    return NextResponse.json({ ok: true, rating: saved })
  } catch (err) {
    logError('history', err, 'falha ao avaliar:')
    return NextResponse.json({ error: 'Erro ao salvar a avaliação' }, { status: 500 })
  }
}
