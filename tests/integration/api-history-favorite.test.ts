// Histórico: conversa favorita (PATCH /api/history/[id] { favorite }) sem mexer na avaliação.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/history/route'
import { PATCH } from '@/app/api/history/[id]/route'
import { db } from '@/lib/db'
import { saveConversation } from '@/lib/history'
import { req, USERS } from './helpers'

const ALICE = USERS.alice.id
let id = ''
const ctx = () => ({ params: Promise.resolve({ id }) })
const marcar = (body: unknown, userId: string | null = ALICE) => PATCH(req(`/api/history/${id}`, { method: 'PATCH', userId: userId ?? undefined, body }), ctx())
const daLista = async () => ((await (await GET(req('/api/history', { userId: ALICE }))).json()).conversations as { id: string; favorite: boolean; rating: number | null }[]).find((c) => c.id === id)

beforeAll(async () => { id = await saveConversation('pergunta favorita sintética', 'resposta sintética', ALICE) })
afterAll(async () => {
  await db().execute('DELETE FROM sb_answer_meta WHERE conversation_id = ?', [id])
  await db().execute('DELETE FROM sb_conversations WHERE id = ?', [id])
})

describe('conversa favorita', () => {
  it('conversa nova vem como não favorita', async () => {
    expect(await daLista()).toMatchObject({ favorite: false, rating: null })
  })

  it('marca e desmarca, sem apagar a avaliação, e a lista devolve', async () => {
    expect(await (await marcar({ rating: 1 })).json()).toMatchObject({ rating: 1, favorite: false })
    expect(await (await marcar({ favorite: true })).json()).toMatchObject({ rating: 1, favorite: true })
    expect(await daLista()).toMatchObject({ favorite: true, rating: 1 })
    expect(await (await marcar({ rating: null })).json()).toMatchObject({ rating: null, favorite: true })
    expect(await (await marcar({ favorite: false })).json()).toMatchObject({ favorite: false })
  })

  it('recusa valor inválido, corpo vazio, sem login e conversa de outra pessoa', async () => {
    for (const body of [{ favorite: 'sim' }, {}, null]) expect((await marcar(body)).status).toBe(400)
    expect((await marcar({ favorite: true }, null)).status).toBe(401)
    expect((await marcar({ favorite: true }, USERS.bob.id)).status).toBe(404)
    expect(await daLista()).toMatchObject({ favorite: false })
  })

  // Produção: a tabela foi criada (versão 42b4970) sem a coluna favorite.
  it('tabela criada antes das favoritas ganha a coluna sozinha, sem perder a avaliação', async () => {
    await marcar({ rating: -1 })
    await db().execute('ALTER TABLE sb_answer_meta DROP COLUMN favorite')
    vi.resetModules() // módulo novo: ensureTable roda de novo, como num servidor recém-publicado
    const { readAnswerMeta } = await import('@/lib/answerMeta')
    const meta = await readAnswerMeta(ALICE)
    expect(meta.get(id)).toMatchObject({ rating: -1, favorite: false })
    const [cols] = await db().query("SHOW COLUMNS FROM sb_answer_meta LIKE 'favorite'")
    expect(cols).toHaveLength(1)
  })
})
