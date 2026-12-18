// Memória: estado e favorito de cada conhecimento (PATCH /api/fragments/[id] e o GET da lista).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET } from '@/app/api/fragments/route'
import { DELETE, PATCH } from '@/app/api/fragments/[id]/route'
import { deleteUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { req, USERS } from './helpers'

const ALICE = USERS.alice.id
const F = 'syn-frag-a2' // fragmento sintético da Alice (seed)
const NOVO = 'syn-user-meta-teste'
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const marcar = (id: string, body: unknown, userId: string | null = ALICE) => PATCH(req(`/api/fragments/${id}`, { method: 'PATCH', userId: userId ?? undefined, body }), ctx(id))
const lista = async (userId: string) => (await (await GET(req('/api/fragments', { userId }))).json()).fragments as { id: string; state: string | null; favorite: boolean }[]
const doFragmento = async (userId: string, id: string) => (await lista(userId)).find((f) => f.id === id)
const limpar = async () => {
  await db().execute('DELETE FROM sb_fragment_meta WHERE user_id IN (?, ?)', [ALICE, NOVO])
  await db().execute('DELETE FROM sb_fragments WHERE user_id = ?', [NOVO])
  await db().execute('DELETE FROM sb_users WHERE id = ?', [NOVO])
}

beforeAll(async () => { await marcar(F, { favorite: false }); await limpar() })
afterAll(limpar)

describe('estado e favorito na Memória', () => {
  it('exige login', async () => {
    expect((await marcar(F, { favorite: true }, null)).status).toBe(401)
  })

  it('conhecimento sem marcação vem sem estado e não favorito', async () => {
    expect(await doFragmento(ALICE, F)).toMatchObject({ state: null, favorite: false })
  })

  it('marca estado e favorito, um sem apagar o outro, e a lista devolve', async () => {
    let r = await marcar(F, { state: 'testado' })
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ state: 'testado', favorite: false })
    r = await marcar(F, { favorite: true })
    expect(await r.json()).toMatchObject({ state: 'testado', favorite: true })
    expect(await doFragmento(ALICE, F)).toMatchObject({ state: 'testado', favorite: true })
    // Repetir o mesmo valor não é erro.
    expect((await marcar(F, { favorite: true })).status).toBe(200)
    r = await marcar(F, { state: null, favorite: false })
    expect(await r.json()).toMatchObject({ state: null, favorite: false })
  })

  it('recusa estado inválido e corpo vazio', async () => {
    for (const body of [{ state: 'aprendido' }, { favorite: 'sim' }, {}, null]) expect((await marcar(F, body)).status).toBe(400)
  })

  it('fragmento de outra pessoa ou inexistente responde 404 e nada é gravado', async () => {
    expect((await marcar(F, { favorite: true }, USERS.bob.id)).status).toBe(404)
    expect((await marcar('nao-existe', { state: 'validado' })).status).toBe(404)
    const [rows] = await db().query('SELECT * FROM sb_fragment_meta WHERE user_id = ? OR fragment_id = ?', [USERS.bob.id, 'nao-existe'])
    expect(rows).toHaveLength(0)
  })

  it('apagar o fragmento ou a conta apaga a marcação junto', async () => {
    await db().execute("INSERT INTO sb_users (id, name, email, password_hash, role, status) VALUES (?, 'Meta Sintético', 'meta.sintetico@example.test', 'x', 'user', 'active')", [NOVO])
    for (const id of ['syn-meta-f1', 'syn-meta-f2']) {
      await db().execute("INSERT INTO sb_fragments (id, text, source, source_type, embedding, user_id) VALUES (?, 't', 's', 'text', '[]', ?)", [id, NOVO])
      expect((await marcar(id, { state: 'hipotese', favorite: true }, NOVO)).status).toBe(200)
    }
    expect((await DELETE(req('/api/fragments/syn-meta-f1', { method: 'DELETE', userId: NOVO }), ctx('syn-meta-f1'))).status).toBe(200)
    const [um] = await db().query('SELECT fragment_id FROM sb_fragment_meta WHERE user_id = ?', [NOVO])
    expect(um).toEqual([{ fragment_id: 'syn-meta-f2' }])
    await deleteUser(NOVO)
    const [nada] = await db().query('SELECT * FROM sb_fragment_meta WHERE user_id = ?', [NOVO])
    expect(nada).toHaveLength(0)
  })
})
