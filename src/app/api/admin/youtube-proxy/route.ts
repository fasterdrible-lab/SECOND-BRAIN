import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminGuard'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { logError } from '@/lib/safeLog'
import { getProxySettings, getYoutubeProxy, ProxyError, saveProxySettings, testProxy, validateProxyInput } from '@/lib/youtubeProxy'

// Admin: usuário e senha do proxy Webshare (transcrição do YouTube). A senha nunca volta.
export const runtime = 'nodejs'
export const maxDuration = 60

const FORBIDDEN = { error: 'Acesso restrito a administradores' }
const NO_STORE = { 'cache-control': 'no-store' }

function failure(err: unknown) {
  if (err instanceof ProxyError) return NextResponse.json({ error: err.message }, { status: err.status })
  logError('admin/youtube-proxy', err)
  return NextResponse.json({ error: 'Não foi possível concluir. Tente de novo.' }, { status: 500 })
}

export async function GET(req: NextRequest) {
  if (!await requireAdmin(req)) return NextResponse.json(FORBIDDEN, { status: 403 })
  try { return NextResponse.json(await getProxySettings(), { headers: NO_STORE }) } catch (err) { return failure(err) }
}

export async function PUT(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json(FORBIDDEN, { status: 403 })
  if (!checkRateLimit(`admin-proxy:${admin.id}`, 20, 60_000)) return rateLimitResponse()
  const parsed = validateProxyInput(await req.json().catch(() => null))
  if (!parsed.ok || !parsed.value) return NextResponse.json({ error: parsed.ok ? 'Corpo inválido' : parsed.error }, { status: 400 })
  try {
    await saveProxySettings(parsed.value, admin.id)
    return NextResponse.json(await getProxySettings(), { headers: NO_STORE })
  } catch (err) { return failure(err) }
}

/** Testa o login digitado (ou o que está valendo) buscando a legenda de um vídeo público. Não salva nada. */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json(FORBIDDEN, { status: 403 })
  if (!checkRateLimit(`admin-proxy-test:${admin.id}`, 6, 60_000)) return rateLimitResponse()
  const parsed = validateProxyInput(await req.json().catch(() => null), { allowEmpty: true })
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  try {
    const login = parsed.value?.login ?? await getYoutubeProxy()
    if (!login) return NextResponse.json({ error: 'Nenhum usuário e senha do Webshare cadastrados.' }, { status: 400 })
    await testProxy(login)
    return NextResponse.json({ ok: true }, { headers: NO_STORE })
  } catch (err) { return failure(err) }
}
