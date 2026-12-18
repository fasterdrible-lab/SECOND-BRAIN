// Tarefa 1.7 — limites de requisição por rota, cotas diárias (no banco), CSRF e cookies seguros.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as login } from '@/app/api/auth/login/route'
import { POST as register } from '@/app/api/auth/register/route'
import { POST as recover } from '@/app/api/auth/recover/route'
import { PATCH as profile } from '@/app/api/auth/profile/route'
import { POST as ingest } from '@/app/api/ingest/route'
import { POST as ingestUrl } from '@/app/api/ingest/url/route'
import { POST as upload } from '@/app/api/upload/route'
import { POST as audio } from '@/app/api/ingest/audio/route'
import { proxy } from '@/proxy'
import { db } from '@/lib/db'
import { deleteFragment, readKnowledgeLight } from '@/lib/knowledge'
import { _resetAllRateLimits } from '@/lib/rateLimit'
import { consumeQuota, readUsage } from '@/lib/usageQuota'
import { SEED_PASSWORD, TEST_JWT_SECRET } from '../setup/test-env'
import { req, sessionCookie, USERS } from './helpers'

const SENHA_ERRADA = 'senha-incorreta-de-teste'
const deIp = (r: NextRequest, ip: string) => { r.headers.set('x-real-ip', ip); return r }
const tentarLogin = (email: string, password: string, ip = '198.51.100.10') =>
  login(deIp(req('/api/auth/login', { method: 'POST', body: { email, password } }), ip))

beforeAll(async () => { await readUsage(USERS.bob.id) }) // cria sb_usage_daily (o reset dos testes a apaga)
beforeEach(() => _resetAllRateLimits())
afterEach(() => vi.unstubAllEnvs())
afterAll(async () => {
  await db().execute('DELETE FROM sb_usage_daily WHERE user_id IN (?, ?, ?)', [USERS.alice.id, USERS.bob.id, USERS.admin.id])
})

describe('login', () => {
  it('10 senhas erradas no mesmo e-mail → a 11ª tentativa recebe 429 com Retry-After, até com a senha certa', async () => {
    for (let i = 0; i < 10; i++) expect((await tentarLogin(USERS.alice.email, SENHA_ERRADA)).status).toBe(401)
    const bloqueado = await tentarLogin(USERS.alice.email, SEED_PASSWORD)
    expect(bloqueado.status).toBe(429)
    expect(Number(bloqueado.headers.get('Retry-After'))).toBeGreaterThan(800) // ~15 min
    expect((await bloqueado.json()).error).toMatch(/Muitas tentativas/)
  })

  it('o limite por e-mail vale de qualquer IP (troca de IP não ajuda)', async () => {
    for (let i = 0; i < 10; i++) await tentarLogin(USERS.alice.email, SENHA_ERRADA, `203.0.113.${i + 1}`)
    expect((await tentarLogin(USERS.alice.email, SENHA_ERRADA, '203.0.113.200')).status).toBe(429)
  })

  it('maiúsculas no e-mail não criam um contador novo', async () => {
    for (let i = 0; i < 10; i++) await tentarLogin(USERS.alice.email, SENHA_ERRADA)
    expect((await tentarLogin(USERS.alice.email.toUpperCase(), SENHA_ERRADA)).status).toBe(429)
  })

  it('logins certos não contam; acertar zera as falhas do e-mail', async () => {
    for (let i = 0; i < 9; i++) await tentarLogin(USERS.alice.email, SENHA_ERRADA)
    expect((await tentarLogin(USERS.alice.email, SEED_PASSWORD)).status).toBe(200)
    for (let i = 0; i < 9; i++) expect((await tentarLogin(USERS.alice.email, SENHA_ERRADA)).status).toBe(401)
    for (let i = 0; i < 12; i++) expect((await tentarLogin(USERS.bob.email, SEED_PASSWORD, '198.51.100.77')).status).toBe(200)
  })

  it('20 falhas do mesmo IP em e-mails diferentes → 429 para esse IP; outro IP segue normal', async () => {
    for (let i = 0; i < 20; i++) await tentarLogin(`ninguem${i}@example.test`, SENHA_ERRADA, '198.51.100.20')
    expect((await tentarLogin(USERS.bob.email, SEED_PASSWORD, '198.51.100.20')).status).toBe(429)
    expect((await tentarLogin(USERS.bob.email, SEED_PASSWORD, '198.51.100.21')).status).toBe(200)
  })

  it('CF-Connecting-IP forjado numa conexão direta não escapa do limite por IP', async () => {
    for (let i = 0; i < 20; i++) {
      const r = deIp(req('/api/auth/login', { method: 'POST', body: { email: `x${i}@example.test`, password: SENHA_ERRADA } }), '203.0.113.50')
      r.headers.set('cf-connecting-ip', `192.0.2.${i + 1}`)
      await login(r)
    }
    const r = deIp(req('/api/auth/login', { method: 'POST', body: { email: 'y@example.test', password: SENHA_ERRADA } }), '203.0.113.50')
    r.headers.set('cf-connecting-ip', '192.0.2.250')
    expect((await login(r)).status).toBe(429)
  })

  it('e-mail inexistente e senha errada: mesma resposta', async () => {
    const a = await tentarLogin('nao-existe@example.test', SENHA_ERRADA)
    const b = await tentarLogin(USERS.bob.email, SENHA_ERRADA)
    expect([a.status, b.status]).toEqual([401, 401])
    expect(await a.json()).toEqual(await b.json())
  })
})

