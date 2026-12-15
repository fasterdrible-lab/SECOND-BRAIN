import { NextRequest, NextResponse } from 'next/server'
import { getUserByEmail } from '@/lib/auth'
import { clientIp } from '@/lib/clientIp'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'

export const runtime = 'nodejs'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(req: NextRequest) {
  const { max, windowMs } = LIMITS.recoverPerIp
  const limited = limitOrNull(`recover-ip:${clientIp(req.headers)}`, max, windowMs, 'Muitas solicitações. Tente de novo mais tarde.')
  if (limited) return limited

  let body: { email?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  }
  const email = typeof body.email === 'string' ? body.email.trim() : ''

  if (!email || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'E-mail invalido' }, { status: 400 })
  }

  await getUserByEmail(email)

  return NextResponse.json({
    ok: true,
    message: 'Solicitacao recebida. Procure um administrador para redefinir sua senha.',
  })
}
