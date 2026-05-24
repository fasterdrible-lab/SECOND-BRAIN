import { NextRequest, NextResponse } from 'next/server'
import { YoutubeTranscript } from 'youtube-transcript'
import { chunkText } from '@/lib/chunker'
import { embedTextsOrEmpty } from '@/lib/embeddings'
import { saveFragments } from '@/lib/knowledge'
import { generateTopics } from '@/lib/tagger'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 60

function extractVideoId(input: string): string | null {
  try {
    const url = new URL(input)
    if (url.hostname === 'youtu.be') return url.pathname.slice(1).split('?')[0]
    if (url.hostname.includes('youtube.com')) return url.searchParams.get('v')
  } catch {
    // bare ID
    if (/^[a-zA-Z0-9_-]{11}$/.test(input.trim())) return input.trim()
  }
  return null
}

export async function POST(req: NextRequest) {
  try {
    const userId = req.headers.get('x-user-id') ?? ''
    const body = await req.json() as { url?: string }
    const { url } = body

    if (!url?.trim()) {
      return NextResponse.json({ error: 'URL vazia' }, { status: 400 })
    }

    const videoId = extractVideoId(url.trim())
    if (!videoId) {
      return NextResponse.json({ error: 'URL do YouTube inválida' }, { status: 400 })
    }

    let segments: { text: string }[]
    try {
      segments = await YoutubeTranscript.fetchTranscript(videoId, { lang: 'pt' })
        .catch(() => YoutubeTranscript.fetchTranscript(videoId))
    } catch {
      return NextResponse.json(
        { error: 'Não foi possível obter a transcrição. O vídeo pode não ter legendas automáticas.' },
        { status: 422 },
      )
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

    const [embeddings, topics] = await Promise.all([
      embedTextsOrEmpty(chunks),
      generateTopics(chunks[0]),
    ])

    const fragments: Fragment[] = chunks.map((chunk, i) => ({
      id: crypto.randomUUID(),
      text: chunk,
      source,
      sourceType: 'url',
      embedding: embeddings[i],
      createdAt: new Date().toISOString(),
      topics,
    }))

    await saveFragments(fragments, userId)

    return NextResponse.json({ saved: fragments.length, videoId, topics })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[ingest/youtube]', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
