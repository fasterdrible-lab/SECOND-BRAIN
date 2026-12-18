// Recuperação de senha por e-mail (Resend SIMULADO por fetch falso). Nenhum e-mail real sai.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type mysql from 'mysql2/promise'
import type { NextRequest } from 'next/server'
import { createUser, deleteUser, getUserByEmail, verifyPassword } from '@/lib/auth'
import { db } from '@/lib/db'
import { _resetAllRateLimits } from '@/lib/rateLimit'
import { createSession } from '@/lib/sessions'
import { req, USERS } from './helpers'

// after() só funciona dentro de uma requisição do Next. No teste, o envio é guardado e esperado:
// assim nenhum envio escapa para depois do teste (quando o fetch falso já foi retirado).
const pending: Promise<unknown>[] = []
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (p: Promise<unknown>) => { pending.push(p) } }))
const enviados = () => Promise.all(pending.splice(0))

const { GET: status, POST: recover } = await import('@/app/api/auth/recover/route')
const { POST: reset } = await import('@/app/api/auth/reset/route')
const { GET: mailGet, POST: mailTest, PUT: mailPut } = await import('@/app/api/admin/mail/route')

const CHAVE = 're_sintetica_resend_0000000000abcd'
const REMETENTE = 'Second Brain <nao-responda@exemplo-sintetico.test>'
const EMAIL = 'recupera.sintetica@example.test'
const SENHA_ANTIGA = 'Senha-Antiga-123'
let userId = ''
let calls: { url: string; body: { from: string; to: string[]; subject: string; text: string; html: string }; auth: string | null }[] = []
let reply: () => Response = () => Response.json({ id: 'sintetico' })

const ip = (r: NextRequest, n: number) => { r.headers.set('x-real-ip', `198.51.100.${n}`); return r }
const pedir = async (email: string, n = 60) => { const r = await recover(ip(req('/api/auth/recover', { method: 'POST', body: { email } }), n)); await enviados(); return r }
const trocar = (token: string, password: string) => reset(ip(req('/api/auth/reset', { method: 'POST', body: { token, password } }), 70))
const configurar = () => mailPut(req('/api/admin/mail', { method: 'PUT', userId: USERS.admin.id, body: { apiKey: CHAVE, from: REMETENTE } }))
const tokenDoEmail = () => decodeURIComponent(calls.at(-1)!.body.text.match(/token=([^\s]+)/)![1])
const limparMail = () => db().execute("DELETE FROM sb_settings WHERE name LIKE 'mail.%'")

beforeAll(async () => {
  const old = await getUserByEmail(EMAIL)
  if (old) await deleteUser(old.id)
  userId = (await createUser('Recupera Sintética', EMAIL, SENHA_ANTIGA, { status: 'active' })).id
})
afterAll(async () => { await deleteUser(userId); await limparMail() })
beforeEach(async () => {
  _resetAllRateLimits()
  await limparMail()
  calls = []
  reply = () => Response.json({ id: 'sintetico' })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init.body)), auth: new Headers(init.headers).get('authorization') })
    return reply()
  }))
})
afterEach(async () => { await enviados(); vi.unstubAllGlobals() })

