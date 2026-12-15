import { NextRequest, NextResponse } from 'next/server'
import { readHistory, clearHistory } from '@/lib/history'
import { requestUserId, unauthenticated } from '@/lib/requestUser'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const conversations = await readHistory(userId)
    return NextResponse.json({ conversations, total: conversations.length })
  } catch (err) {
    console.error('[history] falha ao ler:', err instanceof Error ? err.message : err)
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
    console.error('[history] falha ao limpar:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Erro ao limpar o histórico' }, { status: 500 })
  }
}
