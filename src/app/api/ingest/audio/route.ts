import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'
import { chunkText } from '@/lib/chunker'
import { embedTextsOrEmpty } from '@/lib/embeddings'
import { saveFragments } from '@/lib/knowledge'
import { generateTopics } from '@/lib/tagger'
import { getAiEnv } from '@/lib/aiSettings'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 120

// Whisper aceita até 25 MB
const MAX_BYTES = 25 * 1024 * 1024

const SUPPORTED = ['mp3', 'mp4', 'm4a', 'wav', 'webm', 'ogg', 'flac']

export async function POST(req: NextRequest) {
  try {
    const userId = req.headers.get('x-user-id') ?? ''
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

    const apiKey = (await getAiEnv()).OPENAI_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: 'Chave da OpenAI não configurada (necessária para transcrever áudio)' }, { status: 503 })
    }

    const client = new OpenAI({ apiKey })

    // Converter File para objeto compatível com OpenAI SDK
    const buffer = Buffer.from(await file.arrayBuffer())
    const blob = new Blob([buffer], { type: file.type || `audio/${ext}` })
    const audioFile = new File([blob], file.name, { type: blob.type })

    const transcription = await client.audio.transcriptions.create({
      model: 'whisper-1',
      file: audioFile,
      language: 'pt',
      response_format: 'text',
    })

    const text = (transcription as unknown as string).trim()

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
