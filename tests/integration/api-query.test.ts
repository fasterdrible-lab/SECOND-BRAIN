// POST /api/query com provedor de IA SIMULADO (ai/test) — nenhuma chamada real a OpenAI/DeepSeek.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { simulateReadableStream } from 'ai'
import { MockLanguageModelV1 } from 'ai/test'
import { req, USERS } from './helpers'

// Captura o que a rota mandaria para a IA, para verificar o contexto montado.
const sent: { prompt: unknown[] } = { prompt: [] }
let mode: 'ok' | 'erro' | 'trava' = 'ok'

function mockModel() {
  return new MockLanguageModelV1({
    doStream: async ({ prompt, abortSignal }) => {
      sent.prompt = prompt
      if (mode === 'erro') throw new Error('provedor indisponível (simulado)')
      if (mode === 'trava') {
        // Provedor que nunca responde: só termina quando a rota desiste (abortSignal).
        await new Promise((_, reject) => abortSignal?.addEventListener('abort', () => reject(abortSignal.reason)))
      }
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: 'text-delta', textDelta: 'Resposta ' },
            { type: 'text-delta', textDelta: 'simulada.' },
            { type: 'finish', finishReason: 'stop', usage: { promptTokens: 1, completionTokens: 2 } },
          ],
        }),
        rawCall: { rawPrompt: null, rawSettings: {} },
      }
    },
  })
}

vi.mock('@/lib/aiProviders', () => ({
  resolveChatProvider: () => ({ ok: true, providerId: 'deepseek', label: 'Mock', modelName: 'mock', model: mockModel() }),
}))
// A configuração efetiva (admin > env) é testada em api-admin-ai-settings; aqui não importa.
vi.mock('@/lib/aiSettings', () => ({ getAiEnv: async () => ({}) }))
// Sem embedding da pergunta → a rota usa a busca lexical (caminho de fallback real).
vi.mock('@/lib/embeddings', async (orig) => ({ ...(await orig<typeof import('@/lib/embeddings')>()), embedTextOrNull: async () => null }))
// after() só funciona dentro de uma requisição do Next; no teste, executa direto.
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (p: unknown) => p }))

const { POST: query } = await import('@/app/api/query/route')
const { readHistory } = await import('@/lib/history')

const ask = (userId: string, content: string) =>
  query(req('/api/query', { method: 'POST', userId, body: { messages: [{ role: 'user', content }] } }))

