// Transcrição de áudio (Whisper). Groq primeiro (whisper-large-v3-turbo: mais barato e rápido),
// OpenAI (whisper-1) como reserva. Portado de MeLembraAI server/ai_command_server/transcricao.py.
import { GROQ_BASE_URL } from './aiProviders'

type Env = Record<string, string | undefined>

export const GROQ_TRANSCRIPTION_MODEL = 'whisper-large-v3-turbo'
const TIMEOUT_MS = 110_000 // a rota tem maxDuration 120 s

export type Transcriber = { provider: 'groq' | 'openai'; label: string; url: string; model: string; apiKey: string }

export class TranscriptionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

/** Groq se houver chave; senão OpenAI; senão null (a rota responde 503). */
export function chooseTranscriber(env: Env): Transcriber | null {
  const groq = env.GROQ_API_KEY?.trim()
  if (groq) {
    return {
      provider: 'groq', label: 'Groq', url: `${GROQ_BASE_URL}/audio/transcriptions`, apiKey: groq,
      model: env.GROQ_TRANSCRIPTION_MODEL?.trim() || GROQ_TRANSCRIPTION_MODEL,
    }
  }
  const openai = env.OPENAI_API_KEY?.trim()
  if (openai) {
    return { provider: 'openai', label: 'OpenAI', url: 'https://api.openai.com/v1/audio/transcriptions', apiKey: openai, model: 'whisper-1' }
  }
  return null
}

export async function transcribe(t: Transcriber, file: File, fetchImpl: typeof fetch = fetch): Promise<string> {
  const form = new FormData()
  form.set('file', file, file.name)
  form.set('model', t.model)
  form.set('language', 'pt')
  form.set('response_format', 'json')
  form.set('temperature', '0')

  let res: Response
  try {
    res = await fetchImpl(t.url, {
      method: 'POST',
      headers: { authorization: `Bearer ${t.apiKey}` },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (err) {
    const name = err instanceof Error ? err.name : 'erro'
    throw new TranscriptionError(`Transcrição (${t.label}) fora do ar: ${name}`, 502)
  }

  if (res.status === 401) throw new TranscriptionError(`Chave da ${t.label} recusada (401). Troque-a em Config → Chaves de API.`, 502)
  if (res.status === 413) throw new TranscriptionError(`Arquivo grande demais para a ${t.label}.`, 413)
  if (res.status === 429) throw new TranscriptionError(`Limite de uso da ${t.label} atingido. Tente de novo em instantes.`, 429)
  if (!res.ok) throw new TranscriptionError(`Transcrição recusada pela ${t.label} (HTTP ${res.status}).`, 502)

  try {
    const data = (await res.json()) as { text?: unknown }
    return String(data.text ?? '').trim()
  } catch {
    throw new TranscriptionError(`Resposta inválida da ${t.label}.`, 502)
  }
}
