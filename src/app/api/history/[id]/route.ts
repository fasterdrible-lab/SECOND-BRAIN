import { NextRequest, NextResponse } from 'next/server'
import { deleteConversation } from '@/lib/history'
import { setAnswerMeta } from '@/lib/answerMeta'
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

/** Avalia a resposta (`rating`: 1 útil, -1 não ajudou, null tira) e/ou marca a conversa como favorita (`favorite`). */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const { id } = await params
    const body = await req.json().catch(() => null) as { rating?: unknown; favorite?: unknown } | null
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Envie a avaliação ou a favorita.' }, { status: 400 })
    const change: Parameters<typeof setAnswerMeta>[2] = {}
    if ('rating' in body) {
      if (body.rating !== 1 && body.rating !== -1 && body.rating !== null) return NextResponse.json({ error: 'Avaliação inválida.' }, { status: 400 })
      change.rating = body.rating
    }
    if ('favorite' in body) {
      if (typeof body.favorite !== 'boolean') return NextResponse.json({ error: 'Favorita deve ser verdadeiro ou falso.' }, { status: 400 })
      change.favorite = body.favorite
    }
    if (!('rating' in change) && !('favorite' in change)) return NextResponse.json({ error: 'Envie a avaliação ou a favorita.' }, { status: 400 })
    const saved = await setAnswerMeta(id, userId, change)
    if (!saved) return notFound('Conversa')
    return NextResponse.json({ ok: true, ...saved })
  } catch (err) {
    logError('history', err, 'falha ao marcar:')
    return NextResponse.json({ error: 'Erro ao salvar' }, { status: 500 })
  }
}
