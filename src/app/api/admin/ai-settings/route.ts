import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminGuard'
import {
  AiSettingsEncryptionError,
  getAdminAiSettings,
  saveAiSettings,
  validateAiSettingsInput,
} from '@/lib/aiSettings'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { logError } from '@/lib/safeLog'

export const runtime = 'nodejs'

const FORBIDDEN = { error: 'Acesso restrito a administradores' }
const NO_STORE = { 'cache-control': 'no-store' }

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json(FORBIDDEN, { status: 403 })

  return NextResponse.json(await getAdminAiSettings(), { headers: NO_STORE })
}

export async function PUT(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json(FORBIDDEN, { status: 403 })
  if (!checkRateLimit(`admin-ai-settings:${admin.id}`, 20, 60_000)) return rateLimitResponse()

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const parsed = validateAiSettingsInput(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  try {
    await saveAiSettings(parsed.value, admin.id)
  } catch (err) {
    if (err instanceof AiSettingsEncryptionError) {
      return NextResponse.json(
        { error: 'O servidor não tem AI_SETTINGS_KEY configurada; não é possível guardar chaves com segurança.' },
        { status: 503 },
      )
    }
    logError('admin/ai-settings', err, 'falha ao salvar:')
    return NextResponse.json({ error: 'Não foi possível salvar as configurações' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, settings: await getAdminAiSettings() }, { headers: NO_STORE })
}
