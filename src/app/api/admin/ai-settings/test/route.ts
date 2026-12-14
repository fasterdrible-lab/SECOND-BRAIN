import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminGuard'
import { isAiProviderId, getProviderConfig } from '@/lib/aiProviders'
import { checkProviderKey, getAiEnv } from '@/lib/aiSettings'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

export const runtime = 'nodejs'

/**
 * Testa uma chave sem gastar tokens (lista de modelos do provedor).
 * Corpo: { provider, apiKey? }. Sem apiKey, testa a chave em uso no servidor.
 */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Acesso restrito a administradores' }, { status: 403 })
  if (!checkRateLimit(`admin-ai-test:${admin.id}`, 10, 60_000)) return rateLimitResponse()

  let body: { provider?: unknown; apiKey?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  if (!isAiProviderId(body.provider)) return NextResponse.json({ error: 'Provedor inválido' }, { status: 400 })
  const provider = getProviderConfig(body.provider)!

  let apiKey: string | undefined
  if (body.apiKey !== undefined) {
    if (typeof body.apiKey !== 'string' || !body.apiKey.trim()) {
      return NextResponse.json({ error: 'Chave inválida' }, { status: 400 })
    }
    apiKey = body.apiKey.trim()
  } else {
    apiKey = (await getAiEnv())[provider.envKey]
    if (!apiKey) {
      return NextResponse.json({ ok: false, status: null, message: `${provider.label}: nenhuma chave configurada` })
    }
  }

  return NextResponse.json(await checkProviderKey(body.provider, apiKey), { headers: { 'cache-control': 'no-store' } })
}