describe('cadastro, recuperação e troca de senha', () => {
  it('cadastro: 5 por hora por IP; a 6ª → 429 (antes de qualquer gravação)', async () => {
    const tentar = () => register(deIp(req('/api/auth/register', { method: 'POST', body: { name: 'x', email: 'a@b.co', password: '1' } }), '198.51.100.30'))
    for (let i = 0; i < 5; i++) expect((await tentar()).status).toBe(400) // dados inválidos, mas contam
    expect((await tentar()).status).toBe(429)
  })

  it('recuperação: 5 por hora por IP; a 6ª → 429', async () => {
    // E-mails diferentes: o limite por e-mail (3) é testado em api-recover. Sem Resend configurado a resposta é 503.
    const tentar = (i: number) => recover(deIp(req('/api/auth/recover', { method: 'POST', body: { email: `alguem${i}@example.test` } }), '198.51.100.31'))
    for (let i = 0; i < 5; i++) expect((await tentar(i)).status).not.toBe(429)
    expect((await tentar(5)).status).toBe(429)
  })

  it('troca de senha: 5 senhas atuais erradas → a 6ª → 429, mesmo a certa; nome continua editável', async () => {
    const { cookie } = await sessionCookie(TEST_JWT_SECRET, USERS.bob.id)
    const trocar = (atual: string) => profile(req('/api/auth/profile', { method: 'PATCH', cookie, body: { currentPassword: atual, newPassword: 'Nova-Senha-123' } }))
    for (let i = 0; i < 5; i++) expect((await trocar(SENHA_ERRADA)).status).toBe(401)
    expect((await trocar(SEED_PASSWORD)).status).toBe(429)
    const [[u]] = await db().query<import('mysql2').RowDataPacket[]>('SELECT name FROM sb_users WHERE id = ?', [USERS.bob.id])
    expect((await profile(req('/api/auth/profile', { method: 'PATCH', cookie, body: { name: u.name } }))).status).toBe(200)
  })
})

