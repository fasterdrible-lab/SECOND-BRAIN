import { NextRequest, NextResponse } from 'next/server'
import { requestUserId, unauthenticated } from '@/lib/requestUser'
import { logError } from '@/lib/safeLog'
import { readKnowledgeLight } from '@/lib/knowledge'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  const { searchParams } = req.nextUrl
  const format = searchParams.get('format') ?? 'json'

  let kb
  try {
    kb = await readKnowledgeLight(userId)
  } catch (err) {
    logError('vault/export', err)
    return NextResponse.json({ error: 'Erro ao exportar. Tente novamente.' }, { status: 500 })
  }
  const { fragments } = kb
  const now = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')

  if (format === 'markdown') {
    const lines: string[] = [
      `# Second Brain — Base de Conhecimento`,
      ``,
      `> Exportado em ${new Date().toLocaleString('pt-BR')} · ${fragments.length} fragmento${fragments.length !== 1 ? 's' : ''}`,
      ``,
    ]

    for (let i = 0; i < fragments.length; i++) {
      const f = fragments[i]
      const date = new Date(f.createdAt).toLocaleDateString('pt-BR')
      const topics = f.topics?.length ? `\nTópicos: \`${f.topics.join('`, `')}\`` : ''
      lines.push(`## [${i + 1}] ${f.source}`)
      lines.push(`*${f.sourceType} · ${date}*${topics}`)
      lines.push(``)
      lines.push(f.text)
      lines.push(``)
      lines.push(`---`)
      lines.push(``)
    }

    return new NextResponse(lines.join('\n'), {
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="second-brain-${now}.md"`,
      },
    })
  }

  // Default: JSON
  const payload = {
    exportedAt: new Date().toISOString(),
    total: fragments.length,
    fragments: fragments.map(({ id, text, source, sourceType, createdAt, topics }) => ({
      id,
      text,
      source,
      sourceType,
      createdAt,
      topics,
    })),
  }

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="second-brain-${now}.json"`,
    },
  })
}
