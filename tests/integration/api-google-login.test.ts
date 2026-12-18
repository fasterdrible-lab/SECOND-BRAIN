// Entrar com o Google (Google SIMULADO por fetch falso). Nenhuma chamada real.
import { createHash } from 'node:crypto'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type mysql from 'mysql2/promise'
import { GET as admGet, PUT as admPut } from '@/app/api/admin/google/route'
import { GET as start } from '@/app/api/auth/google/route'
import { GET as callback } from '@/app/api/auth/google/callback/route'
import { db } from '@/lib/db'
import { _resetAllRateLimits } from '@/lib/rateLimit'
import { req, USERS } from './helpers'

const CLIENT = '123456789-sintetico.apps.googleusercontent.com'
const SECRET = 'GOCSPX-segredo-sintetico-0000'
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
const idToken = (claims: Record<string, unknown>) => `${b64({ alg: 'RS256' })}.${b64({ iss: 'https://accounts.google.com', aud: CLIENT, exp: Math.floor(Date.now() / 1000) + 300, email_verified: true, ...claims })}.assinatura`

let tokenCalls: URLSearchParams[] = []
let claims: Record<string, unknown> = {}
let tokenStatus = 200

const configurar = () => admPut(req('/api/admin/google', { method: 'PUT', userId: USERS.admin.id, body: { clientId: CLIENT, secret: SECRET } }))
async function comecar(next = '/memoria') {
  const res = await start(req(`/api/auth/google?next=${encodeURIComponent(next)}`))
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith('sb_google_flow='))!.split(';')[0]
  return { res, cookie, url: new URL(res.headers.get('location')!) }
}
const voltar = (query: string, cookie?: string) => callback(req(`/api/auth/google/callback?${query}`, { cookie }))
const motivo = (res: Response) => new URL(res.headers.get('location')!).searchParams.get('google')
const sessao = (res: Response) => res.headers.getSetCookie().some((c) => c.startsWith('sb_session=') && !c.startsWith('sb_session=;'))

beforeEach(async () => {
  _resetAllRateLimits()
  await db().execute("DELETE FROM sb_settings WHERE name LIKE 'google.%'").catch(() => {})
  tokenCalls = []; claims = { email: USERS.alice.email }; tokenStatus = 200
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    expect(String(url)).toBe('https://oauth2.googleapis.com/token')
    tokenCalls.push(new URLSearchParams(String(init.body)))
    return tokenStatus === 200 ? Response.json({ id_token: idToken(claims) }) : Response.json({ error: 'invalid_grant' }, { status: tokenStatus })
  }))
})
afterEach(() => vi.unstubAllGlobals())
afterAll(() => db().execute("DELETE FROM sb_settings WHERE name LIKE 'google.%'"))

