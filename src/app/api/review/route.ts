import { NextRequest, NextResponse } from 'next/server'
import { requestUserId, unauthenticated } from '@/lib/requestUser'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { listReviewTopics, recordReview, topicCounts, topicKey } from '@/lib/review'
import { logError } from '@/lib/safeLog'

// Revisão: GET lista os temas com o estado de cada um; POST grava o resultado ("lembrei" ou não).
export const runtime = 'nodejs'
const NO_STORE = { 'cache-control': 'no-store' }

export async function GET(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  try { return NextResponse.json({ topics: await listReviewTopics(userId) }, { headers: NO_STORE }) }
  catch (err) { logError('review', err); return NextResponse.json({ error: 'Erro ao carregar as revisões' }, { status: 500 }) }
}

export async function POST(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  if (!checkRateLimit(`review:${userId}`, 60, 60_000)) return rateLimitResponse()
  const body = await req.json().catch(() => null) as { topic?: unknown; remembered?: unknown } | null
  if (typeof body?.topic !== 'string' || !body.topic.trim() || typeof body.remembered !== 'boolean') {
    return NextResponse.json({ error: 'Informe o tema e se você lembrou' }, { status: 400 })
  }
  const topic = topicKey(body.topic)
  try {
    if (!(await topicCounts(userId)).has(topic)) return NextResponse.json({ error: 'Esse tema não está na sua memória' }, { status: 404 })
    const r = await recordReview(userId, topic, body.remembered)
    return NextResponse.json({ topic, step: r.step, dueAt: r.dueAt.toISOString() }, { headers: NO_STORE })
  } catch (err) { logError('review', err); return NextResponse.json({ error: 'Erro ao gravar a revisão' }, { status: 500 }) }
}
