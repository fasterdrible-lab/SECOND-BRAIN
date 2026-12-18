import { NextRequest, NextResponse, after } from 'next/server'
import { clientIp } from '@/lib/clientIp'
import { LIMITS } from '@/lib/limits'
import { isMailReady, sendMail } from '@/lib/mailer'
import { createResetToken, resetEmail } from '@/lib/passwordReset'
import { limitOrNull } from '@/lib/rateLimit'
import { logError } from '@/lib/safeLog'

// Recuperar senha: manda por e-mail um link para criar uma senha nova.
// A resposta é a mesma exista ou não a conta (não revela quais e-mails estão cadastrados),
// e o e-mail sai depois da resposta, para o tempo de resposta também não revelar.
export const runtime = 'nodejs'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SENT = 'Se houver uma conta com esse e-mail, enviamos um link para criar uma nova senha. Confira também a caixa de spam.'
const UNAVAILABLE = 'A recuperação por e-mail ainda não está disponível. Fale com o administrador do seu Second Brain.'
const siteUrl = () => (process.env.APP_URL || 'https://seconbrain.com.br').replace(/\/+$/, '')

/** A tela pergunta antes se o envio está configurado, para não mostrar um formulário que não levaria a nada. */
export async function GET() {
  try { return NextResponse.json({ available: await isMailReady() }, { headers: { 'cache-control': 'no-store' } }) }
  catch (err) { logError('auth/recover', err); return NextResponse.json({ available: false }, { headers: { 'cache-control': 'no-store' } }) }
}

export async function POST(req: NextRequest) {
  const { max, windowMs } = LIMITS.recoverPerIp
  const limited = limitOrNull(`recover-ip:${clientIp(req.headers)}`, max, windowMs, 'Muitas solicitações. Tente de novo mais tarde.')
  if (limited) return limited

  const body = await req.json().catch(() => null) as { email?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim() : ''
  if (!email || !EMAIL_RE.test(email)) return NextResponse.json({ error: 'E-mail inválido' }, { status: 400 })

  // Um mesmo e-mail não recebe uma enxurrada de links, venha de onde vier.
  const perEmail = limitOrNull(`recover-email:${email.toLowerCase()}`, 3, windowMs, 'Muitas solicitações para este e-mail. Tente de novo mais tarde.')
  if (perEmail) return perEmail

  try {
    if (!await isMailReady()) return NextResponse.json({ error: UNAVAILABLE }, { status: 503 })
    const reset = await createResetToken(email)
    if (reset) {
      const link = `${siteUrl()}/redefinir-senha?token=${encodeURIComponent(reset.token)}`
      const mail = resetEmail(reset.name, link)
      after(sendMail({ to: reset.email, ...mail }).catch((err) => logError('auth/recover', err, 'envio:')))
    }
    return NextResponse.json({ ok: true, message: SENT })
  } catch (err) {
    logError('auth/recover', err)
    return NextResponse.json({ error: 'Não foi possível concluir agora. Tente de novo.' }, { status: 500 })
  }
}
