import { NextRequest, NextResponse } from 'next/server'
import { withKeepAlive } from '@/lib/keepAlive'
import { requestUserId, requestUserRole, unauthenticated } from '@/lib/requestUser'
import { chunkText } from '@/lib/chunker'
import { embedTextsOrEmpty } from '@/lib/embeddings'
import { saveFragments } from '@/lib/knowledge'
import { generateTopics } from '@/lib/tagger'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'
import { consumeQuota, quotaExceededResponse } from '@/lib/usageQuota'
import { logError } from '@/lib/safeLog'
import { fragmentLimitErrorResponse, fragmentRoomOrNull } from '@/lib/planLimits'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 60

// Importação longa não vira 504 no nginx (ver src/lib/keepAlive.ts).
export function POST(req: NextRequest) {
  return withKeepAlive(importar(req))
}

async function importar(req: NextRequest): Promise<Response> {
  try {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()

  const limited = limitOrNull(`ingest:${userId}`, LIMITS.ingestPerUser.max, LIMITS.ingestPerUser.windowMs)
  if (limited) return limited
  const body = await req.json() as { text?: string; source?: string; sourceType?: Fragment['sourceType'] }
  const { text, source, sourceType } = body

  if (!text?.trim()) {
    return NextResponse.json({ error: 'Texto vazio' }, { status: 400 })
  }

  const chunks = chunkText(text)
  if (chunks.length === 0) {
    return NextResponse.json({ error: 'Texto muito curto para aprender' }, { status: 400 })
  }

  const full = await fragmentRoomOrNull(userId, chunks.length)
  if (full) return full

  const quota = await consumeQuota(userId, 'import', requestUserRole(req))
  if (!quota.ok) return quotaExceededResponse('import', quota.limit)

  const [emb, topics] = await Promise.all([
    embedTextsOrEmpty(chunks),
    generateTopics(chunks[0]),
  ])

  const fragments: Fragment[] = chunks.map((chunk, i) => ({
    id: crypto.randomUUID(),
    text: chunk,
    source: source || 'anotação manual',
    sourceType: sourceType || 'text',
    embedding: emb.vectors[i] ?? [],
    embeddingModel: emb.model,
    createdAt: new Date().toISOString(),
    topics,
  }))

  await saveFragments(fragments, userId)

  return NextResponse.json({ saved: fragments.length, topics })
  } catch (err) {
    const overLimit = fragmentLimitErrorResponse(err)
    if (overLimit) return overLimit
    logError('ingest', err)
    return NextResponse.json({ error: 'Erro ao salvar. Tente novamente.' }, { status: 500 })
  }
}
