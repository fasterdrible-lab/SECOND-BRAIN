import { NextRequest, NextResponse } from 'next/server'
import { withKeepAlive } from '@/lib/keepAlive'
import { requestUserId, requestUserRole, unauthenticated } from '@/lib/requestUser'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'
import { consumeQuota, quotaExceededResponse } from '@/lib/usageQuota'
import { logError } from '@/lib/safeLog'
import { fragmentLimitErrorResponse, fragmentRoomOrNull } from '@/lib/planLimits'
import { JSDOM } from 'jsdom'
import { Readability } from '@mozilla/readability'
import { chunkText } from '@/lib/chunker'
import { embedTextsOrEmpty } from '@/lib/embeddings'
import { saveFragments } from '@/lib/knowledge'
import { generateTopics } from '@/lib/tagger'
import { safeFetchText, SafeFetchError, type SafeFetchErrorCode } from '@/lib/safeFetch'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 60

const STATUS: Record<SafeFetchErrorCode, number> = {
  INVALID_URL: 400, PROTOCOL: 400, PORT: 400, CREDENTIALS: 400, BLOCKED_ADDRESS: 400,
  DNS: 422, TOO_MANY_REDIRECTS: 422, HTTP: 422, CONTENT_TYPE: 415, TOO_LARGE: 413,
  TIMEOUT: 504, NETWORK: 502,
}

// Importação longa não vira 504 no nginx (ver src/lib/keepAlive.ts).
export function POST(req: NextRequest) {
  return withKeepAlive(importar(req))
}

async function importar(req: NextRequest): Promise<Response> {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const limited = limitOrNull(`import:${userId}`, LIMITS.importPerUser.max, LIMITS.importPerUser.windowMs)
    if (limited) return limited
    let body: { url?: unknown }
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }
    const url = typeof body.url === 'string' ? body.url.trim() : ''
    if (!url) {
      return NextResponse.json({ error: 'URL vazia' }, { status: 400 })
    }

    // Memória já cheia: recusa antes de gastar busca/transcrição.
    const full = await fragmentRoomOrNull(userId, 1)
    if (full) return full

    const quota = await consumeQuota(userId, 'import', requestUserRole(req))
    if (!quota.ok) return quotaExceededResponse('import', quota.limit)

    // Busca protegida contra SSRF: só endereços públicos, redirecionamentos validados, timeout e limite de tamanho.
    let html: string
    let finalUrl: string
    try {
      const page = await safeFetchText(url)
      html = page.text
      finalUrl = page.url
    } catch (err) {
      if (err instanceof SafeFetchError) {
        console.warn('[ingest/url] recusado:', err.code)
        return NextResponse.json({ error: err.message }, { status: STATUS[err.code] })
      }
      throw err
    }
    const parsedUrl = new URL(finalUrl)

    // Parse readable content (JSDOM não baixa recursos nem executa scripts por padrão)
    const dom = new JSDOM(html, { url: finalUrl })
    const reader = new Readability(dom.window.document)
    const article = reader.parse()

    const text = article?.textContent?.trim() ?? ''
    const title = article?.title?.trim() ?? parsedUrl.hostname
    const source = title || finalUrl

    if (!text || text.length < 100) {
      return NextResponse.json(
        { error: 'Não foi possível extrair texto legível desta página' },
        { status: 422 },
      )
    }

    const chunks = chunkText(text)
    if (chunks.length === 0) {
      return NextResponse.json({ error: 'Conteúdo muito curto para aprender' }, { status: 400 })
    }

    const noRoom = await fragmentRoomOrNull(userId, chunks.length)
    if (noRoom) return noRoom

    // Generate topics from first chunk (representative)
    const topics = await generateTopics(chunks[0])

    const emb = await embedTextsOrEmpty(chunks)

    const fragments: Fragment[] = chunks.map((chunk, i) => ({
      id: crypto.randomUUID(),
      text: chunk,
      source,
      sourceType: 'url',
      embedding: emb.vectors[i] ?? [],
      embeddingModel: emb.model,
      createdAt: new Date().toISOString(),
      topics,
    }))

    await saveFragments(fragments, userId)

    return NextResponse.json({ saved: fragments.length, title, topics })
  } catch (err) {
    const overLimit = fragmentLimitErrorResponse(err)
    if (overLimit) return overLimit
    logError('ingest/url', err)
    return NextResponse.json({ error: 'Erro ao importar a página. Tente novamente.' }, { status: 500 })
  }
}