describe('importações e áudio', () => {
  it('texto: 20 por minuto por usuário; a 21ª → 429; outro usuário não é afetado', async () => {
    const tentar = (userId: string) => ingest(req('/api/ingest', { method: 'POST', userId, body: { text: '' } }))
    for (let i = 0; i < 20; i++) expect((await tentar(USERS.bob.id)).status).toBe(400)
    expect((await tentar(USERS.bob.id)).status).toBe(429)
    expect((await tentar(USERS.alice.id)).status).toBe(400)
  })

  it('arquivo, URL e YouTube somam no mesmo limite de 20 por minuto', async () => {
    for (let i = 0; i < 20; i++) {
      expect((await ingestUrl(req('/api/ingest/url', { method: 'POST', userId: USERS.bob.id, body: { url: '' } }))).status).toBe(400)
    }
    const form = new FormData()
    form.set('file', new File(['texto'], 'a.txt'))
    const res = await upload(new NextRequest('http://localhost/api/upload', { method: 'POST', headers: { 'x-user-id': USERS.bob.id }, body: form }))
    expect(res.status).toBe(429)
  })

  it('áudio: 5 a cada 10 minutos por usuário; o 6º → 429', async () => {
    const tentar = () => audio(new NextRequest('http://localhost/api/ingest/audio', { method: 'POST', headers: { 'x-user-id': USERS.bob.id }, body: new FormData() }))
    for (let i = 0; i < 5; i++) expect((await tentar()).status).toBe(400)
    const res = await tentar()
    expect(res.status).toBe(429)
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(500)
  })

  it('áudio acima de 19 MB → 413 já pelo Content-Length, sem ler o corpo', async () => {
    const r = new NextRequest('http://localhost/api/ingest/audio', {
      method: 'POST', headers: { 'x-user-id': USERS.bob.id, 'content-length': String(25 * 1024 * 1024), 'content-type': 'multipart/form-data; boundary=x' }, body: 'x',
    })
    const spy = vi.spyOn(r, 'formData')
    const res = await audio(r)
    expect(res.status).toBe(413)
    expect(spy).not.toHaveBeenCalled()
  })
})

describe('cota diária (controle de consumo das APIs pagas)', () => {
  const texto = (n: number) => `Anotação sintética de cota número ${n}, longa o bastante para virar um fragmento de conhecimento.`

  it('dentro da cota passa; ao esgotar → 429 com mensagem clara; fica gravado no banco', async () => {
    vi.stubEnv('QUOTA_DAILY_IMPORTS', '2')
    await db().execute("DELETE FROM sb_usage_daily WHERE user_id = ? AND kind = 'import'", [USERS.bob.id])
    const marca = `cota-${Date.now()}`
    for (let i = 1; i <= 2; i++) {
      const r = await ingest(req('/api/ingest', { method: 'POST', userId: USERS.bob.id, body: { text: `${marca} ${texto(i)}` } }))
      expect(r.status).toBe(200)
    }
    const r3 = await ingest(req('/api/ingest', { method: 'POST', userId: USERS.bob.id, body: { text: `${marca} ${texto(3)}` } }))
    expect(r3.status).toBe(429)
    expect((await r3.json()).error).toMatch(/Limite diário de 2 importações/)
    expect((await readUsage(USERS.bob.id)).import).toBe(2)
    // A recusa não salvou nada.
    const salvos = (await readKnowledgeLight(USERS.bob.id)).fragments.filter((f) => f.text.includes(marca))
    expect(salvos).toHaveLength(2)
    for (const f of salvos) await deleteFragment(f.id, USERS.bob.id)
  })

  it('administrador não tem cota', async () => {
    vi.stubEnv('QUOTA_DAILY_IMPORTS', '1')
    for (let i = 0; i < 3; i++) expect((await consumeQuota(USERS.admin.id, 'import', 'admin')).ok).toBe(true)
  })

  it('pedidos SIMULTÂNEOS não passam da cota', async () => {
    vi.stubEnv('QUOTA_DAILY_QUERIES', '3')
    await db().execute("DELETE FROM sb_usage_daily WHERE user_id = ? AND kind = 'query'", [USERS.alice.id])
    const res = await Promise.all(Array.from({ length: 12 }, () => consumeQuota(USERS.alice.id, 'query', 'user')))
    expect(res.filter((r) => r.ok)).toHaveLength(3)
    expect((await readUsage(USERS.alice.id)).query).toBe(3)
  })

  it('a cota renova no dia seguinte (horário de Brasília)', async () => {
    vi.stubEnv('QUOTA_DAILY_AUDIO', '1')
    const hoje = new Date('2026-12-20T15:00:00Z')
    const amanha = new Date('2026-12-21T03:30:00Z') // 00:30 em Brasília
    await db().execute("DELETE FROM sb_usage_daily WHERE user_id = ? AND kind = 'audio'", [USERS.alice.id])
    expect((await consumeQuota(USERS.alice.id, 'audio', 'user', hoje)).ok).toBe(true)
    expect((await consumeQuota(USERS.alice.id, 'audio', 'user', hoje)).ok).toBe(false)
    expect((await consumeQuota(USERS.alice.id, 'audio', 'user', amanha)).ok).toBe(true)
  })

  it('0 = sem limite', async () => {
    vi.stubEnv('QUOTA_DAILY_IMPORTS', '0')
    for (let i = 0; i < 5; i++) expect((await consumeQuota(USERS.bob.id, 'import', 'user')).ok).toBe(true)
  })
})