describe('POST /api/query (IA simulada)', () => {
  beforeEach(() => { mode = 'ok'; sent.prompt = [] })

  it('responde em streaming e grava a conversa do usuário', async () => {
    const pergunta = `O que aprendi sobre whisper? ${Date.now()}`
    const res = await ask(USERS.alice.id, pergunta)
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toContain('Resposta ')
    expect(body).toContain('simulada.')
    await vi.waitFor(async () => {
      const h = await readHistory(USERS.alice.id)
      expect(h.find((c) => c.question === pergunta)?.answer).toBe('Resposta simulada.')
    })
  })

  it('manda o número da conversa e as fontes antes do texto; grava as fontes e a avaliação funciona', async () => {
    const pergunta = `whisper reconhecimento de voz ${Date.now()}`
    const body = await (await ask(USERS.alice.id, pergunta)).text()
    const linha = body.split('\n').find((l) => l.startsWith('8:'))
    expect(linha).toBeDefined()
    expect(body.indexOf('8:')).toBeLessThan(body.indexOf('0:'))
    const [meta] = JSON.parse(linha!.slice(2)) as { conversationId: string; sources: { id: string; source: string; excerpt: string }[] }[]
    expect(meta.sources.length).toBeGreaterThan(0)
    expect(meta.sources.every((f) => f.id.startsWith('syn-frag-a'))).toBe(true) // só da Alice
    expect(meta.sources.every((f) => f.excerpt.length <= 280)).toBe(true)
    // A conversa já está gravada quando o stream termina (sem esperar), com o mesmo número e as fontes.
    const { GET: historico } = await import('@/app/api/history/route')
    const lista = (await (await historico(req('/api/history', { userId: USERS.alice.id }))).json()).conversations as { id: string; question: string; rating: number | null; sources: unknown[] }[]
    const conversa = lista.find((c) => c.question === pergunta)
    expect(conversa?.id).toBe(meta.conversationId)
    expect(conversa?.sources).toEqual(meta.sources)
    expect(conversa?.rating).toBeNull()

    const { PATCH: avaliar, DELETE: apagar } = await import('@/app/api/history/[id]/route')
    const ctx = { params: Promise.resolve({ id: meta.conversationId }) }
    const nota = (rating: unknown, userId: string = USERS.alice.id) => avaliar(req(`/api/history/${meta.conversationId}`, { method: 'PATCH', userId, body: { rating } }), ctx)
    expect(await (await nota(1)).json()).toMatchObject({ rating: 1 })
    expect(await (await nota(-1)).json()).toMatchObject({ rating: -1 })
    expect((await nota(-1, USERS.bob.id)).status).toBe(404) // conversa de outra pessoa
    for (const ruim of [2, 'sim', undefined]) expect((await nota(ruim)).status).toBe(400)
    expect(await (await nota(null)).json()).toMatchObject({ rating: null })
    expect((await avaliar(req('/api/history/nao-existe', { method: 'PATCH', userId: USERS.alice.id, body: { rating: 1 } }), { params: Promise.resolve({ id: 'nao-existe' }) })).status).toBe(404)
    expect((await avaliar(req(`/api/history/${meta.conversationId}`, { method: 'PATCH', body: { rating: 1 } }), ctx)).status).toBe(401)

    // Apagar a conversa apaga fontes e avaliação junto.
    await nota(1)
    expect((await apagar(req(`/api/history/${meta.conversationId}`, { method: 'DELETE', userId: USERS.alice.id }), ctx)).status).toBe(200)
    const { db } = await import('@/lib/db')
    const [sobra] = await db().query('SELECT 1 FROM sb_answer_meta WHERE conversation_id = ?', [meta.conversationId])
    expect(sobra).toHaveLength(0)
  })

  it('o contexto enviado à IA contém fragmentos do usuário e nunca os de outro', async () => {
    // O streamText só chama o modelo quando a resposta é consumida.
    await (await ask(USERS.alice.id, 'whisper reconhecimento de voz')).text()
    const texto = JSON.stringify(sent.prompt)
    expect(texto).toContain('Whisper')
    expect(texto).not.toContain('PRIVADO do Bob')
  })

  it('Tarefa 1.6: Bob perguntando exatamente sobre conteúdo da Alice não recebe nada dela', async () => {
    await (await ask(USERS.bob.id, 'receita de pão de fermentação natural com levain e suculentas')).text()
    const texto = JSON.stringify(sent.prompt)
    // Trechos que só existem nos fragmentos da Alice (a pergunta não os contém).
    for (const daAlice of ['350 ml de água', 'substrato', 'apodrecimento', 'Vosk', 'Livro sintético']) expect(texto).not.toContain(daAlice)
    expect(texto).toContain('Fragmentos relevantes') // a busca rodou e montou contexto (só do Bob)
  })

  it('pergunta vazia → 400 sem chamar a IA', async () => {
    const res = await ask(USERS.alice.id, '   ')
    expect(res.status).toBe(400)
    expect(sent.prompt).toEqual([])
  })

  it('base vazia → 422', async () => {
    const res = await ask('syn-user-sem-fragmentos', 'qualquer coisa')
    expect(res.status).toBe(422)
  })

  it('falha do provedor vira mensagem de erro no stream (não resposta vazia)', async () => {
    mode = 'erro'
    const res = await ask(USERS.alice.id, 'whisper')
    const body = await res.text()
    expect(body).toMatch(/^3:/m) // linha de erro do protocolo de dados do AI SDK
    expect(body).toContain('Falha ao gerar resposta com Mock')
  })

  it('Tarefa 1.7: provedor que não responde → a rota desiste no tempo máximo e avisa', async () => {
    vi.stubEnv('QUERY_AI_TIMEOUT_MS', '300')
    mode = 'trava'
    const inicio = Date.now()
    const res = await ask(USERS.alice.id, 'whisper')
    const body = await res.text()
    expect(Date.now() - inicio).toBeLessThan(5_000)
    expect(body).toContain('Falha ao gerar resposta com Mock')
    vi.unstubAllEnvs()
  })
})
