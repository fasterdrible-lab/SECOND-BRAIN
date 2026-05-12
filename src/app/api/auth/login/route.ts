import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'

export const runtime = 'nodejs'

async function computeToken(): Promise<string> {
  const secret = process.env.AUTH_SECRET ?? 'insecure-default'
  const data = new TextEncoder().encode(`${secret}:sb-v1`)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

function hashPassword(pwd: string): Buffer {
  return createHash('sha256').update(pwd).digest()
}

export async function POST(req: NextRequest) {
  const { password } = await req.json() as { password?: string }
  const expected = process.env.AUTH_PASSWORD ?? ''

  if (!expected) {
    // Auth not configured — set cookie anyway (open access)
    const token = await computeToken()
    const res = NextResponse.json({ ok: true })
    res.cookies.set('sb_session', token, { httpOnly: true, sameSite: 'strict', path: '/', maxAge: 60 * 60 * 24 * 30 })
    return res
  }

  if (!password) {
    return NextResponse.json({ error: 'Senha obrigatória' }, { status: 400 })
  }

  const inputHash = hashPassword(password)
  const expectedHash = hashPassword(expected)

  const valid =
    inputHash.length === expectedHash.length &&
    inputHash.every((b, i) => b === expectedHash[i])

  if (!valid) {
    return NextResponse.json({ error: 'Senha incorreta' }, { status: 401 })
  }

  const token = await computeToken()
  const res = NextResponse.json({ ok: true })
  res.cookies.set('sb_session', token, {
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  })
  return res
}
