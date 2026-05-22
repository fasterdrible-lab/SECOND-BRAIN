import { NextRequest, NextResponse } from 'next/server'
import { getUserByEmail } from '@/lib/auth'

export const runtime = 'nodejs'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(req: NextRequest) {
  const body = await req.json() as { email?: string }
  const email = body.email?.trim()

  if (!email || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'E-mail invalido' }, { status: 400 })
  }

  await getUserByEmail(email)

  return NextResponse.json({
    ok: true,
    message: 'Solicitacao recebida. Procure um administrador para redefinir sua senha.',
  })
}
