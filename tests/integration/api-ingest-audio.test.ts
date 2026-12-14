// POST /api/ingest/audio com transcrição SIMULADA (fetch falso): nenhuma chamada real à Groq/OpenAI.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { USERS } from './helpers'

let aiEnv: Record<string, string> = {}
vi.mock('@/lib/aiSettings', () => ({ getAiEnv: async () => aiEnv }))
vi.mock('@/lib/tagger', () => ({ generateTopics: async () => ['teste'] }))
vi.mock('@/lib/embeddings', async (orig) => ({
  ...(await orig<typeof import('@/lib/embeddings')>()),
  embedTextsOrEmpty: async (t: string[]) => ({ model: 'openai:text-embedding-3-small', vectors: t.map(() => []) }),
}))

const { POST } = await import('@/app/api/ingest/audio/route')
const { deleteFragment, readKnowledgeLight } = await import('@/lib/knowledge')

const TEXTO = 'Transcrição sintética de teste: reunião sobre o lançamento da versão dois em março, com tarefas para cada pessoa da equipe.'

function upload(name = 'reuniao.m4a') {
  const form = new FormData()
  form.set('file', new File([new Uint8Array(64)], name, { type: 'audio/mp4' }))
  const headers = new Headers({ 'x-user-id': USERS.bob.id })
  return new NextRequest('http://localhost/api/ingest/audio', { method: 'POST', headers, body: form })
}

let calls: string[] = []
beforeEach(() => {
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    calls.push(String(url))
    return new Response(JSON.stringify({ text: TEXTO }), { status: 200 })
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe('ingest de áudio', () => {
  it('sem chave de Groq nem OpenAI → 503 com orientação, sem chamar a rede', async () => {
    aiEnv = {}
    const res = await POST(upload())
    expect(res.status).toBe(503)
    expect((await res.json()).error).toMatch(/Groq/)
    expect(calls).toEqual([])
  })

  it('com chave da Groq transcreve pela Groq e salva os fragmentos', async () => {
    aiEnv = { GROQ_API_KEY: 'fake-groq-000000000000000000000', OPENAI_API_KEY: 'fake-openai-0000000000000000000' }
    const res = await POST(upload())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.saved).toBeGreaterThan(0)
    expect(calls).toEqual(['https://api.groq.com/openai/v1/audio/transcriptions'])

    const salvos = (await readKnowledgeLight(USERS.bob.id)).fragments.filter((f) => f.source === 'reuniao.m4a')
    expect(salvos.length).toBe(body.saved)
    expect(salvos[0]).toMatchObject({ sourceType: 'voice' })
    for (const f of salvos) await deleteFragment(f.id, USERS.bob.id)
  })

  it('chave recusada pela Groq → 502 com mensagem clara, nada salvo', async () => {
    aiEnv = { GROQ_API_KEY: 'fake-groq-000000000000000000000' }
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    const antes = (await readKnowledgeLight(USERS.bob.id)).fragments.length
    const res = await POST(upload())
    expect(res.status).toBe(502)
    expect((await res.json()).error).toMatch(/Groq recusada/)
    expect((await readKnowledgeLight(USERS.bob.id)).fragments.length).toBe(antes)
  })
})