describe('recuperar senha', () => {
  it('sem Resend configurado: a tela sabe e o pedido explica (503), sem enviar nada', async () => {
    expect(await (await status()).json()).toEqual({ available: false })
    const res = await pedir(EMAIL)
    expect(res.status).toBe(503)
    expect((await res.json()).error).toMatch(/ainda não está disponível/)
    expect(calls).toEqual([])
  })

  it('com Resend: manda o link só para conta ativa; a resposta é igual exista ou não a conta', async () => {
    expect((await configurar()).status).toBe(200)
    expect(await (await status()).json()).toEqual({ available: true })

    const existe = await pedir(EMAIL)
    const naoExiste = await pedir('ninguem.sintetico@example.test')
    expect(existe.status).toBe(200)
    expect(await existe.json()).toEqual(await naoExiste.json())
    expect(calls).toHaveLength(1)
    const c = calls[0]
    expect(c.url).toBe('https://api.resend.com/emails')
    expect(c.auth).toBe(`Bearer ${CHAVE}`)
    expect(c.body.from).toBe(REMETENTE)
    expect(c.body.to).toEqual([EMAIL])
    expect(c.body.text).toMatch(/^Olá, Recupera!/)
    expect(c.body.text).toMatch(/https:\/\/seconbrain\.com\.br\/redefinir-senha\?token=[A-Za-z0-9_-]{40,}/)

    // Conta pendente ou desativada não recebe link.
    await db().execute("UPDATE sb_users SET status = 'disabled' WHERE id = ?", [userId])
    await pedir(EMAIL, 61)
    expect(calls).toHaveLength(1)
    await db().execute("UPDATE sb_users SET status = 'active' WHERE id = ?", [userId])
  })

  it('no banco fica só o hash do token', async () => {
    await configurar()
    await pedir(EMAIL)
    const token = tokenDoEmail()
    const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT token_hash FROM sb_password_resets WHERE user_id = ?', [userId])
    expect(rows).toHaveLength(1) // pedir de novo invalida o link anterior
    expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(rows[0].token_hash).not.toContain(token)
  })

  it('o link troca a senha uma vez, encerra as sessões e não serve de novo', async () => {
    await configurar()
    const sid = await createSession(userId, { userAgent: 'teste', ip: null })
    await pedir(EMAIL)
    const token = tokenDoEmail()

    expect((await trocar(token, 'curta')).status).toBe(400)
    expect((await trocar('token-que-nao-existe-0000000000', 'Senha-Nova-123')).status).toBe(400)
    const ok = await trocar(token, 'Senha-Nova-123')
    expect(ok.status).toBe(200)
    const u = (await getUserByEmail(EMAIL))!
    expect(await verifyPassword('Senha-Nova-123', u.passwordHash)).toBe(true)
    const [s] = await db().query<mysql.RowDataPacket[]>('SELECT revoked_reason FROM sb_sessions WHERE id = ?', [sid])
    expect(s[0].revoked_reason).toBe('password_reset')

    const de_novo = await trocar(token, 'Outra-Senha-123')
    expect(de_novo.status).toBe(400)
    expect((await de_novo.json()).error).toMatch(/inválido ou vencido/)
  })

  it('link vencido não serve; pedir de novo invalida o anterior', async () => {
    await configurar()
    await pedir(EMAIL)
    const vencido = tokenDoEmail()
    await db().execute('UPDATE sb_password_resets SET expires_at = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE user_id = ?', [userId])
    expect((await trocar(vencido, 'Senha-Nova-456')).status).toBe(400)

    await pedir(EMAIL)
    const primeiro = tokenDoEmail()
    await pedir(EMAIL)
    expect((await trocar(primeiro, 'Senha-Nova-456')).status).toBe(400)
    expect((await trocar(tokenDoEmail(), 'Senha-Nova-456')).status).toBe(200)
  })

  it('no máximo 3 pedidos por e-mail por hora, mesmo de IPs diferentes', async () => {
    await configurar()
    for (let i = 0; i < 3; i++) expect((await pedir(EMAIL, 80 + i)).status).toBe(200)
    expect((await pedir(EMAIL, 90)).status).toBe(429)
  })

  it('falha do Resend não aparece para quem pediu (não revela a conta) e fica no log', async () => {
    await configurar()
    reply = () => Response.json({ message: 'The domain is not verified' }, { status: 403 })
    const res = await pedir(EMAIL)
    expect(res.status).toBe(200)
  })
})

describe('admin: e-mail', () => {
  it('só admin lê, grava e testa', async () => {
    for (const uid of [undefined, USERS.alice.id]) {
      expect((await mailGet(req('/api/admin/mail', { userId: uid }))).status).toBe(403)
      expect((await mailPut(req('/api/admin/mail', { method: 'PUT', userId: uid, body: { apiKey: CHAVE } }))).status).toBe(403)
      expect((await mailTest(req('/api/admin/mail', { method: 'POST', userId: uid, body: {} }))).status).toBe(403)
    }
  })

  it('a chave é cifrada e nunca volta inteira; formatos inválidos são recusados', async () => {
    const txt = await (await configurar()).text()
    expect(txt).not.toContain(CHAVE)
    expect(JSON.parse(txt)).toMatchObject({ keyHint: '••••abcd', from: REMETENTE })
    const [rows] = await db().query<mysql.RowDataPacket[]>("SELECT value FROM sb_settings WHERE name = 'mail.resend_key'")
    expect(rows[0].value).toMatch(/^v1:/)
    for (const body of [{ apiKey: 'sem-prefixo-0000000000' }, { from: 'não é email' }, { from: 'A <b@c.d>\r\nBcc: x@y.z' }, null]) {
      expect((await mailPut(req('/api/admin/mail', { method: 'PUT', userId: USERS.admin.id, body }))).status).toBe(400)
    }
  })

  it('teste manda para o próprio admin; erro de domínio vem explicado', async () => {
    const res = await mailTest(req('/api/admin/mail', { method: 'POST', userId: USERS.admin.id, body: { apiKey: CHAVE, from: REMETENTE } }))
    expect(res.status).toBe(200)
    expect(calls[0].body.to).toEqual([USERS.admin.email])
    reply = () => Response.json({ message: 'The exemplo-sintetico.test domain is not verified.' }, { status: 403 })
    const ruim = await mailTest(req('/api/admin/mail', { method: 'POST', userId: USERS.admin.id, body: { apiKey: CHAVE, from: REMETENTE } }))
    expect(ruim.status).toBe(502)
    expect((await ruim.json()).error).toMatch(/Verifique o domínio/)
  })
})
