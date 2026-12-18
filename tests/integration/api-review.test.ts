// Revisão: lista, perguntas (IA SIMULADA, ai/test) e resultado. Nenhuma chamada real.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MockLanguageModelV1 } from 'ai/test'
import { db } from '@/lib/db'
import { req, USERS } from './helpers'

const sent: { prompt: unknown } = { prompt: null }
let reply = '[{"pergunta":"O que é o tema X?","resposta":"Algo guardado."},{"pergunta":"Q2","resposta":"R2"},{"pergunta":"Q3","resposta":"R3"}]'

vi.mock('@/lib/aiProviders', () => ({
  resolveChatProvider: () => ({
    ok: true, providerId: 'deepseek', label: 'Mock', modelName: 'mock',
    model: new MockLanguageModelV1({
      doGenerate: async ({ prompt }) => {
        sent.prompt = prompt
        return { text: reply, finishReason: 'stop', usage: { promptTokens: 1, completionTokens: 2 }, rawCall: { rawPrompt: null, rawSettings: {} } }
      },
    }),
  }),
}))
vi.mock('@/lib/aiSettings', () => ({ getAiEnv: async () => ({}) }))

const { GET, POST } = await import('@/app/api/review/route')
const { POST: questions } = await import('@/app/api/review/questions/route')
const IDS = ['syn-rev-a1', 'syn-rev-a2', 'syn-rev-b1']
const TEMA = 'tema-revisao-sintetico'

const lista = async (userId: string) => (await (await GET(req('/api/review', { userId }))).json()).topics as { name: string; state: string; fragments: number; dueAt: string | null }[]
const resultado = (userId: string | undefined, body: unknown) => POST(req('/api/review', { method: 'POST', userId, body }))
const perguntas = (userId: string | undefined, topic: unknown) => questions(req('/api/review/questions', { method: 'POST', userId, body: { topic } }))
const limpar = async () => {
  await db().execute(`DELETE FROM sb_fragments WHERE id IN (${IDS.map(() => '?').join(',')})`, IDS)
  await db().execute('DELETE FROM sb_reviews WHERE topic = ? OR topic = ?', [TEMA, 'só-do-bob']).catch((e: { code?: string }) => { if (e.code !== 'ER_NO_SUCH_TABLE') throw e })
}

beforeAll(async () => {
  await limpar()
  const ins = (id: string, user: string, text: string, topics: string[]) => db().execute(
    "INSERT INTO sb_fragments (id, text, source, source_type, embedding, created_at, topics, user_id) VALUES (?, ?, 'revisao-teste', 'text', '[]', NOW(), ?, ?)",
    [id, text, JSON.stringify(topics), user])
  await ins(IDS[0], USERS.alice.id, 'Alice guardou o conteúdo PRINCIPAL do tema.', [`${TEMA.toUpperCase()} `])
  await ins(IDS[1], USERS.alice.id, 'Outro trecho da Alice sobre o tema.', [TEMA, 'outro'])
  await ins(IDS[2], USERS.bob.id, 'Segredo PRIVADO do Bob sobre o mesmo tema.', [TEMA, 'só-do-bob'])
})
afterAll(limpar)
beforeEach(() => { sent.prompt = null })

describe('revisão', () => {
  it('exige login', async () => {
    expect((await GET(req('/api/review'))).status).toBe(401)
    expect((await resultado(undefined, { topic: TEMA, remembered: true })).status).toBe(401)
    expect((await perguntas(undefined, TEMA)).status).toBe(401)
  })

  it('lista os temas da pessoa (normalizados), nunca revisados = para revisar', async () => {
    const t = (await lista(USERS.alice.id)).find((x) => x.name === TEMA)
    expect(t).toMatchObject({ state: 'due', fragments: 2, dueAt: null })
    expect((await lista(USERS.alice.id)).some((x) => x.name === 'só-do-bob')).toBe(false)
  })

  it('perguntas: só com os trechos da própria pessoa sobre o tema', async () => {
    const res = await perguntas(USERS.alice.id, TEMA)
    expect(res.status).toBe(200)
    const d = await res.json()
    expect(d.questions).toHaveLength(3)
    expect(d.questions[0]).toEqual({ question: 'O que é o tema X?', answer: 'Algo guardado.' })
    const texto = JSON.stringify(sent.prompt)
    expect(texto).toContain('PRINCIPAL')
    expect(texto).not.toContain('PRIVADO do Bob')
  })

  it('tema que a pessoa não tem: 404 sem chamar a IA; resposta fora do formato vira erro', async () => {
    expect((await perguntas(USERS.alice.id, 'só-do-bob')).status).toBe(404)
    expect(sent.prompt).toBeNull()
    reply = 'Desculpe, não consigo.'
    const ruim = await perguntas(USERS.alice.id, TEMA)
    expect(ruim.status).toBe(502)
    expect((await ruim.json()).error).toMatch(/Não foi possível criar as perguntas com Mock/)
    reply = '[{"pergunta":"Q","resposta":"R"}]'
  })

  it('"lembrei" agenda para amanhã e tira de "para revisar"; "não lembrei" mantém em estudo', async () => {
    const r = await resultado(USERS.alice.id, { topic: TEMA, remembered: true })
    expect(r.status).toBe(200)
    const d = await r.json()
    expect(Math.round((Date.parse(d.dueAt) - Date.now()) / 86_400_000)).toBe(1)
    expect((await lista(USERS.alice.id)).find((x) => x.name === TEMA)?.state).toBe('studying')

    await resultado(USERS.alice.id, { topic: TEMA, remembered: true })
    expect((await lista(USERS.alice.id)).find((x) => x.name === TEMA)?.state).toBe('learned')

    await resultado(USERS.alice.id, { topic: TEMA, remembered: false })
    expect((await lista(USERS.alice.id)).find((x) => x.name === TEMA)?.state).toBe('studying')
  })

  it('a revisão de uma pessoa não muda a da outra; tema alheio é recusado', async () => {
    expect((await lista(USERS.bob.id)).find((x) => x.name === TEMA)?.state).toBe('due')
    expect((await resultado(USERS.alice.id, { topic: 'só-do-bob', remembered: true })).status).toBe(404)
  })

  it('recusa corpo inválido', async () => {
    for (const body of [{ topic: TEMA }, { topic: '', remembered: true }, { remembered: true }, { topic: TEMA, remembered: 'sim' }, null]) {
      expect((await resultado(USERS.alice.id, body)).status).toBe(400)
    }
  })
})
