// Voz natural (Google TTS SIMULADO por fetch falso): chave, teto mensal, erros. Nenhuma chamada real.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type mysql from 'mysql2/promise'
import { GET as adminGet, POST as adminTest, PUT as adminPut } from '@/app/api/admin/voice/route'
import { GET as status, POST as speak } from '@/app/api/voice/speak/route'
import { CLOUD_VOICE, MAX_MONTHLY_CHARS } from '@/lib/cloudVoice'
import { db } from '@/lib/db'
import { req, USERS } from './helpers'

const CHAVE = 'fake-sintetica-google-voz-000000000000c3d4'
const MP3 = Buffer.from('audio-sintetico')
const admin = (body: unknown, userId: string | undefined = USERS.admin.id) => adminPut(req('/api/admin/voice', { method: 'PUT', userId, body }))
const fala = (text: unknown, userId: string | undefined = USERS.alice.id) => speak(req('/api/voice/speak', { method: 'POST', userId, body: { text } }))
const usados = async () => (await (await adminGet(req('/api/admin/voice', { userId: USERS.admin.id }))).json()).usedThisMonth as number

let calls: { url: string; init: RequestInit }[] = []
let reply: () => Response | Promise<Response>
const limpar = async () => {
  await db().execute("DELETE FROM sb_settings WHERE name LIKE 'voice.%'")
  for (const t of ['sb_voice_usage', "sb_usage_daily WHERE kind = 'speak'"]) await db().execute(`DELETE FROM ${t}`).catch((e: { code?: string }) => { if (e.code !== 'ER_NO_SUCH_TABLE') throw e })
}
beforeEach(async () => {
  await adminGet(req('/api/admin/voice', { userId: USERS.admin.id })) // cria as tabelas
  await limpar()
  calls = []
  reply = () => Response.json({ audioContent: MP3.toString('base64') })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { calls.push({ url: String(url), init }); return reply() }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
afterAll(limpar)

describe('admin: chave e limite', () => {
  it('só admin lê, grava e testa', async () => {
    for (const userId of [undefined, USERS.alice.id]) {
      expect((await adminGet(req('/api/admin/voice', { userId }))).status).toBe(403)
      expect((await adminPut(req('/api/admin/voice', { method: 'PUT', userId, body: { apiKey: CHAVE } }))).status).toBe(403)
      expect((await adminTest(req('/api/admin/voice', { method: 'POST', userId, body: {} }))).status).toBe(403)
    }
    expect(calls).toEqual([])
  })

  it('a chave é cifrada no banco e nunca volta inteira', async () => {
    const res = await admin({ apiKey: CHAVE, monthlyLimit: 5000 })
    expect(res.status).toBe(200)
    const txt = await res.text()
    expect(txt).not.toContain(CHAVE)
    expect(JSON.parse(txt)).toMatchObject({ keyHint: '••••c3d4', monthlyLimit: 5000, usedThisMonth: 0 })
    const [rows] = await db().query<mysql.RowDataPacket[]>("SELECT value FROM sb_settings WHERE name = 'voice.google_key'")
    expect(rows[0].value).toMatch(/^v1:/)
  })

  it('recusa chave malformada e limite fora da faixa grátis', async () => {
    for (const body of [{ apiKey: 'curta' }, { apiKey: 'com espaço no meio 0000000000' }, { monthlyLimit: -1 }, { monthlyLimit: 1.5 }, { monthlyLimit: MAX_MONTHLY_CHARS + 1 }, null]) {
      expect((await admin(body)).status).toBe(400)
    }
  })

  it('teste da chave digitada: usa ela sem salvar; erro do Google vem explicado', async () => {
    const res = await adminTest(req('/api/admin/voice', { method: 'POST', userId: USERS.admin.id, body: { apiKey: CHAVE } }))
    expect(res.status).toBe(200)
    expect(Buffer.from(await res.arrayBuffer())).toEqual(MP3)
    expect(JSON.parse(String(calls[0].init.body)).input.text).toBe('Olá! Eu sou Esss, Bii, seu segundo cérebro.')
    expect((await (await status(req('/api/voice/speak', { userId: USERS.alice.id }))).json())).toEqual({ ready: false })

    reply = () => Response.json({ error: { details: [{ reason: 'API_KEY_IP_ADDRESS_BLOCKED' }] } }, { status: 403 })
    const ruim = await adminTest(req('/api/admin/voice', { method: 'POST', userId: USERS.admin.id, body: { apiKey: CHAVE } }))
    expect(ruim.status).toBe(502)
    expect((await ruim.json()).error).toMatch(/endereços IP/)
  })
})

describe('fala', () => {
  it('sem sessão 401; sem chave 503; nada chega ao Google', async () => {
    expect((await speak(req('/api/voice/speak', { method: 'POST', body: { text: 'oi' } }))).status).toBe(401)
    expect((await fala('oi')).status).toBe(503)
    expect(calls).toEqual([])
  })

  it('gera MP3 com a Aoede; chave no cabeçalho, não no endereço; conta os caracteres', async () => {
    await admin({ apiKey: CHAVE })
    const res = await fala('  Você  registrou Whisper. ')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('audio/mpeg')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(Buffer.from(await res.arrayBuffer())).toEqual(MP3)
    expect(calls[0].url).not.toContain(CHAVE)
    expect((calls[0].init.headers as Record<string, string>)['x-goog-api-key']).toBe(CHAVE)
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({ input: { text: 'Você registrou Whisper.' }, voice: { name: CLOUD_VOICE } })
    expect(await usados()).toBe('Você registrou Whisper.'.length)
  })

  it('o nome SB vai com a fonética aprovada; o resto da frase e os códigos não mudam', async () => {
    await admin({ apiKey: CHAVE })
    const nome = await fala('SB leu a peça SB-12.')
    expect(nome.status).toBe(200)
    expect(nome.headers.get('content-type')).toBe('audio/wav')
    expect((await fala('O cabo USB.')).headers.get('content-type')).toBe('audio/mpeg')
    const [com, sem] = calls.map((c) => JSON.parse(String(c.init.body)))
    expect(com.input.text).toBe('Esss, Bii leu a peça SB-12.')
    expect(com.input.customPronunciations.pronunciations).toHaveLength(2)
    expect(com.audioConfig.audioEncoding).toBe('LINEAR16')
    expect(sem).toMatchObject({ input: { text: 'O cabo USB.' }, audioConfig: { audioEncoding: 'MP3' } })
  })

  it('vazio 400; longo demais 413', async () => {
    await admin({ apiKey: CHAVE })
    expect((await fala('   ')).status).toBe(400)
    expect((await fala(123)).status).toBe(400)
    expect((await fala('a'.repeat(301))).status).toBe(413)
    expect(calls).toEqual([])
  })

  it('teto mensal: pedidos simultâneos não passam dele', async () => {
    await admin({ apiKey: CHAVE, monthlyLimit: 25 })
    const r = await Promise.all(Array.from({ length: 5 }, () => fala('dez letras')))
    expect(r.map((x) => x.status).sort()).toEqual([200, 200, 429, 429, 429])
    expect(calls).toHaveLength(2)
    expect(await usados()).toBe(20)
  })

  it('recusa do Google devolve o consumo e não expõe o motivo; queda de rede mantém (pode ter sido cobrada)', async () => {
    await admin({ apiKey: CHAVE })
    reply = () => Response.json({ error: { details: [{ reason: 'API_KEY_INVALID' }] } }, { status: 400 })
    const res = await fala('dez letras')
    expect(res.status).toBe(502)
    expect((await res.json()).error).toBe('A voz natural falhou agora.')
    expect(await usados()).toBe(0)
    reply = () => { throw new TypeError('fetch failed') }
    expect((await fala('dez letras')).status).toBe(502)
    expect(await usados()).toBe(10)
  })

  it('cota diária por pessoa → 429', async () => {
    await admin({ apiKey: CHAVE })
    vi.stubEnv('QUOTA_DAILY_SPEAK', '1')
    expect((await fala('oi')).status).toBe(200)
    expect((await fala('oi')).status).toBe(429)
  })
})
