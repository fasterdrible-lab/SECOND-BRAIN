import { NextRequest, NextResponse } from 'next/server'
import { requestUserId, unauthenticated } from '@/lib/requestUser'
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
const MAX_BYTES = 25 * 1024 * 1024

const SUPPORTED = ['mp3', 'mp4', 'm4a', 'wav', 'webm', 'ogg', 'flac']

export async function POST(req: NextRequest) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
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

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: `Arquivo muito grande. Máximo: 25 MB (enviado: ${(file.size / 1024 / 1024).toFixed(1)} MB)` },
        { status: 413 },
      )
    }

    const transcriber = chooseTranscriber(await getAiEnv())
    if (!transcriber) {
      return NextResponse.json({ error: 'Nenhuma chave para transcrever áudio. Cadastre a da Groq (ou da OpenAI) em Config → Chaves de API.' }, { status: 503 })
    }

    const audioFile = new File([await file.arrayBuffer()], file.name, { type: file.type || `audio/${ext}` })
    let text: string
    try {
      text = await transcribe(transcriber, audioFile)
    } catch (err) {
      if (err instanceof TranscriptionError) {
        console.error('[ingest/audio]', err.message)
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
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[ingest/audio]', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
