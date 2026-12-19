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
import { getAiEnv } from '@/lib/aiSettings'
import { chooseTranscriber, transcribe, TranscriptionError } from '@/lib/transcription'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 120

// Whisper (Groq e OpenAI) aceita até 25 MB
// O nginx aceita no máximo 20 MB por requisição e o proxy do Next guarda até 20 MB
// (proxyClientMaxBodySize em next.config.ts). Acima disso o áudio chegaria cortado.
const MAX_BYTES = 19 * 1024 * 1024

function tooBig(bytes: number) {
  return NextResponse.json(
    { error: `Arquivo muito grande. Máximo: 19 MB (enviado: ${(bytes / 1024 / 1024).toFixed(1)} MB)` },
    { status: 413 },
  )
}

const SUPPORTED = ['mp3', 'mp4', 'm4a', 'wav', 'webm', 'ogg', 'flac']

// Importação longa não vira 504 no nginx (ver src/lib/keepAlive.ts).
export function POST(req: NextRequest) {
  return withKeepAlive(importar(req))
}

async function importar(req: NextRequest): Promise<Response> {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const limited = limitOrNull(`audio:${userId}`, LIMITS.audioPerUser.max, LIMITS.audioPerUser.windowMs)
    if (limited) return limited

    // Recusa cedo pelo cabeçalho, antes de ler o corpo para a memória.
    const declared = Number(req.headers.get('content-length'))
    if (Number.isFinite(declared) && declared > MAX_BYTES + 64 * 1024) return tooBig(declared)

    const formData = await req.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 400 })
    }

    const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
    if (!SUPPORTED.includes(ext)) {
      return NextResponse.json(
        { error: `Formato não suportado. Use: ${SUPPORTED.join(', ')}` },
        { status: 400 },
      )
    }

    if (file.size > MAX_BYTES) return tooBig(file.size)

    const transcriber = chooseTranscriber(await getAiEnv())
    if (!transcriber) {
      return NextResponse.json({ error: 'Nenhuma chave para transcrever áudio. Cadastre a da Groq (ou da OpenAI) em Config → Chaves de API.' }, { status: 503 })
    }

    // Memória já cheia: recusa antes de gastar busca/transcrição.
    const full = await fragmentRoomOrNull(userId, 1)
    if (full) return full

    const quota = await consumeQuota(userId, 'audio', requestUserRole(req))
    if (!quota.ok) return quotaExceededResponse('audio', quota.limit)

    const audioFile = new File([await file.arrayBuffer()], file.name, { type: file.type || `audio/${ext}` })
    let text: string
    try {
      text = await transcribe(transcriber, audioFile)
    } catch (err) {
      if (err instanceof TranscriptionError) {
        logError('ingest/audio', err)
        return NextResponse.json({ error: err.message }, { status: err.status })
      }
      throw err
    }

    if (!text || text.length < 50) {
      return NextResponse.json({ error: 'Transcrição muito curta ou vazia' }, { status: 422 })
    }

    const source = file.name
    const chunks = chunkText(text)

    if (chunks.length === 0) {
      return NextResponse.json({ error: 'Conteúdo insuficiente após transcrição' }, { status: 400 })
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
      sourceType: 'voice',
      embedding: emb.vectors[i] ?? [],
      embeddingModel: emb.model,
      createdAt: new Date().toISOString(),
      topics,
    }))

    await saveFragments(fragments, userId)

    return NextResponse.json({
      saved: fragments.length,
      fileName: file.name,
      topics,
      chars: text.length,
    })
  } catch (err) {
    const overLimit = fragmentLimitErrorResponse(err)
    if (overLimit) return overLimit
    logError('ingest/audio', err)
    return NextResponse.json({ error: 'Erro ao processar o áudio. Tente novamente.' }, { status: 500 })
  }
}
