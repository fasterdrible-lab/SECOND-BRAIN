import { NextRequest, NextResponse } from 'next/server'
import { getUserByEmail, isJwtConfigured } from '@/lib/auth'
import { clientIp } from '@/lib/clientIp'
import { exchangeCode, FLOW_COOKIE, getGoogleClient, GoogleAuthError, siteUrl } from '@/lib/googleAuth'
import { safeNextPath } from '@/lib/nextPath'
import { isRateLimited, recordHit } from '@/lib/rateLimit'
import { logError } from '@/lib/safeLog'
import { startSession } from '@/lib/sessions'

// Volta do Google: confere o state, troca o código pelo e-mail verificado e entra SÓ se já existir
// uma conta ativa com esse e-mail. Qualquer outro caso volta ao login com o motivo (?google=...).
export const runtime = 'nodejs'

function back(reason: string) {
  const res = NextResponse.redirect(`${siteUrl()}/login?google=${reason}`, 303)
  res.cookies.set(FLOW_COOKIE, '', { path: '/api/auth/google', maxAge: 0 })
  return res
}

export async function GET(req: NextRequest) {
  const ipKey = `google-ip:${clientIp(req.headers)}`
  if (isRateLimited(ipKey, 20, 15 * 60_000)) return back('muitas')
  recordHit(ipKey, 15 * 60_000)

  const sp = req.nextUrl.searchParams
  if (sp.get('error')) return back('cancelado') // a pessoa desistiu na tela do Google
  let flow: { s?: unknown; v?: unknown; n?: unknown }
  try { flow = JSON.parse(Buffer.from(req.cookies.get(FLOW_COOKIE)?.value ?? '', 'base64url').toString('utf8')) } catch { return back('expirou') }
  const code = sp.get('code'), state = sp.get('state')
  if (!code || !state || typeof flow.s !== 'string' || typeof flow.v !== 'string' || flow.s !== state) return back('expirou')

  try {
    const client = await getGoogleClient()
    if (!client || !isJwtConfigured()) return back('indisponivel')
    const email = await exchangeCode(client, code, flow.v)
    const user = await getUserByEmail(email)
    if (!user) return back('sem-conta')
    if (user.status === 'pending') return back('pendente')
    if (user.status !== 'active') return back('desativada')

    const res = NextResponse.redirect(`${siteUrl()}${safeNextPath(typeof flow.n === 'string' ? flow.n : '/')}`, 303)
    res.cookies.set(FLOW_COOKIE, '', { path: '/api/auth/google', maxAge: 0 })
    await startSession(req, res, user, true)
    return res
  } catch (err) {
    if (err instanceof GoogleAuthError && err.status === 403) return back('sem-verificacao')
    logError('auth/google', err)
    return back('erro')
  }
}
