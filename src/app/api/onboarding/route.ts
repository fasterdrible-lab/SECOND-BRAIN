import { NextRequest, NextResponse } from 'next/server'
import { finishOnboarding, needsOnboarding } from '@/lib/onboarding'
import { requestUserId, unauthenticated } from '@/lib/requestUser'
import { logError } from '@/lib/safeLog'

// Primeiro acesso: GET diz se a tela deve aparecer; POST registra que a pessoa concluiu ou pulou.
export const runtime = 'nodejs'
const NO_STORE = { 'cache-control': 'no-store' }

export async function GET(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  try { return NextResponse.json({ show: await needsOnboarding(userId) }, { headers: NO_STORE }) }
  catch (err) { logError('onboarding', err); return NextResponse.json({ error: 'Erro ao consultar o primeiro acesso' }, { status: 500 }) }
}

export async function POST(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  const body = await req.json().catch(() => null) as { skipped?: unknown } | null
  if (typeof body?.skipped !== 'boolean') return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  try { await finishOnboarding(userId, body.skipped); return NextResponse.json({ ok: true }, { headers: NO_STORE }) }
  catch (err) { logError('onboarding', err); return NextResponse.json({ error: 'Erro ao gravar o primeiro acesso' }, { status: 500 }) }
}
