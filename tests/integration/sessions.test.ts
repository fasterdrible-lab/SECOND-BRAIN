// Tarefa 1.2 — sessões revogáveis, contra second_brain_test.
// Usa um usuário descartável criado aqui (os do seed não são alterados).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { POST as login } from '@/app/api/auth/login/route'
import { POST as logout } from '@/app/api/auth/logout/route'
import { GET as me } from '@/app/api/auth/me/route'
import { PATCH as profile } from '@/app/api/auth/profile/route'
import { GET as sessionsGet, POST as sessionsPost } from '@/app/api/auth/sessions/route'
import { DELETE as sessionDelete } from '@/app/api/auth/sessions/[id]/route'
import { PATCH as adminPatch } from '@/app/api/admin/users/[id]/route'
import { createUser, deleteUser, updateUserAccess } from '@/lib/auth'
import { db } from '@/lib/db'
import { proxy } from '@/proxy'
import { TEST_JWT_SECRET } from '../setup/test-env'
import { req, routeCtx, sessionCookie, USERS } from './helpers'

const EMAIL = `sessao.${Date.now()}@example.test`
const SENHA = 'Senha-Sessao-123'
const SENHA_NOVA = 'Senha-Sessao-456'
let userId = ''

/** Faz login de verdade e devolve o cookie e o sid (como um aparelho). */
async function entrar(password = SENHA) {
  const res = await login(req('/api/auth/login', { method: 'POST', body: { email: EMAIL, password } }))
  if (res.status !== 200) return { status: res.status, cookie: '', sid: '' }
  const cookie = `sb_session=${res.cookies.get('sb_session')?.value}`
  const pass = await proxy(req('/api/fragments', { cookie }))
  return { status: res.status, cookie, sid: pass.headers.get('x-middleware-request-x-session-id') ?? '' }
}
const acesso = async (cookie: string) => (await proxy(req('/api/fragments', { cookie }))).status
const PASSA = 200 // NextResponse.next()

beforeAll(async () => {
  const u = await createUser('Usuário Sessão', EMAIL, SENHA, { role: 'user', status: 'active', plan: 'free' })
  userId = u.id
})
afterAll(async () => {
  await deleteUser(userId)
})

describe('logout efetivo', () => {
  it('depois do logout o MESMO token é recusado (mesmo se alguém tiver copiado o cookie)', async () => {
    const a = await entrar()
    expect(await acesso(a.cookie)).toBe(PASSA)
    const res = await logout(req('/api/auth/logout', { method: 'POST', cookie: a.cookie }))
    expect(res.status).toBe(200)
    expect(res.cookies.get('sb_session')?.value).toBe('')
    expect(await acesso(a.cookie)).toBe(401)
    expect((await me(req('/api/auth/me', { cookie: a.cookie }))).status).toBe(401)
  })
  it('logout sem cookie ou com lixo responde ok e não quebra', async () => {
    expect((await logout(req('/api/auth/logout', { method: 'POST' }))).status).toBe(200)
    expect((await logout(req('/api/auth/logout', { method: 'POST', cookie: 'sb_session=lixo' }))).status).toBe(200)
  })
})

