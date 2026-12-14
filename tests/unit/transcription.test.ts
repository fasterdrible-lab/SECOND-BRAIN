// Transcrição: escolha do provedor (Groq > OpenAI) e tratamento das respostas (fetch simulado).
import { describe, expect, it, vi } from 'vitest'
import { chooseTranscriber, transcribe, TranscriptionError } from '@/lib/transcription'

const audio = new File([new Uint8Array([1, 2, 3])], 'nota.m4a', { type: 'audio/mp4' })
const GROQ = chooseTranscriber({ GROQ_API_KEY: 'fake-groq-0000000000000000000000' })!

describe('chooseTranscriber', () => {
  it('Groq primeiro, com whisper-large-v3-turbo', () => {
    expect(chooseTranscriber({ GROQ_API_KEY: ' g ', OPENAI_API_KEY: 'o' })).toMatchObject({
      provider: 'groq', model: 'whisper-large-v3-turbo', url: 'https://api.groq.com/openai/v1/audio/transcriptions', apiKey: 'g',
    })
    expect(chooseTranscriber({ GROQ_API_KEY: 'g', GROQ_TRANSCRIPTION_MODEL: 'whisper-large-v3' })?.model).toBe('whisper-large-v3')
  })
  it('sem Groq usa OpenAI whisper-1; sem nenhuma, null', () => {
    expect(chooseTranscriber({ GROQ_API_KEY: '', OPENAI_API_KEY: 'o' })).toMatchObject({ provider: 'openai', model: 'whisper-1' })
    expect(chooseTranscriber({})).toBeNull()
  })
})

describe('transcribe', () => {
  it('envia multipart com modelo, idioma e chave; devolve o texto', async () => {
    const fake = vi.fn(async (_u: string | URL | Request, _i?: RequestInit) => new Response(JSON.stringify({ text: '  olá mundo ' }), { status: 200 }))
    expect(await transcribe(GROQ, audio, fake as unknown as typeof fetch)).toBe('olá mundo')
    const [url, init] = fake.mock.calls[0]
    expect(url).toBe(GROQ.url)
    expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${GROQ.apiKey}`)
    const form = init?.body as FormData
    expect(form.get('model')).toBe('whisper-large-v3-turbo')
    expect(form.get('language')).toBe('pt')
    expect((form.get('file') as File).name).toBe('nota.m4a')
  })

  it.each([
    [401, 502, /recusada \(401\)/],
    [413, 413, /grande demais/],
    [429, 429, /Limite de uso/],
    [500, 502, /HTTP 500/],
  ])('HTTP %i → erro %i com mensagem clara, sem a chave', async (status, expected, msg) => {
    const fake = vi.fn(async () => new Response('', { status }))
    const err = await transcribe(GROQ, audio, fake as unknown as typeof fetch).catch((e) => e)
    expect(err).toBeInstanceOf(TranscriptionError)
    expect(err.status).toBe(expected)
    expect(err.message).toMatch(msg)
    expect(err.message).not.toContain(GROQ.apiKey)
  })

  it('falha de rede e JSON inválido → 502', async () => {
    const rede = vi.fn(async () => { throw new TypeError('fetch failed') })
    await expect(transcribe(GROQ, audio, rede as unknown as typeof fetch)).rejects.toMatchObject({ status: 502 })
    const lixo = vi.fn(async () => new Response('não é json', { status: 200 }))
    await expect(transcribe(GROQ, audio, lixo as unknown as typeof fetch)).rejects.toMatchObject({ status: 502 })
  })
})
