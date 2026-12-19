// Importação longa pela rota real (/api/ingest) com o banco de testes: a resposta começa antes do fim
// (o nginx não dá 504) e o conhecimento é guardado. Embeddings SIMULADOS e lentos; nada sai para a rede.
import { afterAll, describe, expect, it, vi } from 'vitest'
import { req, USERS } from './helpers'

vi.stubEnv('KEEPALIVE_AFTER_MS', '100')
vi.stubEnv('KEEPALIVE_EVERY_MS', '50')
vi.mock('@/lib/tagger', () => ({ generateTopics: async () => ['teste'] }))
vi.mock('@/lib/embeddings', async (orig) => ({
  ...(await orig<typeof import('@/lib/embeddings')>()),
  embedTextsOrEmpty: async (t: string[]) => { await new Promise((r) => setTimeout(r, 400)); return { model: 'ollama:simulado', vectors: t.map(() => []) } },
}))
const { POST } = await import('@/app/api/ingest/route')
const { db } = await import('@/lib/db')
const FONTE = `keepalive-${Date.now()}`

afterAll(async () => { await db().execute('DELETE FROM sb_fragments WHERE source = ?', [FONTE]); vi.unstubAllEnvs() })

describe('importação longa', () => {
  it('responde 200 já durante o trabalho e termina com o resultado verdadeiro, guardado no banco', async () => {
    const inicio = Date.now()
    const res = await POST(req('/api/ingest', { method: 'POST', userId: USERS.bob.id, body: { text: 'Texto sintético longo o bastante para virar fragmento de conhecimento no teste.', source: FONTE } }))
    expect(Date.now() - inicio).toBeLessThan(350) // a resposta começou antes de o trabalho (400 ms) acabar
    expect(res.status).toBe(200)
    const corpo = await res.text()
    expect(corpo.startsWith(' ')).toBe(true)
    expect(JSON.parse(corpo)).toMatchObject({ saved: 1, topics: ['teste'] })
    const [rows] = await db().query('SELECT COUNT(*) n FROM sb_fragments WHERE source = ? AND user_id = ?', [FONTE, USERS.bob.id])
    expect((rows as { n: number }[])[0].n).toBe(1)
  })
})
