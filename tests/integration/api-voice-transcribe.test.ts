// POST /api/voice/transcribe (Tarefa 12.3) com transcrição SIMULADA (fetch falso): nenhuma chamada real.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { USERS } from './helpers'

let aiEnv: Record<string, string> = {}
vi.mock('@/lib/aiSettings', () => ({ getAiEnv: async () => aiEnv }))

const { POST } = await import('@/app/api/voice/transcribe/route')
const { VOICE_MAX_BYTES } = await import('@/lib/voiceLimits')
const { readKnowledgeLight } = await import('@/lib/knowledge')

const GROQ = { GROQ_API_KEY: 'fake-groq-000000000000000000000' }

function fala({ type = 'audio/webm;codecs=opus', bytes = 2048, user = USERS.bob.id }: { type?: string; bytes?: number; user?: string | null } = {}) {
  const form = new FormData()
  form.set('file', new File([new Uint8Array(bytes)], 'blob', { type }))
  const headers = new Headers(user ? { 'x-user-id': user } : {})
  return new NextRequest('http://localhost/api/voice/transcribe', { method: 'POST', headers, body: form })
}

let calls: { url: string; name: string | null }[] = []
let reply = () => new Response(JSON.stringify({ text: '  O que eu aprendi sobre o Vosk?  ' }), { status: 200 })
beforeEach(async () => {
  calls = []
  reply = () => new Response(JSON.stringify({ text: '  O que eu aprendi sobre o Vosk?  ' }), { status: 200 })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), name: ((init.body as FormData).get('file') as File | null)?.name ?? null })
    return reply()
  }))
  // A tabela é criada na primeira cota consumida; antes disso não há o que limpar.
  await db().execute("DELETE FROM sb_usage_daily WHERE user_id = ? AND kind = 'voice'", [USERS.bob.id]).catch((e: { code?: string }) => { if (e.code !== 'ER_NO_SUCH_TABLE') throw e })
})
afterEach(() => vi.unstubAllGlobals())

describe('transcrição da conversa por voz', () => {
  it('sem sessão → 401, sem chamar a rede', async () => {
    aiEnv = GROQ
    expect((await POST(fala({ user: null }))).status).toBe(401)
    expect(calls).toEqual([])
  })

  it('transcreve pela Groq, devolve o texto limpo e não guarda nada na memória', async () => {
    aiEnv = { ...GROQ, OPENAI_API_KEY: 'fake-openai-0000000000000000000' }
    const antes = (await readKnowledgeLight(USERS.bob.id)).fragments.length
    const res = await POST(fala())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ text: 'O que eu aprendi sobre o Vosk?' })
    expect(calls).toEqual([{ url: 'https://api.groq.com/openai/v1/audio/transcriptions', name: 'fala.webm' }])
    expect((await readKnowledgeLight(USERS.bob.id)).fragments.length).toBe(antes)
  })

  it('chamado pelo nome: "Esbi, …" volta como "SB, …"', async () => {
    aiEnv = GROQ
    reply = () => Response.json({ text: ' Esbi, o que aprendi hoje?' })
    expect(await (await POST(fala())).json()).toEqual({ text: 'SB, o que aprendi hoje?' })
  })

  it('áudio do Safari (mp4) vira .m4a para o Whisper', async () => {
    aiEnv = GROQ
    expect((await POST(fala({ type: 'audio/mp4' }))).status).toBe(200)
    expect(calls[0].name).toBe('fala.m4a')
  })

  it('sem chave → 503 com orientação', async () => {
    aiEnv = {}
    const res = await POST(fala())
    expect(res.status).toBe(503)
    expect((await res.json()).error).toMatch(/Groq/)
    expect(calls).toEqual([])
  })

  it('formato desconhecido → 400; vazio → 400; longo demais → 413; nada chega à Groq', async () => {
    aiEnv = GROQ
    expect((await POST(fala({ type: 'video/x-matroska' }))).status).toBe(400)
    expect((await POST(fala({ bytes: 0 }))).status).toBe(400)
    expect((await POST(fala({ bytes: VOICE_MAX_BYTES + 1 }))).status).toBe(413)
    expect(calls).toEqual([])
  })

  it('silêncio (texto vazio) → 422 com mensagem para falar de novo, não "sucesso" vazio', async () => {
    aiEnv = GROQ
    reply = () => new Response(JSON.stringify({ text: '   ' }), { status: 200 })
    const res = await POST(fala())
    expect(res.status).toBe(422)
    expect((await res.json()).error).toMatch(/Não entendi/)
  })

  it('chave recusada pela Groq → 502 com mensagem clara', async () => {
    aiEnv = GROQ
    reply = () => new Response('', { status: 401 })
    const res = await POST(fala())
    expect(res.status).toBe(502)
    expect((await res.json()).error).toMatch(/Groq recusada/)
  })

  it('cota diária de voz própria: ao esgotar → 429', async () => {
    aiEnv = GROQ
    vi.stubEnv('QUOTA_DAILY_VOICE', '1')
    try {
      expect((await POST(fala())).status).toBe(200)
      const res = await POST(fala())
      expect(res.status).toBe(429)
      expect((await res.json()).error).toMatch(/falas/)
    } finally { vi.unstubAllEnvs() }
  })
})
