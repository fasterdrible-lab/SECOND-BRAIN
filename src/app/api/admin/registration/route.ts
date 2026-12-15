import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminGuard'
import { getRegistrationMode, isRegistrationMode, setRegistrationMode } from '@/lib/registration'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

export const runtime = 'nodejs'

const NO_STORE = { 'cache-control': 'no-store' }

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Acesso restrito a administradores' }, { status: 403 })
  return NextResponse.json(await getRegistrationMode(), { headers: NO_STORE })
}

/** Corpo: { mode: "open" | "closed" }. */
export async function PUT(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Acesso restrito a administradores' }, { status: 403 })
  if (!checkRateLimit(`admin-registration:${admin.id}`, 20, 60_000)) return rateLimitResponse()

  let body: { mode?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }
  if (!isRegistrationMode(body.mode)) return NextResponse.json({ error: 'Modo inválido' }, { status: 400 })
  await setRegistrationMode(body.mode, admin.id)
  return NextResponse.json(await getRegistrationMode(), { headers: NO_STORE })
}