describe('CSRF (no proxy)', () => {
  const comOrigem = (path: string, method: string, headers: Record<string, string>) => {
    const r = req(path, { method, body: method === 'GET' ? undefined : {} })
    for (const [k, v] of Object.entries(headers)) r.headers.set(k, v)
    return proxy(r)
  }

  it.each([
    ['/api/auth/login', 'POST', { origin: 'https://site-malicioso.example' }],
    ['/api/auth/register', 'POST', { origin: 'https://site-malicioso.example' }],
    ['/api/fragments', 'DELETE', { origin: 'https://site-malicioso.example' }],
    ['/api/ingest', 'POST', { 'sec-fetch-site': 'cross-site' }],
    ['/api/history', 'DELETE', { 'sec-fetch-site': 'same-site' }], // subdomínio também não
    ['/api/auth/login', 'POST', { origin: 'null' }],
  ])('%s %s de outra origem → 403', async (path, method, headers) => {
    const res = await comOrigem(path, method, headers)
    expect(res.status).toBe(403)
  })

  it('mesma origem passa pela checagem (login segue para a rota)', async () => {
    const res = await comOrigem('/api/auth/login', 'POST', { origin: 'http://localhost', host: 'localhost', 'sec-fetch-site': 'same-origin' })
    expect(res.headers.get('x-middleware-next')).toBe('1')
  })

  it('sem Origin nem Sec-Fetch-Site (curl, scripts) passa — a sessão ainda é exigida', async () => {
    expect((await comOrigem('/api/auth/login', 'POST', {})).headers.get('x-middleware-next')).toBe('1')
    expect((await comOrigem('/api/fragments', 'DELETE', {})).status).toBe(401)
  })

  it('GET de outra origem não é bloqueado por CSRF (só lê; segue a regra de sessão)', async () => {
    expect((await comOrigem('/api/fragments', 'GET', { origin: 'https://site-malicioso.example' })).status).toBe(401)
  })
})

describe('cookie de sessão seguro', () => {
  it('em produção: httpOnly, Secure, SameSite=Lax, path /', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const res = await tentarLogin(USERS.bob.email, SEED_PASSWORD, '198.51.100.90')
    expect(res.status).toBe(200)
    const set = res.headers.get('set-cookie') ?? ''
    expect(set).toMatch(/sb_session=/)
    expect(set).toMatch(/HttpOnly/i)
    expect(set).toMatch(/Secure/i)
    expect(set).toMatch(/SameSite=Lax/i)
    expect(set).toMatch(/Path=\//i)
  })
})
