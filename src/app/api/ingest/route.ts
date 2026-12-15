import { NextRequest, NextResponse } from 'next/server'
import { requestUserId, unauthenticated } from '@/lib/requestUser'
import { chunkText } from '@/lib/chunker'
import { embedTextsOrEmpty } from '@/lib/embeddings'
import { saveFragments } from '@/lib/knowledge'
import { generateTopics } from '@/lib/tagger'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  try {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()

  if (!checkRateLimit(`ingest:${userId}`, 20, 60_000)) {
    return rateLimitResponse()
  }
  const body = await req.json() as { text?: string; source?: string; sourceType?: Fragment['sourceType'] }
  const { text, source, sourceType } = body

  if (!text?.trim()) {
    return NextResponse.json({ error: 'Texto vazio' }, { status: 400 })
  }

  const chunks = chunkText(text)
  if (chunks.length === 0) {
    return NextResponse.json({ error: 'Texto muito curto para aprender' }, { status: 400 })
  }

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
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[ingest]', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
