// Tarefa 1.7 — geração de tópicos com tempo máximo: provedor travado não segura a importação.
import { afterEach, describe, expect, it, vi } from 'vitest'

let env: Record<string, string> = { DEEPSEEK_API_KEY: 'chave-falsa-de-teste' }
vi.mock('@/lib/aiSettings', () => ({ getAiEnv: async () => env }))
const { generateTopics, parseTopics } = await import('@/lib/tagger')

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); env = { DEEPSEEK_API_KEY: 'chave-falsa-de-teste' } })

const resposta = (content: string, finish = 'stop') => Response.json({
  id: 'x', object: 'chat.completion', created: 0, model: 'm',
  choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: finish }],
  usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
})

describe('generateTopics', () => {
  it('provedor que não responde → desiste no tempo máximo e segue sem tópicos', async () => {
    vi.stubEnv('TOPICS_TIMEOUT_MS', '200')
    let chamadas = 0
    vi.stubGlobal('fetch', vi.fn((_url: unknown, init?: RequestInit) => {
      chamadas++
      return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)))
    }))
    const inicio = Date.now()
    expect(await generateTopics('texto sobre jardinagem e sensores')).toEqual([])
    expect(Date.now() - inicio).toBeLessThan(3_000)
    expect(chamadas).toBeGreaterThan(0) // a chamada foi feita (e abortada), não pulada
  })

  it('provedor com erro HTTP → sem tópicos, sem exceção', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"down"}', { status: 503 })))
    expect(await generateTopics('qualquer texto')).toEqual([])
  })

  it('resposta normal → tópicos em minúsculas', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({
      id: 'x', object: 'chat.completion', created: 0, model: 'deepseek',
      choices: [{ index: 0, message: { role: 'assistant', content: '["Jardinagem","Sensores"]' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    })))
    expect(await generateTopics('texto')).toEqual(['jardinagem', 'sensores'])
  })

  // Defeito visto em produção (2026-12-19): o modelo "pensa" e, com limite de 100, a resposta vinha vazia.
  it('pede espaço suficiente para modelos que raciocinam antes de responder', async () => {
    let corpo: { max_tokens?: number } = {}
    vi.stubGlobal('fetch', vi.fn(async (_u: unknown, init?: RequestInit) => { corpo = JSON.parse(String(init?.body)); return resposta('["a"]') }))
    await generateTopics('texto')
    expect(corpo.max_tokens).toBeGreaterThanOrEqual(600)
  })

  it('resposta vazia ou falha da IA principal → tenta a outra configurada e registra a falha', async () => {
    env = { DEEPSEEK_API_KEY: 'chave-falsa', GROQ_API_KEY: 'outra-chave-falsa' }
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (u: unknown) => {
      urls.push(String(u))
      return String(u).includes('deepseek') ? resposta('', 'length') : resposta('["Futebol","Táticas"]')
    }))
    expect(await generateTopics('dicas de jogo')).toEqual(['futebol', 'táticas'])
    expect(urls[0]).toContain('deepseek')
    expect(urls.at(-1)).toContain('groq')
    expect(log.mock.calls.flat().join(' ')).toMatch(/DeepSeek respondeu sem lista de tópicos \(fim: length/)
    expect(log.mock.calls.flat().join(' ')).not.toContain('chave-falsa')
  })

  it('nenhuma IA responde → sem tópicos, cada falha registrada', async () => {
    env = { DEEPSEEK_API_KEY: 'chave-falsa', GROQ_API_KEY: 'outra-chave-falsa' }
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"down"}', { status: 503 })))
    expect(await generateTopics('texto')).toEqual([])
    expect(log.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('lê a lista, tira repetidos e vazios; sem lista válida → null', () => {
    expect(parseTopics('Claro! ["RAG", "rag", " ", "LLM"]')).toEqual(['rag', 'llm'])
    expect(parseTopics('')).toBeNull()
    expect(parseTopics('[]')).toBeNull()
    expect(parseTopics('[quebrado')).toBeNull()
  })
})
