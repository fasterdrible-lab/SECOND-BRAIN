// Testes de API: login, Proxy (guarda de acesso) e rotas protegidas, contra second_brain_test.
import { describe, expect, it, vi } from 'vitest'
import { POST as login } from '@/app/api/auth/login/route'
import { POST as register } from '@/app/api/auth/register/route'
import { GET as me } from '@/app/api/auth/me/route'
import { GET as fragmentsGet } from '@/app/api/fragments/route'
import { DELETE as fragmentDelete } from '@/app/api/fragments/[id]/route'
import { GET as adminUsers } from '@/app/api/admin/users/route'
import { proxy } from '@/proxy'
import { TEST_JWT_SECRET, SEED_PASSWORD } from '../setup/test-env'
import { req, routeCtx, sessionCookie, signToken, USERS } from './helpers'

// Senha incorreta usada de propósito nos testes de login (não é um segredo).
const SENHA_ERRADA = 'senha-incorreta-de-teste'
const now = () => Math.floor(Date.now() / 1000)
const claims = (sub: string, extra: Record<string, unknown> = {}) =>
  ({ sub, email: 'x@example.test', name: 'x', plan: 'free', role: 'user', iat: now(), exp: now() + 3600, ...extra })

describe('POST /api/auth/login', () => {
  it('credenciais válidas → 200 e cookie de sessão httpOnly', async () => {
    const res = await login(req('/api/auth/login', { method: 'POST', body: { email: USERS.alice.email, password: SEED_PASSWORD } }))
    expect(res.status).toBe(200)
    const cookie = res.cookies.get('sb_session')
    expect(cookie?.value.split('.')).toHaveLength(3)
    expect(cookie?.httpOnly).toBe(true)
  })
  it('senha errada → 401 com mensagem genérica', async () => {
    const res = await login(req('/api/auth/login', { method: 'POST', body: { email: USERS.alice.email, password: SENHA_ERRADA } }))
    expect(res.status).toBe(401)
    expect((await res.json()).error).toBe('E-mail ou senha incorretos')
  })
  it('e-mail inexistente → mesma resposta que senha errada (não revela cadastro)', async () => {
    const res = await login(req('/api/auth/login', { method: 'POST', body: { email: 'ninguem@example.test', password: SENHA_ERRADA } }))
    expect(res.status).toBe(401)
    expect((await res.json()).error).toBe('E-mail ou senha incorretos')
  })
  it('usuário pendente → 403 / desativado → 403', async () => {
    for (const u of [USERS.pendente, USERS.desativado]) {
      const res = await login(req('/api/auth/login', { method: 'POST', body: { email: u.email, password: SEED_PASSWORD } }))
      expect(res.status).toBe(403)
    }
  })
  it('campos vazios → 400', async () => {
    expect((await login(req('/api/auth/login', { method: 'POST', body: { email: '', password: '' } }))).status).toBe(400)
  })
})

describe('proxy (guarda de acesso)', () => {
  const api = (cookie?: string) => proxy(req('/api/fragments', { cookie }))

  it('sem cookie: API → 401, página → redireciona para /login', async () => {
    expect((await api()).status).toBe(401)
    const page = await proxy(req('/'))
    expect(page.status).toBe(307)
    expect(page.headers.get('location')).toContain('/login')
  })
  it('token válido com sessão viva passa e injeta x-user-id e x-session-id', async () => {
    const { sid, cookie } = await sessionCookie(TEST_JWT_SECRET, USERS.alice.id)
    const res = await api(cookie)
    expect(res.headers.get('x-middleware-next')).toBe('1')
    expect(res.headers.get('x-middleware-request-x-user-id')).toBe(USERS.alice.id)
    expect(res.headers.get('x-middleware-request-x-session-id')).toBe(sid)
  })
  it('token bem assinado mas sem sessão no banco (sid inexistente ou ausente) → 401', async () => {
    expect((await api(`sb_session=${signToken(TEST_JWT_SECRET, claims(USERS.alice.id, { sid: 'nao-existe' }))}`)).status).toBe(401)
    expect((await api(`sb_session=${signToken(TEST_JWT_SECRET, claims(USERS.alice.id))}`)).status).toBe(401)
  })
  it('token adulterado (payload trocado) → 401', async () => {
    const [h, , s] = signToken(TEST_JWT_SECRET, claims(USERS.alice.id)).split('.')
    const forjado = Buffer.from(JSON.stringify(claims(USERS.bob.id))).toString('base64url')
    expect((await api(`sb_session=${h}.${forjado}.${s}`)).status).toBe(401)
  })
  it('token expirado → 401', async () => {
    expect((await api(`sb_session=${signToken(TEST_JWT_SECRET, claims(USERS.alice.id, { exp: now() - 10 }))}`)).status).toBe(401)
  })
  it('S1: com JWT_SECRET definido, token forjado com o segredo padrão do código → 401', async () => {
    const forjado = signToken('second-brain-insecure-default', claims(USERS.admin.id, { role: 'admin' }))
    expect((await api(`sb_session=${forjado}`)).status).toBe(401)
  })
  it('cabeçalho x-user-id enviado pelo cliente é substituído pelo do token', async () => {
    const { cookie } = await sessionCookie(TEST_JWT_SECRET, USERS.alice.id)
    const r = req('/api/fragments', { userId: USERS.bob.id, cookie })
    const res = await proxy(r)
    expect(res.headers.get('x-middleware-request-x-user-id')).toBe(USERS.alice.id)
  })
})

