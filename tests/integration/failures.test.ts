// Tarefa 1.7 — falha de banco nas rotas: resposta genérica, sem detalhe interno, e log sem segredos.
// O erro simulado imita o do mysql2 (com a consulta SQL) e carrega e-mail, chave e senha.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { req, USERS } from './helpers'
import { FAKE_OPENAI_KEY } from '../helpers/fakeSecrets'

const SQL = "SELECT * FROM sb_fragments WHERE user_id = 'syn-user-bob' AND email = 'bob.sintetico@example.test'"
function erroDoBanco() {
  return Object.assign(
    new Error(`Access denied for user 'sb'@'172.20.0.1' (using password: YES) mysql://sb:SenhaDoBanco99@127.0.0.1:3307 key ${FAKE_OPENAI_KEY} bob.sintetico@example.test`),
    { code: 'ER_ACCESS_DENIED_ERROR', errno: 1045, sql: SQL, sqlMessage: 'Access denied' },
  )
}
const VAZAMENTOS = ['SenhaDoBanco99', FAKE_OPENAI_KEY, 'bob.sintetico@example.test', 'SELECT', 'Access denied', 'ER_ACCESS']

vi.mock('@/lib/knowledge', () => {
  const falha = async () => { throw erroDoBanco() }
  return { readKnowledge: falha, readKnowledgeLight: falha, saveFragments: falha, clearKnowledge: falha, deleteFragment: falha }
})
vi.mock('@/lib/aiProviders', async (orig) => ({
  ...(await orig<typeof import('@/lib/aiProviders')>()),
  resolveChatProvider: () => ({ ok: true, providerId: 'deepseek', label: 'Mock', modelName: 'mock', model: {} }),
}))
vi.mock('@/lib/aiSettings', () => ({ getAiEnv: async () => ({}) }))

const { GET: fragmentsGet, DELETE: fragmentsClear } = await import('@/app/api/fragments/route')
const { GET: exportGet } = await import('@/app/api/vault/export/route')
const { POST: ingest } = await import('@/app/api/ingest/route')
const { POST: query } = await import('@/app/api/query/route')
const { _resetAllRateLimits } = await import('@/lib/rateLimit')

let logs: string[] = []
beforeEach(() => {
  _resetAllRateLimits()
  logs = []
  const grava = (...a: unknown[]) => { logs.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x) ?? String(x))).join(' ')) }
  vi.spyOn(console, 'error').mockImplementation(grava)
  vi.spyOn(console, 'warn').mockImplementation(grava)
  vi.spyOn(console, 'log').mockImplementation(grava)
})
afterEach(() => vi.restoreAllMocks())

const texto = 'Anotação sintética longa o bastante para virar um fragmento de conhecimento do Bob.'

describe('banco fora do ar / credencial recusada', () => {
  it.each([
    ['GET /api/fragments', () => fragmentsGet(req('/api/fragments', { userId: USERS.bob.id }))],
    ['DELETE /api/fragments', () => fragmentsClear(req('/api/fragments', { method: 'DELETE', userId: USERS.bob.id }))],
    ['GET /api/vault/export', () => exportGet(req('/api/vault/export', { userId: USERS.bob.id }))],
    ['POST /api/ingest', () => ingest(req('/api/ingest', { method: 'POST', userId: USERS.bob.id, body: { text: texto } }))],
    ['POST /api/query', () => query(req('/api/query', { method: 'POST', userId: USERS.bob.id, body: { messages: [{ role: 'user', content: 'teste' }] } }))],
  ])('%s → 500 genérico; resposta e log sem segredos', async (_, chamar) => {
    const res = await chamar()
    expect(res.status).toBe(500)
    const corpo = await res.text()
    for (const v of VAZAMENTOS) expect(corpo).not.toContain(v)
    expect(logs.length).toBeGreaterThan(0) // a falha ficou registrada…
    const tudo = logs.join('\n')
    expect(tudo).toMatch(/Error/) // …com o tipo do erro…
    for (const v of ['SenhaDoBanco99', FAKE_OPENAI_KEY, 'bob.sintetico@example.test', 'SELECT']) {
      expect(tudo).not.toContain(v) // …e sem segredos nem SQL
    }
  })
})
