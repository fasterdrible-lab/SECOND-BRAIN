// Vetores por modelo (sb_fragment_embeddings) e rota de indexação do admin.
// O Ollama é SIMULADO (fetch falso); nenhum provedor real é chamado.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type mysql from 'mysql2/promise'
import { GET as statusGet, POST as indexPost } from '@/app/api/admin/embeddings/route'
import { clearEmbeddingCache, LEGACY_EMBEDDING_MODEL } from '@/lib/embeddings'
import {
  deleteFragment, embeddingCoverage, listFragmentsMissingEmbedding, readKnowledge, saveEmbeddings, saveFragments,
} from '@/lib/knowledge'
import { db } from '@/lib/db'
import { req, USERS } from './helpers'

const MODEL = 'ollama:embeddinggemma'
const rowsFor = async (id: string) => {
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT model, dim FROM sb_fragment_embeddings WHERE fragment_id = ?', [id])
  return rows
}
const legacyColumn = async (id: string) => {
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT embedding FROM sb_fragments WHERE id = ?', [id])
  return rows[0]?.embedding as string | undefined
}

describe('armazenamento por modelo', () => {
  const id = `syn-emb-${Date.now()}`
  afterAll(async () => { await deleteFragment(id, USERS.bob.id) })

  it('vetor local vai para sb_fragment_embeddings; a coluna legada fica vazia', async () => {
    await saveFragments([{ id, text: 'Fragmento com vetor local', source: 't', sourceType: 'text', embedding: [0.1, 0.2, 0.3], embeddingModel: MODEL, createdAt: '', topics: [] }], USERS.bob.id)
    expect(await rowsFor(id)).toEqual([{ model: MODEL, dim: 3 }])
    expect(await legacyColumn(id)).toBe('[]')
  })

  it('readKnowledge lê só os vetores do modelo pedido', async () => {
    const local = (await readKnowledge(USERS.bob.id, MODEL)).fragments
    expect(local.find((f) => f.id === id)).toMatchObject({ embedding: [0.1, 0.2, 0.3], embeddingModel: MODEL })
    expect(local.find((f) => f.id === 'syn-frag-b1')?.embedding).toEqual([]) // só tem vetor OpenAI

    const legado = (await readKnowledge(USERS.bob.id)).fragments
    expect(legado.find((f) => f.id === id)?.embedding).toEqual([])
    expect(legado.find((f) => f.id === 'syn-frag-b1')).toMatchObject({ embeddingModel: LEGACY_EMBEDDING_MODEL })
    expect(legado.find((f) => f.id === 'syn-frag-b1')?.embedding).toHaveLength(1536)
  })

  it('apagar o fragmento apaga os vetores dele; de outro usuário, não', async () => {
    await deleteFragment(id, USERS.alice.id)
    expect(await rowsFor(id)).toHaveLength(1)
    await deleteFragment(id, USERS.bob.id)
    expect(await rowsFor(id)).toHaveLength(0)
  })

  it('saveEmbeddings ignora id inexistente e vetor vazio', async () => {
    expect(await saveEmbeddings(MODEL, [{ id: 'nao-existe', vector: [1] }, { id: 'syn-frag-b1', vector: [] }])).toBe(1)
    expect(await rowsFor('nao-existe')).toHaveLength(0)
    expect(await rowsFor('syn-frag-b1')).toHaveLength(0)
  })
})

describe('rota /api/admin/embeddings', () => {
  const env = { ...process.env }
  let ollamaCalls = 0
  beforeAll(async () => {
    await db().execute('DELETE FROM sb_fragment_embeddings')
    clearEmbeddingCache()
  })
  afterEach(() => {
    process.env = { ...env }
    vi.unstubAllGlobals()
  })
  afterAll(async () => { await db().execute('DELETE FROM sb_fragment_embeddings') })

  const useOllama = (status = 200) => {
    process.env.EMBEDDING_PROVIDER = 'ollama'
    process.env.OLLAMA_BASE_URL = 'http://ollama.test:11434'
    vi.stubGlobal('fetch', vi.fn(async (_u: unknown, init?: RequestInit) => {
      ollamaCalls++
      if (status !== 200) return new Response('', { status })
      const input = JSON.parse(String(init?.body)).input as string[]
      return new Response(JSON.stringify({ embeddings: input.map(() => [0.5, 0.5]) }), { status: 200 })
    }))
  }

  it.each([['sem usuário', undefined], ['usuário comum', USERS.alice.id]])('%s → 403', async (_n, userId) => {
    expect((await statusGet(req('/api/admin/embeddings', { userId }))).status).toBe(403)
    expect((await indexPost(req('/api/admin/embeddings', { method: 'POST', userId }))).status).toBe(403)
  })

  it('com o provedor legado não há indexação', async () => {
    delete process.env.EMBEDDING_PROVIDER
    const s = await (await statusGet(req('/api/admin/embeddings', { userId: USERS.admin.id }))).json()
    expect(s).toEqual({ provider: 'openai', model: LEGACY_EMBEDDING_MODEL, indexable: false })
    expect((await indexPost(req('/api/admin/embeddings', { method: 'POST', userId: USERS.admin.id }))).status).toBe(409)
  })

  it('Ollama fora do ar → 502 e nada gravado', async () => {
    useOllama(400)
    const res = await indexPost(req('/api/admin/embeddings', { method: 'POST', userId: USERS.admin.id }))
    expect(res.status).toBe(502)
    expect((await embeddingCoverage(MODEL)).indexed).toBe(0)
  })

  it('indexa em lotes até não sobrar nada pendente', async () => {
    useOllama()
    const before = await (await statusGet(req('/api/admin/embeddings', { userId: USERS.admin.id }))).json()
    expect(before).toMatchObject({ indexable: true, model: MODEL, indexed: 0 })
    expect(before.total).toBeGreaterThan(0)

    let last: { remaining: number; done: number; total: number } | undefined
    for (let i = 0; i < 10; i++) {
      const res = await indexPost(req('/api/admin/embeddings', { method: 'POST', userId: USERS.admin.id }))
      expect(res.status).toBe(200)
      last = await res.json()
      if (last!.remaining === 0) break
    }
    expect(last).toMatchObject({ remaining: 0, done: before.total, total: before.total })
    expect(await listFragmentsMissingEmbedding(MODEL, 10)).toEqual([])
    expect(ollamaCalls).toBeGreaterThan(0)
  })
})
