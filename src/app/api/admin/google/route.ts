import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminGuard'
import { getGoogleSettings, GoogleAuthError, saveGoogleSettings, validateGoogleSettings } from '@/lib/googleAuth'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { logError } from '@/lib/safeLog'

// Admin: ID e chave secreta do cliente OAuth do Google. A chave nunca volta inteira.
export const runtime = 'nodejs'

const FORBIDDEN = { error: 'Acesso restrito a administradores' }
const NO_STORE = { 'cache-control': 'no-store' }

function failure(err: unknown) {
  if (err instanceof GoogleAuthError) return NextResponse.json({ error: err.message }, { status: err.status })
  logError('admin/google', err)
  return NextResponse.json({ error: 'Não foi possível concluir. Tente de novo.' }, { status: 500 })
}

export async function GET(req: NextRequest) {
  if (!await requireAdmin(req)) return NextResponse.json(FORBIDDEN, { status: 403 })
  try { return NextResponse.json(await getGoogleSettings(), { headers: NO_STORE }) } catch (err) { return failure(err) }
}

export async function PUT(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json(FORBIDDEN, { status: 403 })
  if (!checkRateLimit(`admin-google:${admin.id}`, 20, 60_000)) return rateLimitResponse()
  const parsed = validateGoogleSettings(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  try {
    await saveGoogleSettings(parsed.value, admin.id)
    return NextResponse.json(await getGoogleSettings(), { headers: NO_STORE })
  } catch (err) { return failure(err) }
}
