import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminGuard'
import { getMailSettings, MailError, saveMailSettings, sendMail, validateMailSettings } from '@/lib/mailer'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { logError } from '@/lib/safeLog'

// Admin: chave e remetente do Resend. A chave nunca volta inteira.
export const runtime = 'nodejs'

const FORBIDDEN = { error: 'Acesso restrito a administradores' }
const NO_STORE = { 'cache-control': 'no-store' }

function failure(err: unknown) {
  if (err instanceof MailError) return NextResponse.json({ error: err.message }, { status: err.status })
  logError('admin/mail', err)
  return NextResponse.json({ error: 'Não foi possível concluir. Tente de novo.' }, { status: 500 })
}

export async function GET(req: NextRequest) {
  if (!await requireAdmin(req)) return NextResponse.json(FORBIDDEN, { status: 403 })
  try { return NextResponse.json(await getMailSettings(), { headers: NO_STORE }) } catch (err) { return failure(err) }
}

export async function PUT(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json(FORBIDDEN, { status: 403 })
  if (!checkRateLimit(`admin-mail:${admin.id}`, 20, 60_000)) return rateLimitResponse()
  const parsed = validateMailSettings(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  try {
    await saveMailSettings(parsed.value, admin.id)
    return NextResponse.json(await getMailSettings(), { headers: NO_STORE })
  } catch (err) { return failure(err) }
}

/** Manda um e-mail de teste para o próprio admin, com o que foi digitado (ou o salvo). Não salva nada. */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json(FORBIDDEN, { status: 403 })
  if (!checkRateLimit(`admin-mail-test:${admin.id}`, 5, 60_000)) return rateLimitResponse()
  const parsed = validateMailSettings(await req.json().catch(() => ({})) ?? {})
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  try {
    await sendMail({
      to: admin.email,
      subject: 'Teste do Second Brain',
      text: 'Este é um e-mail de teste do Second Brain. Se chegou, a recuperação de senha por e-mail já pode funcionar.',
      html: '<p>Este é um e-mail de teste do <b>Second Brain</b>. Se chegou, a recuperação de senha por e-mail já pode funcionar.</p>',
    }, { apiKey: parsed.value.apiKey ?? undefined, from: parsed.value.from })
    return NextResponse.json({ ok: true, to: admin.email }, { headers: NO_STORE })
  } catch (err) { return failure(err) }
}
