import { NextRequest, NextResponse } from 'next/server'
import { JSDOM } from 'jsdom'
import { Readability } from '@mozilla/readability'
import { chunkText } from '@/lib/chunker'
import { embedTextsOrEmpty } from '@/lib/embeddings'
import { saveFragments } from '@/lib/knowledge'
import { generateTopics } from '@/lib/tagger'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  try {
    const userId = req.headers.get('x-user-id') ?? ''
    const body = await req.json() as { url?: string }
    const { url } = body

    if (!url?.trim()) {
      return NextResponse.json({ error: 'URL vazia' }, { status: 400 })
    }

    let parsedUrl: URL
    try {
      parsedUrl = new URL(url)
    } catch {
      return NextResponse.json({ error: 'URL inválida' }, { status: 400 })
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return NextResponse.json({ error: 'Apenas URLs http/https são permitidas' }, { status: 400 })
    }

    // Fetch the page
    let html: string
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SecondBrainBot/1.0)' },
        signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) {
        return NextResponse.json(
          { error: `Servidor retornou ${response.status} ao acessar a URL` },
          { status: 422 },
        )
      }
      html = await response.text()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return NextResponse.json({ error: `Erro ao acessar a URL: ${msg}` }, { status: 422 })
    }

    // Parse readable content
    const dom = new JSDOM(html, { url })
    const reader = new Readability(dom.window.document)
    const article = reader.parse()

    const text = article?.textContent?.trim() ?? ''
    const title = article?.title?.trim() ?? parsedUrl.hostname
    const source = title || url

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
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[ingest/url]', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
