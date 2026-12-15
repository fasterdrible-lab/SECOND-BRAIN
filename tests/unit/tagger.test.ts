// Tarefa 1.7 — geração de tópicos com tempo máximo: provedor travado não segura a importação.
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/aiSettings', () => ({ getAiEnv: async () => ({ DEEPSEEK_API_KEY: 'chave-falsa-de-teste' }) }))
const { generateTopics } = await import('@/lib/tagger')

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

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
})
