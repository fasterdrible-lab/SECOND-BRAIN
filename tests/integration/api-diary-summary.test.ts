// POST /api/diary/summary com IA SIMULADA (ai/test): nenhuma chamada real.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MockLanguageModelV1 } from 'ai/test'
import { db } from '@/lib/db'
import { req, USERS } from './helpers'

const sent: { prompt: unknown } = { prompt: null }
let mode: 'ok' | 'erro' | 'vazio' = 'ok'

vi.mock('@/lib/aiProviders', () => ({
  resolveChatProvider: () => ({
    ok: true, providerId: 'deepseek', label: 'Mock', modelName: 'mock',
    model: new MockLanguageModelV1({
      doGenerate: async ({ prompt }) => {
        sent.prompt = prompt
        if (mode === 'erro') throw new Error('provedor indisponível (simulado)')
        return { text: mode === 'vazio' ? ' ' : '- **Diário:** resumo simulado.', finishReason: 'stop', usage: { promptTokens: 1, completionTokens: 2 }, rawCall: { rawPrompt: null, rawSettings: {} } }
      },
    }),
  }),
}))
vi.mock('@/lib/aiSettings', () => ({ getAiEnv: async () => ({}) }))

const { POST } = await import('@/app/api/diary/summary/route')
const IDS = ['syn-diario-a1', 'syn-diario-a2', 'syn-diario-b1']
const resumir = (userId: string | undefined, since: unknown) => POST(req('/api/diary/summary', { method: 'POST', userId, body: { since } }))
const agora = () => new Date(Date.now() - 60 * 60_000).toISOString()

beforeAll(async () => {
  const ins = (id: string, user: string, text: string, ago: string) => db().execute(
    `INSERT INTO sb_fragments (id, text, source, source_type, embedding, created_at, topics, user_id) VALUES (?, ?, 'diario-teste', 'text', '[]', ${ago}, '[]', ?)`, [id, text, user])
  await db().execute(`DELETE FROM sb_fragments WHERE id IN (${IDS.map(() => '?').join(',')})`, IDS)
  await ins(IDS[0], USERS.alice.id, 'Alice aprendeu sobre RAG hoje.', 'NOW()')
  await ins(IDS[1], USERS.alice.id, 'Trecho ANTIGO da Alice, de 20 dias atrás.', 'DATE_SUB(NOW(), INTERVAL 20 DAY)')
  await ins(IDS[2], USERS.bob.id, 'Segredo PRIVADO do Bob de hoje.', 'NOW()')
})
afterAll(() => db().execute(`DELETE FROM sb_fragments WHERE id IN (${IDS.map(() => '?').join(',')})`, IDS))
beforeEach(() => { mode = 'ok'; sent.prompt = null })

describe('POST /api/diary/summary (IA simulada)', () => {
  it('exige login', async () => {
    expect((await resumir(undefined, agora())).status).toBe(401)
  })

  it('resume só o período pedido e só os trechos da própria pessoa', async () => {
    const res = await resumir(USERS.alice.id, agora())
    expect(res.status).toBe(200)
    const d = await res.json()
    expect(d.summary).toBe('- **Diário:** resumo simulado.')
    expect(d.provider).toBe('Mock')
    const texto = JSON.stringify(sent.prompt)
    expect(texto).toContain('RAG hoje')
    expect(texto).not.toContain('ANTIGO')
    expect(texto).not.toContain('PRIVADO do Bob')
  })

  it('período sem nada guardado: explica e não chama a IA', async () => {
    const res = await resumir(USERS.admin.id, agora())
    expect(res.status).toBe(404)
    expect(sent.prompt).toBeNull()
  })

  it('recusa período inválido, no futuro ou maior que 31 dias', async () => {
    for (const since of ['ontem', 123, null, new Date(Date.now() + 86_400_000).toISOString(), new Date(Date.now() - 40 * 86_400_000).toISOString()]) {
      expect((await resumir(USERS.alice.id, since)).status).toBe(400)
    }
    expect(sent.prompt).toBeNull()
  })

  it('falha ou resposta vazia da IA viram erro explicado, nunca um resumo falso', async () => {
    for (const m of ['erro', 'vazio'] as const) {
      mode = m
      const res = await resumir(USERS.alice.id, agora())
      expect(res.status).toBe(502)
      expect((await res.json()).error).toMatch(/Não foi possível gerar o resumo com Mock/)
    }
  })
})
