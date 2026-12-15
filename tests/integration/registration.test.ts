// Tarefa 1.3 — administração e cadastro pessoal, contra second_brain_test.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type mysql from 'mysql2/promise'
import { GET as registerStatus, POST as register } from '@/app/api/auth/register/route'
import { POST as login } from '@/app/api/auth/login/route'
import { PATCH as profile } from '@/app/api/auth/profile/route'
import { GET as regGet, PUT as regPut } from '@/app/api/admin/registration/route'
import { GET as usersGet } from '@/app/api/admin/users/route'
import { DELETE as userDelete, PATCH as userPatch } from '@/app/api/admin/users/[id]/route'
import { GET as aiGet, PUT as aiPut } from '@/app/api/admin/ai-settings/route'
import { POST as aiTest } from '@/app/api/admin/ai-settings/test/route'
import { GET as embGet, POST as embPost } from '@/app/api/admin/embeddings/route'
import { getUserByEmail } from '@/lib/auth'
import { getRegistrationMode } from '@/lib/registration'
import { db } from '@/lib/db'
import { SEED_PASSWORD, TEST_JWT_SECRET } from '../setup/test-env'
import { req, routeCtx, sessionCookie, USERS } from './helpers'
import { _resetAllRateLimits } from '@/lib/rateLimit'

const SENHA = 'Senha-Cadastro-123'
const novo = (prefix: string) => `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@example.test`
const cadastrar = (body: Record<string, unknown>) => register(req('/api/auth/register', { method: 'POST', body }))
const entrar = (email: string, password = SENHA) => login(req('/api/auth/login', { method: 'POST', body: { email, password } }))
const setMode = async (mode: string | null) => {
  if (mode === null) await db().execute("DELETE FROM sb_settings WHERE name = 'auth.registration'")
  else await regPut(req('/x', { method: 'PUT', userId: USERS.admin.id, body: { mode } }))
}

afterEach(() => vi.unstubAllEnvs())
// Estes testes medem o cadastro, não o limite por IP (Tarefa 1.7, testado em rate-limits.test.ts).
beforeEach(() => _resetAllRateLimits())
afterAll(async () => {
  await setMode(null)
  await db().execute("DELETE FROM sb_users WHERE email LIKE 'cad.%' OR email LIKE 'boot.%' OR email LIKE 'outro.%'")
})

describe('usuário autorizado, pendente e desativado', () => {
  it('ativo entra; pendente e desativado recebem 403 sem sessão', async () => {
    expect((await entrar(USERS.alice.email, SEED_PASSWORD)).status).toBe(200)
    for (const u of [USERS.pendente, USERS.desativado]) {
      const res = await entrar(u.email, SEED_PASSWORD)
      expect(res.status).toBe(403)
      expect(res.cookies.get('sb_session')).toBeUndefined()
    }
  })
})

describe('cadastro aberto (padrão)', () => {
  beforeAll(() => setMode(null))

  it('cria conta PENDENTE comum, ignorando papel/status/plano enviados pelo cliente', async () => {
    const email = novo('cad')
    const res = await cadastrar({ name: 'Tentativa', email, password: SENHA, role: 'admin', status: 'active', plan: 'pro' })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ pending: true })
    expect(res.cookies.get('sb_session')).toBeUndefined()
    expect(await getUserByEmail(email)).toMatchObject({ role: 'user', status: 'pending', plan: 'free' })
    expect((await entrar(email)).status).toBe(403) // aguardando aprovação
  })

  it('e-mail já cadastrado: mesma resposta, nada criado, nada revelado', async () => {
    const res = await cadastrar({ name: 'Alice de novo', email: USERS.alice.email, password: SENHA })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ pending: true })
    expect(await getUserByEmail(USERS.alice.email)).toMatchObject({ role: 'user', status: 'active' })
    expect((await entrar(USERS.alice.email, SEED_PASSWORD)).status).toBe(200) // senha original intacta
  })

  it('status público informa aberto', async () => {
    expect(await (await registerStatus()).json()).toEqual({ open: true })
  })
})

describe('cadastro desativado', () => {
  afterAll(() => setMode(null))

  it('admin fecha: cadastro → 403 sem criar conta; status público informa fechado', async () => {
    const res = await regPut(req('/x', { method: 'PUT', userId: USERS.admin.id, body: { mode: 'closed' } }))
    expect(await res.json()).toEqual({ mode: 'closed', source: 'admin' })
    const email = novo('cad')
    const r = await cadastrar({ name: 'Fechado', email, password: SENHA })
    expect(r.status).toBe(403)
    expect(await getUserByEmail(email)).toBeNull()
    expect(await (await registerStatus()).json()).toEqual({ open: false })
  })

  it('REGISTRATION_MODE no env vale quando o admin não escolheu; a escolha do admin vence', async () => {
    await setMode(null)
    expect(await getRegistrationMode({ REGISTRATION_MODE: 'closed' })).toEqual({ mode: 'closed', source: 'env' })
    expect(await getRegistrationMode({})).toEqual({ mode: 'open', source: 'default' })
    await setMode('open')
    expect(await getRegistrationMode({ REGISTRATION_MODE: 'closed' })).toEqual({ mode: 'open', source: 'admin' })
  })

  it('modo inválido → 400', async () => {
    expect((await regPut(req('/x', { method: 'PUT', userId: USERS.admin.id, body: { mode: 'tanto-faz' } }))).status).toBe(400)
  })
})

