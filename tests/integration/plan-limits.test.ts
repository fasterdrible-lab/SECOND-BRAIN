// Limite de fragmentos do plano gratuito (decisão do proprietário em 2026-12-15).
// O limite é reduzido por variável de ambiente para o teste não precisar criar 500 fragmentos.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as fragmentsGet } from '@/app/api/fragments/route'
import { POST as ingest } from '@/app/api/ingest/route'
import { POST as upload } from '@/app/api/upload/route'
import { POST as ingestUrl } from '@/app/api/ingest/url/route'
import { POST as ingestYoutube } from '@/app/api/ingest/youtube/route'
import { db } from '@/lib/db'
import { countFragments, saveFragments } from '@/lib/knowledge'
import { _resetAllRateLimits } from '@/lib/rateLimit'
import { FragmentLimitError, fragmentLimitFor } from '@/lib/planLimits'
import { req, USERS } from './helpers'

// Busca da página e da transcrição: se a rota chamar, o teste vê (deve recusar ANTES, com a memória cheia).
const buscas = vi.hoisted(() => ({ pagina: vi.fn(), video: vi.fn() }))
vi.mock('@/lib/safeFetch', async (orig) => ({
  ...(await orig<typeof import('@/lib/safeFetch')>()),
  safeFetchText: (...a: unknown[]) => { buscas.pagina(...a); throw new Error('não deveria buscar') },
}))
vi.mock('@/lib/youtubeTranscript', async (orig) => ({
  ...(await orig<typeof import('@/lib/youtubeTranscript')>()),
  fetchYoutubeTranscript: (...a: unknown[]) => { buscas.video(...a); throw new Error('não deveria buscar') },
}))

const A = USERS.alice.id
const FONTE = 'syn-limite-plano'
const curto = 'Anotação de teste do limite do plano gratuito. '.repeat(4) // 1 fragmento
const longo = 'Frase longa de teste para gerar vários fragmentos no limite do plano gratuito. '.repeat(80) // vários

const limitar = (n: number) => vi.stubEnv('FREE_PLAN_MAX_FRAGMENTS', String(n))
const ensinar = (userId: string, text: string) =>
  ingest(req('/api/ingest', { method: 'POST', userId, body: { text, source: FONTE } }))
const fragmento = (i: number) => ({
  id: `syn-lim-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`,
  text: `fragmento de teste ${i}`, source: FONTE, sourceType: 'text' as const, embedding: [], createdAt: '', topics: [],
})
const limpar = () => db().execute('DELETE FROM sb_fragments WHERE source = ?', [FONTE])

beforeEach(() => _resetAllRateLimits())
afterEach(async () => { vi.unstubAllEnvs(); await limpar() })
afterAll(async () => {
  await db().execute("UPDATE sb_users SET plan = 'free' WHERE id = ?", [USERS.bob.id])
})

describe('regra do plano', () => {
  it('gratuito: 500 por padrão; Pro e administrador: sem limite; 0 desliga; valor inválido volta ao padrão', () => {
    expect(fragmentLimitFor('free', 'user')).toBe(500)
    expect(fragmentLimitFor('pro', 'user')).toBeNull()
    expect(fragmentLimitFor('free', 'admin')).toBeNull()
    expect(fragmentLimitFor(undefined, undefined)).toBe(500) // sem cadastro conta como gratuito
    limitar(0); expect(fragmentLimitFor('free', 'user')).toBeNull()
    limitar(-3); expect(fragmentLimitFor('free', 'user')).toBe(500)
    vi.stubEnv('FREE_PLAN_MAX_FRAGMENTS', 'abc'); expect(fragmentLimitFor('free', 'user')).toBe(500)
  })
})