describe('sessão real: cookie do login funciona no proxy e em /api/auth/me', () => {
  it('nome com acento (Alice Sintética) sobrevive à ida e volta do token', async () => {
    const res = await login(req('/api/auth/login', { method: 'POST', body: { email: USERS.alice.email, password: SEED_PASSWORD } }))
    const cookie = `sb_session=${res.cookies.get('sb_session')?.value}`
    const passou = await proxy(req('/api/fragments', { cookie }))
    expect(passou.headers.get('x-middleware-request-x-user-id')).toBe(USERS.alice.id)
    expect(passou.headers.get('x-middleware-request-x-user-role')).toBe('user')
    const eu = await me(req('/api/auth/me', { cookie }))
    expect(eu.status).toBe(200)
    expect((await eu.json()).user.id).toBe(USERS.alice.id)
  })
  it('token com alg diferente de HS256 → 401', async () => {
    const t = signToken(TEST_JWT_SECRET, claims(USERS.alice.id), { alg: 'HS512', typ: 'JWT' })
    expect((await proxy(req('/api/fragments', { cookie: `sb_session=${t}` }))).status).toBe(401)
  })
})

describe('sem JWT_SECRET no servidor → falha fechada', () => {
  const semSegredo = async (fn: () => Promise<void>) => {
    vi.stubEnv('JWT_SECRET', '')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try { await fn() } finally { vi.unstubAllEnvs(); log.mockRestore() }
  }

  it('login com credenciais válidas → 500 genérico, sem cookie e sem detalhes internos', () => semSegredo(async () => {
    const res = await login(req('/api/auth/login', { method: 'POST', body: { email: USERS.alice.email, password: SEED_PASSWORD } }))
    expect(res.status).toBe(500)
    expect(res.cookies.get('sb_session')).toBeUndefined()
    const { error } = await res.json()
    expect(error).toBe('Autenticação indisponível. Avise o administrador.')
    expect(error).not.toMatch(/JWT|secret/i)
  }))
  it('cadastro → 500 antes de criar qualquer usuário', () => semSegredo(async () => {
    const email = 'novo.sem.segredo@example.test'
    const res = await register(req('/api/auth/register', { method: 'POST', body: { name: 'Novo', email, password: 'Senha-Teste-123' } }))
    expect(res.status).toBe(500)
    vi.unstubAllEnvs()
    const depois = await login(req('/api/auth/login', { method: 'POST', body: { email, password: 'Senha-Teste-123' } }))
    expect(depois.status).toBe(401) // não existe
  }))
  it('proxy recusa token assinado com o segredo de teste, com o segredo padrão antigo e com segredo vazio', () => semSegredo(async () => {
    for (const segredo of [TEST_JWT_SECRET, 'second-brain-insecure-default', '']) {
      const t = signToken(segredo, claims(USERS.admin.id, { role: 'admin' }))
      expect((await proxy(req('/api/fragments', { cookie: `sb_session=${t}` }))).status).toBe(401)
    }
  }))
  it('/api/auth/me com token antes válido → 401', () => semSegredo(async () => {
    const t = signToken(TEST_JWT_SECRET, claims(USERS.alice.id))
    expect((await me(req('/api/auth/me', { cookie: `sb_session=${t}` }))).status).toBe(401)
  }))
})

describe('rotas protegidas (isolamento)', () => {
  it('GET /api/fragments devolve só os fragmentos do usuário', async () => {
    const res = await fragmentsGet(req('/api/fragments', { userId: USERS.bob.id }))
    const d = await res.json()
    expect(d.total).toBe(3)
    expect(d.fragments.every((f: { id: string }) => f.id.startsWith('syn-frag-b'))).toBe(true)
  })

  // BUG B9: apagar fragmento de outro usuário não apaga (correto), mas responde {"ok":true}.
  it.fails('B9: DELETE de fragmento alheio deve responder 404, não sucesso', async () => {
    const res = await fragmentDelete(req('/api/fragments/syn-frag-a1', { method: 'DELETE', userId: USERS.bob.id }), routeCtx('syn-frag-a1'))
    expect(res.status).toBe(404)
  })

  it('rota admin recusa usuário comum (403) e aceita admin ativo', async () => {
    expect((await adminUsers(req('/api/admin/users', { userId: USERS.alice.id }))).status).toBe(403)
    const res = await adminUsers(req('/api/admin/users', { userId: USERS.admin.id }))
    expect(res.status).toBe(200)
    expect((await res.json()).users.length).toBeGreaterThanOrEqual(5)
  })
})
