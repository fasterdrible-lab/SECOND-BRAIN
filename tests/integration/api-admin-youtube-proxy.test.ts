// Proxy Webshare no painel do admin (YouTube SIMULADO: fetchYoutubeTranscript falso). Nenhuma chamada real.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type mysql from 'mysql2/promise'
import { GET, POST, PUT } from '@/app/api/admin/youtube-proxy/route'
import { POST as ingestYoutube } from '@/app/api/ingest/youtube/route'
import { db } from '@/lib/db'
import { getYoutubeProxy, TEST_VIDEO } from '@/lib/youtubeProxy'
import { TranscriptError } from '@/lib/youtubeTranscript'
import { req, USERS } from './helpers'

const USUARIO = 'sintetico-usuario-ab12', SENHA = 'senha-sintetica-proxy-9z8y'
let chamadas: { video: string; proxy?: { user: string; pass: string } }[] = []
let resposta: () => unknown = () => [{ text: 'olá', start: 0, duration: 1 }]

vi.mock('@/lib/youtubeTranscript', async (orig) => ({
  ...(await orig<typeof import('@/lib/youtubeTranscript')>()),
  fetchYoutubeTranscript: async (video: string, opts: { proxy?: { user: string; pass: string } }) => { chamadas.push({ video, proxy: opts.proxy }); return resposta() },
}))

const put = (body: unknown) => PUT(req('/api/admin/youtube-proxy', { method: 'PUT', userId: USERS.admin.id, body }))
const testar = (body: unknown = {}) => POST(req('/api/admin/youtube-proxy', { method: 'POST', userId: USERS.admin.id, body }))
const limpar = () => db().execute("DELETE FROM sb_settings WHERE name = 'youtube.proxy'")

beforeEach(async () => {
  await GET(req('/api/admin/youtube-proxy', { userId: USERS.admin.id })) // cria a tabela
  await limpar()
  chamadas = []
  resposta = () => [{ text: 'olá', start: 0, duration: 1 }]
})
afterEach(() => vi.unstubAllEnvs())
afterAll(limpar)

describe('admin: login do Webshare', () => {
  it('só admin lê, grava e testa', async () => {
    for (const userId of [undefined, USERS.alice.id]) {
      expect((await GET(req('/api/admin/youtube-proxy', { userId }))).status).toBe(403)
      expect((await PUT(req('/api/admin/youtube-proxy', { method: 'PUT', userId, body: { user: USUARIO, pass: SENHA } }))).status).toBe(403)
      expect((await POST(req('/api/admin/youtube-proxy', { method: 'POST', userId, body: {} }))).status).toBe(403)
    }
    expect(chamadas).toEqual([])
  })

  it('grava cifrado; a resposta nunca traz a senha nem o usuário inteiro; tira o "-rotate"', async () => {
    const res = await put({ user: `${USUARIO}-rotate`, pass: SENHA })
    expect(res.status).toBe(200)
    const txt = await res.text()
    expect(txt).not.toContain(SENHA)
    expect(txt).not.toContain(USUARIO)
    expect(JSON.parse(txt)).toMatchObject({ source: 'admin', userHint: '••••ab12', unreadable: false })
    const [rows] = await db().query<mysql.RowDataPacket[]>("SELECT value FROM sb_settings WHERE name = 'youtube.proxy'")
    expect(rows[0].value).toMatch(/^v1:/)
    expect(rows[0].value).not.toContain(SENHA)
    expect(await getYoutubeProxy()).toEqual({ user: USUARIO, pass: SENHA })
  })

  it('recusa login incompleto ou malformado', async () => {
    for (const body of [{ user: USUARIO }, { pass: SENHA }, { user: '', pass: SENHA }, { user: 'com espaço', pass: SENHA }, { user: USUARIO, pass: 'x'.repeat(201) }, null]) {
      expect((await put(body)).status).toBe(400)
    }
  })

  it('sem login no painel vale o .env; o do painel tem prioridade; remover volta ao .env', async () => {
    vi.stubEnv('WEBSHARE_USER', 'usuario-do-env-0001')
    vi.stubEnv('WEBSHARE_PASS', 'senha-do-env')
    expect(await (await GET(req('/api/admin/youtube-proxy', { userId: USERS.admin.id }))).json()).toMatchObject({ source: 'env', userHint: '••••0001' })
    await put({ user: USUARIO, pass: SENHA })
    expect(await getYoutubeProxy()).toEqual({ user: USUARIO, pass: SENHA })
    expect(await (await put({ user: null, pass: null })).json()).toMatchObject({ source: 'env' })
    expect(await getYoutubeProxy()).toEqual({ user: 'usuario-do-env-0001', pass: 'senha-do-env' })
    vi.stubEnv('WEBSHARE_USER', '')
    expect(await getYoutubeProxy()).toBeUndefined()
  })

  it('a importação do YouTube usa o login do painel', async () => {
    await put({ user: USUARIO, pass: SENHA })
    resposta = () => { throw new TranscriptError('DISABLED', 'sem legendas') }
    const res = await ingestYoutube(req('/api/ingest/youtube', { method: 'POST', userId: USERS.bob.id, body: { url: 'https://youtu.be/dQw4w9WgXcQ' } }))
    expect(res.status).toBe(422)
    expect(chamadas[0].proxy).toEqual({ user: USUARIO, pass: SENHA })
  })
})

describe('admin: testar o proxy', () => {
  it('testa o login digitado sem salvar', async () => {
    const res = await testar({ user: USUARIO, pass: SENHA })
    expect(res.status).toBe(200)
    expect(chamadas).toEqual([{ video: TEST_VIDEO, proxy: { user: USUARIO, pass: SENHA } }])
    expect(await getYoutubeProxy()).toBeUndefined()
  })

  it('sem nada digitado usa o salvo; sem nenhum, explica', async () => {
    expect((await testar()).status).toBe(400)
    await put({ user: USUARIO, pass: SENHA })
    expect((await testar()).status).toBe(200)
    expect(chamadas[0].proxy).toEqual({ user: USUARIO, pass: SENHA })
  })

  it('vídeo sem legenda conta como sucesso (chegou ao YouTube); senha recusada e bloqueio vêm explicados', async () => {
    resposta = () => { throw new TranscriptError('NO_TRANSCRIPT', 'outro idioma', ['ja']) }
    expect((await testar({ user: USUARIO, pass: SENHA })).status).toBe(200)

    resposta = () => { throw new TypeError('fetch failed', { cause: new Error('Proxy response (407) !== 200 when HTTP Tunneling') }) }
    const recusado = await testar({ user: USUARIO, pass: SENHA })
    expect(recusado.status).toBe(502)
    expect((await recusado.json()).error).toMatch(/recusou o usuário ou a senha/)

    resposta = () => { throw new TranscriptError('BLOCKED', 'not a bot') }
    expect((await (await testar({ user: USUARIO, pass: SENHA })).json()).error).toMatch(/bloqueou/)
  })
})
