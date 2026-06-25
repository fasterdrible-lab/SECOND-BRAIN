import { NextRequest, NextResponse } from 'next/server'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { chunkText } from '@/lib/chunker'
import { embedTextsOrEmpty } from '@/lib/embeddings'
import { saveFragments } from '@/lib/knowledge'
import { generateTopics } from '@/lib/tagger'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 60

const execFileAsync = promisify(execFile)

const PYTHON_SCRIPT = `
import sys, json
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api.proxies import WebshareProxyConfig

video_id = sys.argv[1]
username = sys.argv[2]
password = sys.argv[3]

ytt = YouTubeTranscriptApi(
    proxy_config=WebshareProxyConfig(
        proxy_username=username,
        proxy_password=password,
    )
)

data = ytt.fetch(video_id, languages=["pt", "pt-BR", "pt-PT", "en"])
segments = [{"text": s.text, "start": s.start, "duration": s.duration} for s in data]
print(json.dumps(segments))
`

type RawSegment = { text: string; start: number; duration: number }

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

    const wsUser = process.env.WEBSHARE_USER
    const wsPass = process.env.WEBSHARE_PASS

    if (!wsUser || !wsPass) {
      return NextResponse.json(
        { error: 'Transcrição via YouTube não configurada no servidor.' },
        { status: 503 },
      )
    }

    let segments: RawSegment[]
    try {
      const { stdout } = await execFileAsync(
        'python3',
        ['-c', PYTHON_SCRIPT, videoId, wsUser, wsPass],
        { maxBuffer: 10 * 1024 * 1024, timeout: 45_000 },
      )
      if (!stdout.trim().startsWith('[')) throw new Error('Resposta Python inválida')
      segments = JSON.parse(stdout) as RawSegment[]
    } catch (err) {
      const msg = String(err)
      if (msg.includes('NoTranscriptFound')) {
        const availMatch = msg.match(/- (\w[\w-]*) \(/g)
        const available = availMatch
          ? availMatch.map((m) => m.replace(/^- /, '').replace(/ \($/, '')).join(', ')
          : null
        return NextResponse.json(
          {
            error: available
              ? `Este vídeo não tem legendas em português. Idiomas disponíveis: ${available}.`
              : 'Este vídeo não tem legendas em português.',
          },
          { status: 422 },
        )
      }
      if (
        msg.includes('TranscriptsDisabled') ||
        msg.includes('VideoUnavailable') ||
        msg.includes('IpBlocked') ||
        msg.includes('RequestBlocked') ||
        msg.includes('PoTokenRequired') ||
        msg.includes('CouldNotRetrieveTranscript')
      ) {
        return NextResponse.json(
          { error: 'Não foi possível obter a transcrição. O vídeo pode não ter legendas automáticas.' },
          { status: 422 },
        )
      }
      console.error('[ingest/youtube] python error:', msg)
      return NextResponse.json({ error: 'Erro ao obter transcrição. Tente novamente.' }, { status: 500 })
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