describe('login com Google', () => {
  it('sem configuração: o botão não aparece e o início volta ao login explicando', async () => {
    expect(await (await start(req('/api/auth/google?status=1'))).json()).toEqual({ available: false })
    const res = await start(req('/api/auth/google'))
    expect(res.status).toBe(303)
    expect(motivo(res)).toBe('indisponivel')
  })

  it('configurado: manda ao Google com state, PKCE e o redirecionamento do site', async () => {
    await configurar()
    expect(await (await start(req('/api/auth/google?status=1'))).json()).toEqual({ available: true })
    const { url, res } = await comecar()
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(url.searchParams.get('client_id')).toBe(CLIENT)
    expect(url.searchParams.get('redirect_uri')).toBe('https://seconbrain.com.br/api/auth/google/callback')
    expect(url.searchParams.get('scope')).toBe('openid email')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    const set = res.headers.getSetCookie().find((c) => c.startsWith('sb_google_flow='))!
    expect(set).toMatch(/HttpOnly/i)
    expect(set).toMatch(/Path=\/api\/auth\/google/i)
    expect(set).toMatch(/SameSite=lax/i)
  })

  it('conta ativa com o mesmo e-mail: entra e volta para onde ia; o verificador PKCE confere', async () => {
    await configurar()
    const { url, cookie } = await comecar('/memoria')
    const res = await voltar(`code=codigo-sintetico&state=${url.searchParams.get('state')}`, cookie)
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('https://seconbrain.com.br/memoria')
    expect(sessao(res)).toBe(true)
    const verifier = tokenCalls[0].get('code_verifier')!
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(url.searchParams.get('code_challenge'))
    expect(tokenCalls[0].get('client_secret')).toBe(SECRET)
  })

  it('e-mail sem conta, conta pendente ou desativada, ou e-mail não verificado: não entra e explica', async () => {
    await configurar()
    const casos: [Record<string, unknown>, string][] = [
      [{ email: 'ninguem.sintetico@example.test' }, 'sem-conta'],
      [{ email: USERS.alice.email, email_verified: false }, 'sem-verificacao'],
    ]
    casos.push([{ email: 'pendente.sintetico@example.test' }, 'pendente'], [{ email: 'desativado.sintetico@example.test' }, 'desativada'])
    for (const [c, esperado] of casos) {
      claims = c
      const { url, cookie } = await comecar()
      const res = await voltar(`code=x&state=${url.searchParams.get('state')}`, cookie)
      expect(motivo(res)).toBe(esperado)
      expect(sessao(res)).toBe(false)
    }
  })

  it('state diferente, sem cookie, cancelado ou token inválido: não entra', async () => {
    await configurar()
    const { url, cookie } = await comecar()
    const state = url.searchParams.get('state')
    expect(motivo(await voltar(`code=x&state=outro-state`, cookie))).toBe('expirou')
    expect(motivo(await voltar(`code=x&state=${state}`))).toBe('expirou')
    expect(motivo(await voltar('error=access_denied', cookie))).toBe('cancelado')
    for (const c of [{ aud: 'outro-cliente.apps.googleusercontent.com' }, { iss: 'https://falso.example' }, { exp: Math.floor(Date.now() / 1000) - 10 }]) {
      claims = { email: USERS.alice.email, ...c }
      const r = await voltar(`code=x&state=${state}`, cookie)
      expect(motivo(r)).toBe('erro')
      expect(sessao(r)).toBe(false)
    }
    tokenStatus = 400
    expect(motivo(await voltar(`code=x&state=${state}`, cookie))).toBe('erro')
  })

  it('o next nunca leva para outro site', async () => {
    await configurar()
    const { url, cookie } = await comecar('//site-malicioso.example/x')
    const res = await voltar(`code=x&state=${url.searchParams.get('state')}`, cookie)
    expect(res.headers.get('location')).toBe('https://seconbrain.com.br/')
  })
})

describe('admin: login com Google', () => {
  it('só admin lê e grava; a chave é cifrada e nunca volta', async () => {
    for (const userId of [undefined, USERS.alice.id]) {
      expect((await admGet(req('/api/admin/google', { userId }))).status).toBe(403)
      expect((await admPut(req('/api/admin/google', { method: 'PUT', userId, body: { clientId: CLIENT } }))).status).toBe(403)
    }
    const txt = await (await configurar()).text()
    expect(txt).not.toContain(SECRET)
    expect(JSON.parse(txt)).toMatchObject({ clientId: CLIENT, secretHint: '••••0000', redirectUri: 'https://seconbrain.com.br/api/auth/google/callback' })
    const [rows] = await db().query<mysql.RowDataPacket[]>("SELECT value FROM sb_settings WHERE name = 'google.client_secret'")
    expect(rows[0].value).toMatch(/^v1:/)
  })

  it('recusa ID do cliente fora do formato do Google', async () => {
    for (const body of [{ clientId: 'qualquer-coisa' }, { secret: 'curta' }, null]) {
      expect((await admPut(req('/api/admin/google', { method: 'PUT', userId: USERS.admin.id, body }))).status).toBe(400)
    }
  })
})
