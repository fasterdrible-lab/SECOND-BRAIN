import { NextRequest, NextResponse } from 'next/server'
import { chunkText } from '@/lib/chunker'
import { embedTextsOrEmpty } from '@/lib/embeddings'
import { saveFragments } from '@/lib/knowledge'
import { generateTopics } from '@/lib/tagger'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  const userId = req.headers.get('x-user-id') ?? ''
  const formData = await req.formData()
  const file = formData.get('file') as File | null

  if (!file) {
    return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 400 })
  }

  const fileName = file.name
  const ext = fileName.split('.').pop()?.toLowerCase()
  let text = ''

  if (ext === 'txt' || ext === 'md') {
    text = await file.text()
  } else if (ext === 'pdf') {
    try {
      const buffer = Buffer.from(await file.arrayBuffer())
      // Dynamic import para evitar problemas de bundle
      const pdfParse = (await import('pdf-parse')).default
      const data = await pdfParse(buffer)
      text = data.text
    } catch {
      return NextResponse.json({ error: 'Erro ao ler PDF. Certifique-se de que não está criptografado.' }, { status: 422 })
    }
  } else {
    return NextResponse.json(
      { error: 'Formato não suportado. Use .txt, .md ou .pdf' },
      { status: 400 },
    )
  }

  if (!text.trim()) {
    return NextResponse.json({ error: 'Arquivo vazio ou sem texto legível' }, { status: 400 })
  }

  const chunks = chunkText(text)
  if (chunks.length === 0) {
    return NextResponse.json({ error: 'Arquivo sem conteúdo suficiente' }, { status: 400 })
  }

  const [emb, topics] = await Promise.all([
    embedTextsOrEmpty(chunks),
    generateTopics(chunks[0]),
  ])

  const fragments: Fragment[] = chunks.map((chunk, i) => ({
    id: crypto.randomUUID(),
    text: chunk,
    source: fileName,
    sourceType: 'file',
    embedding: emb.vectors[i] ?? [],
    embeddingModel: emb.model,
    createdAt: new Date().toISOString(),
    topics,
  }))

  await saveFragments(fragments, userId)

  return NextResponse.json({ saved: fragments.length, fileName, topics })
}
