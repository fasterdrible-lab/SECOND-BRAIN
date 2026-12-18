import { NextRequest, NextResponse } from 'next/server'
import { clientIp } from '@/lib/clientIp'
import { resetPassword } from '@/lib/passwordReset'
import { limitOrNull } from '@/lib/rateLimit'
import { logError } from '@/lib/safeLog'

// Cria a senha nova a partir do link do e-mail. Depois disso, todas as sessões da conta são encerradas.
export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const limited = limitOrNull(`reset-ip:${clientIp(req.headers)}`, 10, 15 * 60_000, 'Muitas tentativas. Tente de novo mais tarde.')
  if (limited) return limited
  const body = await req.json().catch(() => null) as { token?: unknown; password?: unknown } | null
  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return NextResponse.json({ error: 'Link inválido ou vencido. Peça um novo.' }, { status: 400 })
  if (password.length < 8) return NextResponse.json({ error: 'Senha deve ter pelo menos 8 caracteres' }, { status: 400 })
  if (password.length > 200) return NextResponse.json({ error: 'Senha longa demais' }, { status: 400 })
  try {
    if (!await resetPassword(token, password)) return NextResponse.json({ error: 'Link inválido ou vencido. Peça um novo.' }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    logError('auth/reset', err)
    return NextResponse.json({ error: 'Não foi possível trocar a senha agora. Tente de novo.' }, { status: 500 })
  }
}