describe('tentativa de elevação de privilégios', () => {
  it('perfil ignora papel/status/plano no corpo', async () => {
    const { cookie } = await sessionCookie(TEST_JWT_SECRET, USERS.bob.id)
    const res = await profile(req('/api/auth/profile', { method: 'PATCH', cookie, body: { name: 'Bob Sintético', role: 'admin', status: 'active', plan: 'pro' } }))
    expect(res.status).toBe(200)
    expect(await getUserByEmail(USERS.bob.email)).toMatchObject({ role: 'user', plan: 'free' })
  })

  it('usuário comum, pendente, desativado e anônimo → 403 em TODAS as rotas administrativas', async () => {
    const calls = (userId?: string) => [
      usersGet(req('/x', { userId })),
      userPatch(req('/x', { method: 'PATCH', userId, body: { role: 'admin' } }), routeCtx(USERS.bob.id)),
      userDelete(req('/x', { method: 'DELETE', userId }), routeCtx(USERS.bob.id)),
      regGet(req('/x', { userId })),
      regPut(req('/x', { method: 'PUT', userId, body: { mode: 'open' } })),
      aiGet(req('/x', { userId })),
      aiPut(req('/x', { method: 'PUT', userId, body: { defaultProvider: 'openai' } })),
      aiTest(req('/x', { method: 'POST', userId, body: { provider: 'openai' } })),
      embGet(req('/x', { userId })),
      embPost(req('/x', { method: 'POST', userId })),
    ]
    for (const userId of [USERS.bob.id, USERS.pendente.id, USERS.desativado.id, undefined]) {
      const statuses = (await Promise.all(calls(userId))).map((r) => r.status)
      expect(statuses, `userId=${userId}`).toEqual(Array(10).fill(403))
    }
    expect(await getUserByEmail(USERS.bob.email)).toMatchObject({ role: 'user' })
  })

  it('admin não remove o próprio acesso nem se desativa; último admin não pode ser excluído', async () => {
    expect((await userPatch(req('/x', { method: 'PATCH', userId: USERS.admin.id, body: { role: 'user' } }), routeCtx(USERS.admin.id))).status).toBe(400)
    expect((await userPatch(req('/x', { method: 'PATCH', userId: USERS.admin.id, body: { status: 'disabled' } }), routeCtx(USERS.admin.id))).status).toBe(400)
    expect((await userDelete(req('/x', { method: 'DELETE', userId: USERS.admin.id }), routeCtx(USERS.admin.id))).status).toBe(400)
  })
})

describe('primeiro administrador (banco sem usuários)', () => {
  // Esvazia sb_users só durante este bloco e restaura tudo depois (banco de teste local).
  beforeAll(async () => {
    await db().query('DROP TABLE IF EXISTS sb_users_backup_test')
    await db().query('CREATE TABLE sb_users_backup_test AS SELECT * FROM sb_users')
    await db().query('DELETE FROM sb_users')
  })
  afterAll(async () => {
    await db().query('DELETE FROM sb_users')
    await db().query('INSERT INTO sb_users SELECT * FROM sb_users_backup_test')
    await db().query('DROP TABLE sb_users_backup_test')
  })
  const admins = async () => {
    const [rows] = await db().query<mysql.RowDataPacket[]>("SELECT COUNT(*) AS c FROM sb_users WHERE role = 'admin'")
    return Number(rows[0].c)
  }

  it('sem ADMIN_BOOTSTRAP_EMAIL: o primeiro visitante NÃO vira admin (403, nada criado)', async () => {
    vi.stubEnv('ADMIN_BOOTSTRAP_EMAIL', '')
    const res = await cadastrar({ name: 'Visitante', email: novo('outro'), password: SENHA })
    expect(res.status).toBe(403)
    const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS c FROM sb_users')
    expect(Number(rows[0].c)).toBe(0)
  })

  it('com ADMIN_BOOTSTRAP_EMAIL: outro e-mail continua recusado', async () => {
    vi.stubEnv('ADMIN_BOOTSTRAP_EMAIL', 'dono@example.test')
    expect((await cadastrar({ name: 'Visitante', email: novo('outro'), password: SENHA })).status).toBe(403)
    expect(await admins()).toBe(0)
  })

  it('tentativas SIMULTÂNEAS: exatamente um administrador é criado', async () => {
    const dono = novo('boot')
    vi.stubEnv('ADMIN_BOOTSTRAP_EMAIL', dono.toUpperCase()) // comparação sem diferenciar maiúsculas
    // Cada tentativa de um IP diferente (atacantes distintos): o que se mede aqui é a trava.
    const de = (i: number, body: Record<string, unknown>) => {
      const r = req('/api/auth/register', { method: 'POST', body })
      r.headers.set('x-real-ip', `198.51.100.${i + 1}`)
      return register(r)
    }
    const pedidos = [
      ...Array.from({ length: 4 }, (_, i) => de(i, { name: 'Dono', email: dono, password: SENHA })),
      ...Array.from({ length: 4 }, (_, i) => de(i + 4, { name: 'Intruso', email: novo('outro'), password: SENHA })),
    ]
    const res = await Promise.all(pedidos)
    expect(res.map((r) => r.status).filter((st) => st !== 200 && st !== 403)).toEqual([]) // sem erro 500 na corrida
    expect(res.filter((r) => r.status === 200 && r.cookies.get('sb_session')?.value).length).toBe(1)
    expect(await admins()).toBe(1)
    expect(await getUserByEmail(dono)).toMatchObject({ role: 'admin', status: 'active' })
    const [rows] = await db().query<mysql.RowDataPacket[]>("SELECT COUNT(*) AS c FROM sb_users WHERE role = 'admin' OR status = 'active'")
    expect(Number(rows[0].c)).toBe(1) // intrusos, se criados, ficaram pendentes
  })
})
