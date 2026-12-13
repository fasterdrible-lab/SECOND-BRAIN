import { fetch, ProxyAgent, type Dispatcher } from 'undici'

export type TranscriptSegment = { text: string; start: number; duration: number }

export type TranscriptErrorCode =
  | 'NO_TRANSCRIPT' // video has captions, but none in the requested languages
  | 'DISABLED' // video has no captions at all
  | 'UNAVAILABLE' // private, removed, age-restricted…
  | 'BLOCKED' // YouTube refused the request (IP block / bot check)
  | 'UNKNOWN'

export class TranscriptError extends Error {
  readonly code: TranscriptErrorCode
  readonly availableLanguages: string[]

  constructor(code: TranscriptErrorCode, message: string, availableLanguages: string[] = []) {
    super(message)
    this.name = 'TranscriptError'
    this.code = code
    this.availableLanguages = availableLanguages
  }
}

type CaptionTrack = {
  baseUrl: string
  languageCode: string
  kind?: string // 'asr' = auto-generated
}

type PlayerResponse = {
  playabilityStatus?: { status?: string; reason?: string }
  captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: CaptionTrack[] } }
}

const WATCH_URL = 'https://www.youtube.com/watch?v='
const PLAYER_URL = 'https://www.youtube.com/youtubei/v1/player?key='
// Same client the Python youtube-transcript-api uses: its caption URLs work without a PO token.
const INNERTUBE_CONTEXT = { client: { clientName: 'ANDROID', clientVersion: '20.10.38' } }
const HEADERS = {
  'Accept-Language': 'en-US',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  // Skips the EU cookie-consent interstitial.
  Cookie: 'CONSENT=YES+cb; SOCS=CAI',
}
const REQUEST_TIMEOUT_MS = 15_000

function makeProxy(user: string, pass: string): Dispatcher {
  // "-rotate" asks Webshare for a different residential IP on every request.
  const auth = `${encodeURIComponent(`${user}-rotate`)}:${encodeURIComponent(pass)}`
  return new ProxyAgent(`http://${auth}@p.webshare.io:80`)
}

async function get(url: string, dispatcher?: Dispatcher, init: { method?: string; body?: string } = {}) {
  const res = await fetch(url, {
    method: init.method ?? 'GET',
    body: init.body,
    headers: init.body ? { ...HEADERS, 'Content-Type': 'application/json' } : HEADERS,
    dispatcher,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (res.status === 429) throw new TranscriptError('BLOCKED', `YouTube respondeu 429 para ${url}`)
  if (!res.ok) throw new TranscriptError('UNKNOWN', `YouTube respondeu ${res.status} para ${url}`)
  return res.text()
}

function decodeEntities(s: string): string {
  return s
    .replace(/<[^>]+>/g, '') // inline tags such as <font> or <s>
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/** Parses both caption formats YouTube serves: srv1 (<text start dur>) and srv3 (<p t d>, in ms). */
export function parseCaptionXml(xml: string): TranscriptSegment[] {
  const segments: TranscriptSegment[] = []
  for (const m of xml.matchAll(/<text start="([\d.]+)"(?: dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g)) {
    const text = decodeEntities(m[3]).trim()
    if (text) segments.push({ text, start: Number(m[1]), duration: Number(m[2] ?? 0) })
  }
  if (segments.length) return segments
  for (const m of xml.matchAll(/<p t="(\d+)"(?: d="(\d+)")?[^>]*>([\s\S]*?)<\/p>/g)) {
    const text = decodeEntities(m[3]).trim()
    if (text) segments.push({ text, start: Number(m[1]) / 1000, duration: Number(m[2] ?? 0) / 1000 })
  }
  return segments
}

function pickTrack(tracks: CaptionTrack[], languages: string[]): CaptionTrack | undefined {
  for (const lang of languages) {
    const manual = tracks.find((t) => t.languageCode === lang && t.kind !== 'asr')
    if (manual) return manual
    const generated = tracks.find((t) => t.languageCode === lang && t.kind === 'asr')
    if (generated) return generated
  }
  return undefined
}

async function fetchOnce(videoId: string, languages: string[], dispatcher?: Dispatcher) {
  const html = await get(WATCH_URL + videoId, dispatcher)
  if (html.includes('class="g-recaptcha"')) throw new TranscriptError('BLOCKED', 'YouTube pediu captcha')

  const apiKey = html.match(/"INNERTUBE_API_KEY":\s*"([a-zA-Z0-9_-]+)"/)?.[1]
  if (!apiKey) throw new TranscriptError('UNKNOWN', 'INNERTUBE_API_KEY não encontrada na página do vídeo')

  const player = JSON.parse(
    await get(PLAYER_URL + apiKey, dispatcher, {
      method: 'POST',
      body: JSON.stringify({ context: INNERTUBE_CONTEXT, videoId }),
    }),
  ) as PlayerResponse

  const status = player.playabilityStatus?.status
  const reason = player.playabilityStatus?.reason ?? ''
  if (status && status !== 'OK') {
    if (/not a bot|sign in to confirm/i.test(reason)) throw new TranscriptError('BLOCKED', reason)
    throw new TranscriptError('UNAVAILABLE', reason || `playabilityStatus=${status}`)
  }

  const tracks = player.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []
  if (!tracks.length) throw new TranscriptError('DISABLED', 'Vídeo sem legendas')

  const track = pickTrack(tracks, languages)
  if (!track) {
    const available = [...new Set(tracks.map((t) => t.languageCode))]
    throw new TranscriptError('NO_TRANSCRIPT', 'Sem legendas nos idiomas pedidos', available)
  }

  const xml = await get(track.baseUrl.replace('&fmt=srv3', ''), dispatcher)
  return parseCaptionXml(xml)
}

export async function fetchYoutubeTranscript(
  videoId: string,
  opts: { languages: string[]; proxy?: { user: string; pass: string }; retriesWhenBlocked?: number },
): Promise<TranscriptSegment[]> {
  const dispatcher = opts.proxy ? makeProxy(opts.proxy.user, opts.proxy.pass) : undefined
  // A rotating proxy gives a new IP per attempt, so retrying a block is worthwhile.
  const attempts = opts.proxy ? 1 + (opts.retriesWhenBlocked ?? 3) : 1
  try {
    for (let i = 1; ; i++) {
      try {
        return await fetchOnce(videoId, opts.languages, dispatcher)
      } catch (err) {
        const blocked = err instanceof TranscriptError && err.code === 'BLOCKED'
        if (!blocked || i >= attempts) throw err
      }
    }
  } finally {
    await dispatcher?.close()
  }
}
