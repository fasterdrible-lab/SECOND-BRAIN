import { NextRequest, NextResponse } from 'next/server'
import { getAiEnv } from '@/lib/aiSettings'
import { normalizeHeardName } from '@/lib/assistantName'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'
import { requestUserId, requestUserRole, unauthenticated } from '@/lib/requestUser'
import { logError } from '@/lib/safeLog'
import { chooseTranscriber, transcribe, TranscriptionError } from '@/lib/transcription'
import { consumeQuota, quotaExceededResponse } from '@/lib/usageQuota'

// Conversa por voz (Tarefa 12.3): transcreve uma fala curta e devolve o texto.
// Diferente de /api/ingest/audio, NÃO guarda nada na memória e não registra o conteúdo.
export const runtime = 'nodejs'
export const maxDuration = 60

/** Uma fala de até ~2 min em Opus cabe com folga; acima disso não é pergunta. */
export const VOICE_MAX_BYTES = 4 * 1024 * 1024

// Formatos que o MediaRecorder dos navegadores produz (Chrome/Firefox: webm/ogg; Safari: mp4).
const EXT: Record<string, string> = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav' }

export async function POST(req: NextRequest) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const limited = limitOrNull(`voice:${userId}`, LIMITS.voicePerUser.max, LIMITS.voicePerUser.windowMs)
    if (limited) return limited

    const declared = Number(req.headers.get('content-length'))
    if (Number.isFinite(declared) && declared > VOICE_MAX_BYTES + 64 * 1024) return tooLong()

    const file = (await req.formData()).get('file')
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Nenhum áudio recebido.' }, { status: 400 })
    if (file.size > VOICE_MAX_BYTES) return tooLong()
    const ext = EXT[file.type.split(';')[0].trim().toLowerCase()]
    if (!ext) return NextResponse.json({ error: 'Formato de áudio não suportado por este aparelho.' }, { status: 400 })

    const transcriber = chooseTranscriber(await getAiEnv())
    if (!transcriber) {
      return NextResponse.json({ error: 'A conversa por voz precisa da chave da Groq (ou da OpenAI). O administrador cadastra em Configurações → Inteligência artificial.' }, { status: 503 })
    }

    const quota = await consumeQuota(userId, 'voice', requestUserRole(req))
    if (!quota.ok) return quotaExceededResponse('voice', quota.limit)

    let text: string
    try {
      text = await transcribe(transcriber, new File([await file.arrayBuffer()], `fala.${ext}`, { type: file.type }))
    } catch (err) {
      if (err instanceof TranscriptionError) {
        logError('voice/transcribe', err)
        return NextResponse.json({ error: err.message }, { status: err.status })
      }
      throw err
    }
    if (!text) return NextResponse.json({ error: 'Não entendi o que foi dito. Tente falar de novo, mais perto do microfone.' }, { status: 422 })
    return NextResponse.json({ text: normalizeHeardName(text) })
  } catch (err) {
    logError('voice/transcribe', err)
    return NextResponse.json({ error: 'Erro ao transcrever a fala. Tente novamente.' }, { status: 500 })
  }
}

function tooLong() {
  return NextResponse.json({ error: 'A fala ficou longa demais. Faça uma pergunta mais curta.' }, { status: 413 })
}
