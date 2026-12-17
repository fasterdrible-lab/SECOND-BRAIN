import { NextRequest, NextResponse } from 'next/server'
import { isCloudVoiceReady, SPEAK_MAX_CHARS, speakCloud, VoiceError } from '@/lib/cloudVoice'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'
import { requestUserId, requestUserRole, unauthenticated } from '@/lib/requestUser'
import { logError } from '@/lib/safeLog'
import { consumeQuota, quotaExceededResponse } from '@/lib/usageQuota'

// Voz natural do SB: um trecho de texto → áudio. Qualquer resposta diferente de 200 faz o app
// continuar com a voz do aparelho. Nem o texto nem o áudio são guardados ou registrados.
export const runtime = 'nodejs'
export const maxDuration = 20

/** A tela de configurações pergunta se a voz natural existe, para não oferecer o que não funciona. */
export async function GET(req: NextRequest) {
  if (!requestUserId(req)) return unauthenticated()
  try {
    return NextResponse.json({ ready: await isCloudVoiceReady() }, { headers: { 'cache-control': 'no-store' } })
  } catch (err) {
    logError('voice/speak', err)
    return NextResponse.json({ error: 'Não foi possível consultar a voz.' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  const limited = limitOrNull(`speak:${userId}`, LIMITS.speakPerUser.max, LIMITS.speakPerUser.windowMs)
  if (limited) return limited
  try {
    const body = await req.json().catch(() => null) as { text?: unknown } | null
    const text = typeof body?.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : ''
    if (!text) return NextResponse.json({ error: 'Nada para falar.' }, { status: 400 })
    if (text.length > SPEAK_MAX_CHARS) return NextResponse.json({ error: 'Trecho longo demais.' }, { status: 413 })
    if (!await isCloudVoiceReady()) return NextResponse.json({ error: 'A voz natural ainda não foi configurada.' }, { status: 503 })

    const quota = await consumeQuota(userId, 'speak', requestUserRole(req))
    if (!quota.ok) return quotaExceededResponse('speak', quota.limit)
    const { audio, type } = await speakCloud(text)
    return new NextResponse(audio, { headers: { 'content-type': type, 'cache-control': 'no-store' } })
  } catch (err) {
    if (err instanceof VoiceError) {
      if (err.status !== 429) logError('voice/speak', err)
      // O motivo detalhado (chave, IP) é assunto do admin, que o vê no teste do painel.
      return NextResponse.json({ error: err.status === 502 ? 'A voz natural falhou agora.' : err.message }, { status: err.status })
    }
    logError('voice/speak', err)
    return NextResponse.json({ error: 'A voz natural falhou agora.' }, { status: 500 })
  }
}
