import { NextRequest, NextResponse } from 'next/server'
import { authorizationUrl, FLOW_COOKIE, getGoogleClient, newFlow, siteUrl } from '@/lib/googleAuth'
import { safeNextPath } from '@/lib/nextPath'
import { logError } from '@/lib/safeLog'

// Começo do "Continuar com Google": guarda state + PKCE num cookie curto e manda para o Google.
// ?status=1 só diz se o login com Google está configurado (a tela de login não mostra botão sem função).
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  try {
    const client = await getGoogleClient()
    if (sp.get('status') === '1') return NextResponse.json({ available: !!client }, { headers: { 'cache-control': 'no-store' } })
    if (!client) return NextResponse.redirect(`${siteUrl()}/login?google=indisponivel`, 303)
    const flow = newFlow()
    const res = NextResponse.redirect(authorizationUrl(client.clientId, flow.state, flow.challenge), 303)
    res.cookies.set(FLOW_COOKIE, Buffer.from(JSON.stringify({ s: flow.state, v: flow.verifier, n: safeNextPath(sp.get('next')) })).toString('base64url'), {
      httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/auth/google', maxAge: 600,
    })
    return res
  } catch (err) {
    logError('auth/google', err)
    if (sp.get('status') === '1') return NextResponse.json({ available: false }, { headers: { 'cache-control': 'no-store' } })
    return NextResponse.redirect(`${siteUrl()}/login?google=erro`, 303)
  }
}
