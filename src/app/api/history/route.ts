import { NextRequest, NextResponse } from 'next/server'
import { readHistory, clearHistory } from '@/lib/history'
import { readAnswerMeta } from '@/lib/answerMeta'
import { requestUserId, unauthenticated } from '@/lib/requestUser'
import { logError } from '@/lib/safeLog'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const [list, meta] = await Promise.all([readHistory(userId), readAnswerMeta(userId)])
    const conversations = list.map((c) => ({ ...c, rating: meta.get(c.id)?.rating ?? null, favorite: meta.get(c.id)?.favorite ?? false, sources: meta.get(c.id)?.sources ?? null }))
    return NextResponse.json({ conversations, total: conversations.length })
  } catch (err) {
    logError('history', err, 'falha ao ler:')
    return NextResponse.json({ error: 'Erro ao carregar o histórico' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    await clearHistory(userId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    logError('history', err, 'falha ao limpar:')
    return NextResponse.json({ error: 'Erro ao limpar o histórico' }, { status: 500 })
  }
}
