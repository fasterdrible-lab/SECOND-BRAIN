import { NextRequest, NextResponse } from 'next/server'
import { withKeepAlive } from '@/lib/keepAlive'
import { requestUserId, requestUserRole, unauthenticated } from '@/lib/requestUser'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'
import { consumeQuota, quotaExceededResponse } from '@/lib/usageQuota'
import { logError } from '@/lib/safeLog'
import { fragmentLimitErrorResponse, fragmentRoomOrNull } from '@/lib/planLimits'
import { chunkText } from '@/lib/chunker'
import { embedTextsOrEmpty } from '@/lib/embeddings'
import { saveFragments } from '@/lib/knowledge'
import { generateTopics } from '@/lib/tagger'
import { fetchYoutubeTranscript, TranscriptError, type TranscriptSegment } from '@/lib/youtubeTranscript'
import { getYoutubeProxy } from '@/lib/youtubeProxy'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 60

const LANGUAGES = ['pt', 'pt-BR', 'pt-PT', 'en']

function extractVideoId(input: string): string | null {
  try {
    const url = new URL(input)
    if (url.hostname === 'youtu.be') return url.pathname.slice(1).split('?')[0]
    if (url.hostname.includes('youtube.com')) return url.searchParams.get('v')
  } catch {
    if (/^[a-zA-Z0-9_-]{11}$/.test(input.trim())) return input.trim()
  }
  return null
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
    const body = await req.json() as { url?: string }
    const { url } = body

    if (!url?.trim()) {
      return NextResponse.json({ error: 'URL vazia' }, { status: 400 })
    }

    const videoId = extractVideoId(url.trim())
    if (!videoId) {
      return NextResponse.json({ error: 'URL do YouTube inválida' }, { status: 400 })
    }

    // Memória já cheia: recusa antes de gastar busca/transcrição.
    const full = await fragmentRoomOrNull(userId, 1)
    if (full) return full

    const quota = await consumeQuota(userId, 'import', requestUserRole(req))
    if (!quota.ok) return quotaExceededResponse('import', quota.limit)

    // Without a proxy, YouTube blocks most cloud/datacenter IPs; a direct request only works locally.
    // Login do painel do admin; sem ele, WEBSHARE_USER/WEBSHARE_PASS do .env.
    const proxy = await getYoutubeProxy()

    let segments: TranscriptSegment[]
    try {
      segments = await fetchYoutubeTranscript(videoId, { languages: LANGUAGES, proxy })
    } catch (err) {
      const code = err instanceof TranscriptError ? err.code : 'UNKNOWN'
      logError('ingest/youtube', err, `${code}:`)
      switch (code) {
        case 'NO_TRANSCRIPT': {
          const available = (err as TranscriptError).availableLanguages.join(', ')
          return NextResponse.json(
            {
              error: available
                ? `Este vídeo não tem legendas em português ou inglês. Idiomas disponíveis: ${available}.`
                : 'Este vídeo não tem legendas em português ou inglês.',
            },
            { status: 422 },
          )
        }
        case 'DISABLED':
          return NextResponse.json({ error: 'Este vídeo não tem legendas.' }, { status: 422 })
        case 'UNAVAILABLE':
          return NextResponse.json(
            { error: 'Vídeo indisponível (privado, removido ou com restrição de idade).' },
            { status: 422 },
          )
        case 'BLOCKED':
          return NextResponse.json(
            { error: 'O YouTube bloqueou a requisição. Tente novamente em alguns minutos.' },
            { status: 503 },
          )
        default:
          return NextResponse.json({ error: 'Erro ao obter transcrição. Tente novamente.' }, { status: 500 })
      }
    }

    if (!segments.length) {
      return NextResponse.json({ error: 'Transcrição vazia' }, { status: 422 })
    }

    const text = segments.map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim()
    const source = `youtube.com/watch?v=${videoId}`

    const chunks = chunkText(text)
    if (chunks.length === 0) {
      return NextResponse.json({ error: 'Transcrição muito curta' }, { status: 400 })
    }

    const noRoom = await fragmentRoomOrNull(userId, chunks.length)
    if (noRoom) return noRoom

    const [emb, topics] = await Promise.all([
      embedTextsOrEmpty(chunks),
      generateTopics(chunks[0]),
    ])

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

    return NextResponse.json({ saved: fragments.length, videoId, topics })
  } catch (err) {
    const overLimit = fragmentLimitErrorResponse(err)
    if (overLimit) return overLimit
    logError('ingest/youtube', err)
    return NextResponse.json({ error: 'Erro ao importar o vídeo. Tente novamente.' }, { status: 500 })
  }
}
