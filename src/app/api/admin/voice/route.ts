import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminGuard'
import { sayNames } from '@/lib/speechText'
import { getVoiceSettings, saveVoiceSettings, speakCloud, validateVoiceSettings, VoiceError } from '@/lib/cloudVoice'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { logError } from '@/lib/safeLog'

// Admin: chave do Google e limite mensal da voz natural. A chave nunca volta inteira.
export const runtime = 'nodejs'

const FORBIDDEN = { error: 'Acesso restrito a administradores' }
const NO_STORE = { 'cache-control': 'no-store' }

function failure(err: unknown) {
  logError('admin/voice', err)
  if (err instanceof VoiceError) return NextResponse.json({ error: err.message }, { status: err.status })
  return NextResponse.json({ error: 'Não foi possível concluir. Tente de novo.' }, { status: 500 })
}

export async function GET(req: NextRequest) {
  if (!await requireAdmin(req)) return NextResponse.json(FORBIDDEN, { status: 403 })
  try { return NextResponse.json(await getVoiceSettings(), { headers: NO_STORE }) } catch (err) { return failure(err) }
}

export async function PUT(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json(FORBIDDEN, { status: 403 })
  if (!checkRateLimit(`admin-voice:${admin.id}`, 20, 60_000)) return rateLimitResponse()
  const parsed = validateVoiceSettings(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  try {
    await saveVoiceSettings(parsed.value, admin.id)
    return NextResponse.json(await getVoiceSettings(), { headers: NO_STORE })
  } catch (err) { return failure(err) }
}

/** Testa a chave digitada (ou a salva) gerando uma frase curta, que volta em MP3 para ouvir. */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json(FORBIDDEN, { status: 403 })
  if (!checkRateLimit(`admin-voice-test:${admin.id}`, 10, 60_000)) return rateLimitResponse()
  const parsed = validateVoiceSettings(await req.json().catch(() => ({})) ?? {})
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  try {
    const audio = await speakCloud(sayNames('Olá! Eu sou o SB, seu segundo cérebro.'), parsed.value.apiKey ?? undefined)
    return new NextResponse(audio, { headers: { 'content-type': 'audio/mpeg', ...NO_STORE } })
  } catch (err) { return failure(err) }
}