describe('manter conectado (Tarefa 2.3)', () => {
  const entrarCom = (extra: object) => login(req('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: SENHA, ...extra } }))
  const horasNoBanco = async (cookie: string) => {
    const sid = (await proxy(req('/api/fragments', { cookie }))).headers.get('x-middleware-request-x-session-id')
    const [rows] = await db().query('SELECT TIMESTAMPDIFF(MINUTE, NOW(), expires_at) AS m FROM sb_sessions WHERE id = ?', [sid])
    return Math.round(Number((rows as { m: number }[])[0].m) / 60)
  }
  it('marcado (ou não informado): cookie de 30 dias e 30 dias no banco', async () => {
    for (const extra of [{ remember: true }, {}]) {
      const c = (await entrarCom(extra)).cookies.get('sb_session')!
      expect(c.maxAge).toBe(30 * 86_400)
      expect(await horasNoBanco(`sb_session=${c.value}`)).toBe(720)
    }
  })
  it('desmarcado: cookie sem data, 24 h no banco, e trocar o nome NÃO transforma em sessão longa', async () => {
    const c = (await entrarCom({ remember: false })).cookies.get('sb_session')!
    expect(c.maxAge).toBeUndefined()
    const cookie = `sb_session=${c.value}`
    expect(await horasNoBanco(cookie)).toBe(24)
    const r = await profile(req('/api/auth/profile', { method: 'PATCH', cookie, body: { name: 'Usuário Sessão' } }))
    expect(r.status).toBe(200)
    expect(r.cookies.get('sb_session')!.maxAge).toBeUndefined()
    expect(await horasNoBanco(`sb_session=${r.cookies.get('sb_session')!.value}`)).toBe(24)
  })
  it('o Proxy guarda a tela pedida ao mandar para o login', async () => {
    expect((await proxy(req('/memoria?x=1'))).headers.get('location')).toBe('http://localhost/login?next=%2Fmemoria%3Fx%3D1')
    expect((await proxy(req('/'))).headers.get('location')).toBe('http://localhost/login')
    // Atalho "Falar com o SB" do aplicativo: depois do login, volta já ouvindo.
    expect((await proxy(req('/?voz=1'))).headers.get('location')).toBe('http://localhost/login?next=%2F%3Fvoz%3D1')
  })
  it('o aplicativo Android consegue ler a prova de posse do site sem login', async () => {
    expect((await proxy(req('/.well-known/assetlinks.json'))).headers.get('location')).toBeNull()
  })
})

describe('gerenciar as próprias sessões', () => {
  it('lista só as sessões ativas do usuário, marcando a atual', async () => {
    const a = await entrar()
    const b = await entrar()
    const res = await sessionsGet(req('/api/auth/sessions', { userId, sessionId: a.sid }))
    const { sessions } = await res.json() as { sessions: { id: string; current: boolean }[] }
    expect(sessions.map((s) => s.id)).toEqual(expect.arrayContaining([a.sid, b.sid]))
    expect(sessions.filter((s) => s.current).map((s) => s.id)).toEqual([a.sid])
    const outro = await sessionsGet(req('/api/auth/sessions', { userId: USERS.bob.id, sessionId: 'x' }))
    expect(((await outro.json()).sessions as { id: string }[]).some((s) => s.id === a.sid)).toBe(false)
  })

  it('encerrar uma sessão: ela deixa de valer na hora; reutilizar → 401', async () => {
    const a = await entrar()
    const b = await entrar()
    const res = await sessionDelete(req(`/api/auth/sessions/${b.sid}`, { method: 'DELETE', userId, sessionId: a.sid }), routeCtx(b.sid))
    expect(res.status).toBe(200)
    expect(await acesso(b.cookie)).toBe(401)
    expect(await acesso(a.cookie)).toBe(PASSA)
    // Revogar de novo / reutilizar o id → 404
    expect((await sessionDelete(req('/x', { method: 'DELETE', userId, sessionId: a.sid }), routeCtx(b.sid))).status).toBe(404)
  })

  it('encerrar a sessão atual também apaga o cookie', async () => {
    const a = await entrar()
    const res = await sessionDelete(req('/x', { method: 'DELETE', userId, sessionId: a.sid }), routeCtx(a.sid))
    expect(await res.json()).toMatchObject({ ok: true, current: true })
    expect(res.cookies.get('sb_session')?.value).toBe('')
    expect(await acesso(a.cookie)).toBe(401)
  })

  it('não dá para encerrar sessão de outro usuário (404, e ela continua valendo)', async () => {
    const bob = await sessionCookie(TEST_JWT_SECRET, USERS.bob.id)
    const a = await entrar()
    const res = await sessionDelete(req('/x', { method: 'DELETE', userId, sessionId: a.sid }), routeCtx(bob.sid))
    expect(res.status).toBe(404)
    expect(await acesso(bob.cookie)).toBe(PASSA)
  })

  it('encerrar outras sessões mantém só a atual', async () => {
    const a = await entrar()
    const b = await entrar()
    const c = await entrar()
    const res = await sessionsPost(req('/api/auth/sessions', { method: 'POST', userId, sessionId: a.sid, body: { action: 'revoke-others' } }))
    expect((await res.json()).ended).toBeGreaterThanOrEqual(2)
    expect(await acesso(a.cookie)).toBe(PASSA)
    expect(await acesso(b.cookie)).toBe(401)
    expect(await acesso(c.cookie)).toBe(401)
    expect((await sessionsPost(req('/x', { method: 'POST', userId, sessionId: a.sid, body: { action: 'tudo' } }))).status).toBe(400)
  })
})

describe('alteração de senha', () => {
  it('pelo próprio usuário: as outras sessões caem, a atual continua; senha antiga deixa de entrar', async () => {
    const a = await entrar()
    const b = await entrar()
    const res = await profile(req('/api/auth/profile', { method: 'PATCH', cookie: a.cookie, body: { currentPassword: SENHA, newPassword: SENHA_NOVA } }))
    expect(res.status).toBe(200)
    expect((await res.json()).otherSessionsEnded).toBeGreaterThanOrEqual(1)
    const novoCookie = `sb_session=${res.cookies.get('sb_session')?.value}`
    expect(await acesso(novoCookie)).toBe(PASSA)
    expect(await acesso(b.cookie)).toBe(401)
    expect((await entrar(SENHA)).status).toBe(401)
    expect((await entrar(SENHA_NOVA)).status).toBe(200)
  })

  it('senha atual errada: nada muda e nenhuma sessão cai', async () => {
    const a = await entrar(SENHA_NOVA)
    const b = await entrar(SENHA_NOVA)
    const res = await profile(req('/api/auth/profile', { method: 'PATCH', cookie: a.cookie, body: { currentPassword: 'errada-123', newPassword: 'Outra-Senha-789' } }))
    expect(res.status).toBe(401)
    expect(await acesso(b.cookie)).toBe(PASSA)
  })

  it('redefinida pelo admin: TODAS as sessões do usuário caem', async () => {
    const a = await entrar(SENHA_NOVA)
    const res = await adminPatch(req('/x', { method: 'PATCH', userId: USERS.admin.id, body: { password: SENHA } }), routeCtx(userId))
    expect(res.status).toBe(200)
    expect((await res.json()).sessionsEnded).toBeGreaterThanOrEqual(1)
    expect(await acesso(a.cookie)).toBe(401)
    expect((await entrar(SENHA)).status).toBe(200)
  })
})

describe('admin redefine a PRÓPRIA senha', () => {
  it('a sessão de quem redefine continua; as outras do admin caem', async () => {
    const atual = await sessionCookie(TEST_JWT_SECRET, USERS.admin.id, { role: 'admin' })
    const outra = await sessionCookie(TEST_JWT_SECRET, USERS.admin.id, { role: 'admin' })
    const { SEED_PASSWORD } = await import('../setup/test-env')
    const res = await adminPatch(req('/x', { method: 'PATCH', userId: USERS.admin.id, sessionId: atual.sid, body: { password: SEED_PASSWORD } }), routeCtx(USERS.admin.id))
    expect(res.status).toBe(200)
    expect(await acesso(atual.cookie)).toBe(PASSA)
    expect(await acesso(outra.cookie)).toBe(401)
  })
})

describe('usuário desativado com token antes válido', () => {
  it('desativado pelo admin: bloqueado na hora e as sessões não voltam ao reativar', async () => {
    const a = await entrar()
    expect(await acesso(a.cookie)).toBe(PASSA)
    await adminPatch(req('/x', { method: 'PATCH', userId: USERS.admin.id, body: { status: 'disabled' } }), routeCtx(userId))
    expect(await acesso(a.cookie)).toBe(401)
    await adminPatch(req('/x', { method: 'PATCH', userId: USERS.admin.id, body: { status: 'active' } }), routeCtx(userId))
    expect(await acesso(a.cookie)).toBe(401) // revogada, não só suspensa
  })

  it('status alterado direto no banco (sem passar pela rota): o Proxy confere o status e bloqueia', async () => {
    const a = await entrar()
    await updateUserAccess(userId, { status: 'pending' })
    expect(await acesso(a.cookie)).toBe(401)
    await updateUserAccess(userId, { status: 'active' })
    expect(await acesso(a.cookie)).toBe(PASSA)
  })

  it('papel vem do banco: rebaixar um admin vale na próxima requisição, mesmo com token dizendo "admin"', async () => {
    await updateUserAccess(userId, { role: 'admin' })
    const a = await entrar()
    expect((await proxy(req('/api/fragments', { cookie: a.cookie }))).headers.get('x-middleware-request-x-user-role')).toBe('admin')
    await updateUserAccess(userId, { role: 'user' })
    expect((await proxy(req('/api/fragments', { cookie: a.cookie }))).headers.get('x-middleware-request-x-user-role')).toBe('user')
  })

  it('admin encerra todas as sessões de um usuário a pedido; não pode usar isso em si mesmo', async () => {
    const a = await entrar()
    const res = await adminPatch(req('/x', { method: 'PATCH', userId: USERS.admin.id, body: { revokeSessions: true } }), routeCtx(userId))
    expect((await res.json()).sessionsEnded).toBeGreaterThanOrEqual(1)
    expect(await acesso(a.cookie)).toBe(401)
    const self = await adminPatch(req('/x', { method: 'PATCH', userId: USERS.admin.id, body: { revokeSessions: true } }), routeCtx(USERS.admin.id))
    expect(self.status).toBe(400)
  })
})

describe('expiração de sessão', () => {
  it('sessão vencida no banco → 401, mesmo com o token ainda dentro do prazo', async () => {
    const a = await entrar()
    await db().execute('UPDATE sb_sessions SET expires_at = DATE_SUB(NOW(), INTERVAL 1 SECOND) WHERE id = ?', [a.sid])
    expect(await acesso(a.cookie)).toBe(401)
  })
  it('token vencido → 401, mesmo com a sessão viva no banco', async () => {
    const past = Math.floor(Date.now() / 1000) - 7200
    const { cookie } = await sessionCookie(TEST_JWT_SECRET, userId, { iat: past, exp: past + 60 })
    expect(await acesso(cookie)).toBe(401)
  })
  it('excluir o usuário apaga as sessões dele', async () => {
    const tmp = await createUser('Temporário', `tmp.${Date.now()}@example.test`, SENHA, { role: 'user', status: 'active', plan: 'free' })
    const { sid } = await sessionCookie(TEST_JWT_SECRET, tmp.id)
    await deleteUser(tmp.id)
    const [rows] = await db().query('SELECT id FROM sb_sessions WHERE id = ?', [sid])
    expect(rows).toEqual([])
  })
})