describe('importação no plano gratuito', () => {
  it('dentro do limite salva; no limite recusa com 403 e mensagem clara, sem salvar nada', async () => {
    const antes = await countFragments(A)
    limitar(antes + 1)
    expect((await ensinar(A, curto)).status).toBe(200)
    const cheio = await ensinar(A, curto)
    expect(cheio.status).toBe(403)
    const corpo = await cheio.json()
    expect(corpo).toMatchObject({ code: 'fragment_limit', limit: antes + 1, used: antes + 1 })
    expect(corpo.error).toMatch(/plano gratuito permite até \d+ fragmentos/)
    expect(await countFragments(A)).toBe(antes + 1)
  })

  it('conteúdo maior que o espaço restante é recusado inteiro (não salva pela metade)', async () => {
    const antes = await countFragments(A)
    limitar(antes + 2)
    const res = await ensinar(A, longo)
    expect(res.status).toBe(403)
    expect((await res.json()).error).toMatch(/restam 2/)
    expect(await countFragments(A)).toBe(antes)
  })

  it('arquivo, página e YouTube também respeitam o limite (página e vídeo recusados antes da busca)', async () => {
    limitar(await countFragments(A))
    const fd = new FormData()
    fd.append('file', new File([curto], 'nota.txt', { type: 'text/plain' }))
    const arq = await upload(new (await import('next/server')).NextRequest('http://localhost/api/upload', {
      method: 'POST', body: fd, headers: { 'x-user-id': A },
    }))
    expect(arq.status).toBe(403)
    buscas.pagina.mockClear(); buscas.video.mockClear()
    const pag = await ingestUrl(req('/api/ingest/url', { method: 'POST', userId: A, body: { url: 'https://example.com/' } }))
    const vid = await ingestYoutube(req('/api/ingest/youtube', { method: 'POST', userId: A, body: { url: 'https://youtu.be/dQw4w9WgXcQ' } }))
    expect([pag.status, vid.status]).toEqual([403, 403])
    expect(buscas.pagina).not.toHaveBeenCalled()
    expect(buscas.video).not.toHaveBeenCalled()
  })

  it('importações simultâneas não furam o teto (trava por usuário na gravação)', async () => {
    const antes = await countFragments(A)
    limitar(antes + 3)
    const r = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => saveFragments([fragmento(i)], A)))
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(3)
    expect(r.filter((x) => x.status === 'rejected').every((x) => (x as PromiseRejectedResult).reason instanceof FragmentLimitError)).toBe(true)
    expect(await countFragments(A)).toBe(antes + 3)
  })

  it('o limite de um usuário não afeta o outro', async () => {
    limitar(await countFragments(A))
    expect((await ensinar(A, curto)).status).toBe(403)
    expect((await ensinar(USERS.bob.id, curto)).status).toBe(200)
  })
})

describe('sem limite', () => {
  it('administrador e plano Pro importam mesmo com o limite do gratuito em 1', async () => {
    limitar(1)
    // Administrador no plano gratuito (como o de produção): isento pelo papel.
    await db().execute("UPDATE sb_users SET plan = 'free' WHERE id = ?", [USERS.admin.id])
    try {
      expect((await ensinar(USERS.admin.id, curto)).status).toBe(200)
    } finally {
      await db().execute("UPDATE sb_users SET plan = 'pro' WHERE id = ?", [USERS.admin.id])
    }
    await db().execute("UPDATE sb_users SET plan = 'pro' WHERE id = ?", [USERS.bob.id])
    expect((await ensinar(USERS.bob.id, curto)).status).toBe(200)
    await db().execute("UPDATE sb_users SET plan = 'free' WHERE id = ?", [USERS.bob.id])
    expect((await ensinar(USERS.bob.id, curto)).status).toBe(403)
  })
})

describe('tela', () => {
  it('GET /api/fragments informa o limite real: número no gratuito, null no administrador', async () => {
    limitar(42)
    const alice = await (await fragmentsGet(req('/api/fragments', { userId: A }))).json()
    const admin = await (await fragmentsGet(req('/api/fragments', { userId: USERS.admin.id }))).json()
    expect(alice.limit).toBe(42)
    expect(admin.limit).toBeNull()
  })
})
