// Provedor de vetores: configuração, chamada ao Ollama (simulada), retentativa, lotes e cache.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/aiSettings', () => ({ getAiEnv: async () => ({}) }))
const { clearEmbeddingCache, embeddingInput, embedTexts, embedTextOrNull, embedTextsOrEmpty, getEmbeddingConfig, LEGACY_EMBEDDING_MODEL, ollamaEmbed } = await import('@/lib/embeddings')

const OLLAMA = getEmbeddingConfig({ EMBEDDING_PROVIDER: 'ollama', OLLAMA_BASE_URL: 'http://ollama.test:11434/', EMBEDDING_TIMEOUT_MS: '2000' })
if (OLLAMA.provider !== 'ollama') throw new Error('config')

const vec = (seed: number) => [seed, 1, 0.5]
const ok = (embeddings: number[][]) => new Response(JSON.stringify({ embeddings }), { status: 200 })

describe('getEmbeddingConfig', () => {
  it('sem EMBEDDING_PROVIDER usa o legado OpenAI', () => {
    expect(getEmbeddingConfig({})).toEqual({ provider: 'openai', model: LEGACY_EMBEDDING_MODEL })
  })
  it('ollama: padrões e normalização da URL', () => {
    expect(getEmbeddingConfig({ EMBEDDING_PROVIDER: ' Ollama ' })).toMatchObject({
      provider: 'ollama', model: 'ollama:embeddinggemma', baseUrl: 'http://127.0.0.1:11434', timeoutMs: 30_000,
    })
    expect(OLLAMA).toMatchObject({ baseUrl: 'http://ollama.test:11434', timeoutMs: 2000 })
    expect(getEmbeddingConfig({ EMBEDDING_PROVIDER: 'ollama', OLLAMA_EMBEDDING_MODEL: 'outro', EMBEDDING_TIMEOUT_MS: 'x' }))
      .toMatchObject({ model: 'ollama:outro', ollamaModel: 'outro', timeoutMs: 30_000 })
  })
})

describe('ollamaEmbed', () => {
  it('chama /api/embed com modelo, lote e truncate', async () => {
    const fake = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => ok([vec(1), vec(2)]))
    const r = await ollamaEmbed(OLLAMA, ['a', 'b'], fake as unknown as typeof fetch)
    expect(r).toEqual([vec(1), vec(2)])
    expect(String(fake.mock.calls[0][0])).toBe('http://ollama.test:11434/api/embed')
    expect(JSON.parse(String(fake.mock.calls[0][1]?.body))).toEqual({ model: 'embeddinggemma', input: ['a', 'b'], truncate: true })
  })
  it('tenta de novo em erro transitório (503) e em falha de rede', async () => {
    const fake = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(ok([vec(3)]))
    expect(await ollamaEmbed(OLLAMA, ['a'], fake as unknown as typeof fetch)).toEqual([vec(3)])
    expect(fake).toHaveBeenCalledTimes(3)
  })
  it('modelo ausente (404) falha na hora, com instrução', async () => {
    const fake = vi.fn(async () => new Response('', { status: 404 }))
    await expect(ollamaEmbed(OLLAMA, ['a'], fake as unknown as typeof fetch)).rejects.toThrow(/ollama pull embeddinggemma/)
    expect(fake).toHaveBeenCalledTimes(1)
  })
  it('recusa resposta malformada ou com quantidade errada de vetores', async () => {
    for (const body of [{}, { embeddings: [] }, { embeddings: [[1], [2]] }, { embeddings: [['x']] }]) {
      const fake = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }))
      await expect(ollamaEmbed(OLLAMA, ['a'], fake as unknown as typeof fetch)).rejects.toThrow(/inacessível/)
    }
  })
})

describe('embedTexts (ollama)', () => {
  let calls: string[][]
  beforeEach(() => {
    clearEmbeddingCache()
    calls = []
    vi.stubGlobal('fetch', vi.fn(async (_u: unknown, init?: RequestInit) => {
      const input = JSON.parse(String(init?.body)).input as string[]
      calls.push(input)
      return ok(input.map((t) => vec(t.length)))
    }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('devolve o id do modelo e usa os prefixos do EmbeddingGemma (trecho × pergunta)', async () => {
    expect(await embedTexts(['ab'], OLLAMA)).toEqual({ model: 'ollama:embeddinggemma', vectors: [vec('title: none | text: ab'.length)] })
    expect(await embedTextOrNull('ab', OLLAMA)).toEqual({ model: 'ollama:embeddinggemma', vector: vec('task: search result | query: ab'.length) })
    expect(calls).toEqual([['title: none | text: ab'], ['task: search result | query: ab']])
  })
  it('outros modelos não recebem prefixo', () => {
    const outro = getEmbeddingConfig({ EMBEDDING_PROVIDER: 'ollama', OLLAMA_EMBEDDING_MODEL: 'nomic-embed-text' })
    expect(embeddingInput(outro, 'query', 'x')).toBe('x')
    expect(embeddingInput(getEmbeddingConfig({}), 'document', 'x')).toBe('x')
  })
  it('divide em lotes de 16', async () => {
    const texts = Array.from({ length: 40 }, (_, i) => `t${i}`)
    const r = await embedTexts(texts, OLLAMA)
    expect(r.vectors).toHaveLength(40)
    expect(calls.map((c) => c.length)).toEqual([16, 16, 8])
  })
  it('cache: o mesmo texto não é recalculado', async () => {
    await embedTexts(['pergunta'], OLLAMA)
    const r = await embedTexts(['pergunta', 'nova'], OLLAMA)
    const P = 'title: none | text: '
    expect(r.vectors).toEqual([vec((P + 'pergunta').length), vec((P + 'nova').length)])
    expect(calls).toEqual([[P + 'pergunta'], [P + 'nova']])
  })
  it('em falha: OrNull → null e OrEmpty → vetores vazios (com o modelo)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 400 })))
    expect(await embedTextOrNull('x', OLLAMA)).toBeNull()
    expect(await embedTextsOrEmpty(['x', 'y'], OLLAMA)).toEqual({ model: 'ollama:embeddinggemma', vectors: [[], []] })
  })
})
