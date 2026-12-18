// Primeiro acesso: quando aparece e quando deixa de aparecer.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET, POST } from '@/app/api/onboarding/route'
import { db } from '@/lib/db'
import { req, USERS } from './helpers'

const NOVO = 'syn-user-onboarding-teste'
const ver = async (userId: string) => (await (await GET(req('/api/onboarding', { userId }))).json()).show as boolean
const limpar = async () => {
  await db().execute('DELETE FROM sb_fragments WHERE user_id = ?', [NOVO])
  await db().execute('DELETE FROM sb_onboarding WHERE user_id = ?', [NOVO]).catch((e: { code?: string }) => { if (e.code !== 'ER_NO_SUCH_TABLE') throw e })
}

beforeAll(async () => { await GET(req('/api/onboarding', { userId: NOVO })); await limpar() })
afterAll(limpar)

describe('primeiro acesso', () => {
  it('exige login', async () => {
    expect((await GET(req('/api/onboarding'))).status).toBe(401)
    expect((await POST(req('/api/onboarding', { method: 'POST', body: { skipped: true } }))).status).toBe(401)
  })

  it('conta sem memória e sem registro vê; com algo guardado, não vê', async () => {
    expect(await ver(NOVO)).toBe(true)
    await db().execute("INSERT INTO sb_fragments (id, text, source, source_type, embedding, user_id) VALUES ('syn-onb-f1', 't', 's', 'text', '[]', ?)", [NOVO])
    expect(await ver(NOVO)).toBe(false)
    await db().execute("DELETE FROM sb_fragments WHERE id = 'syn-onb-f1'")
    expect(await ver(NOVO)).toBe(true)
  })

  it('concluir ou pular grava e a tela não volta; repetir não dá erro', async () => {
    const res = await POST(req('/api/onboarding', { method: 'POST', userId: NOVO, body: { skipped: true } }))
    expect(res.status).toBe(200)
    expect(await ver(NOVO)).toBe(false)
    expect((await POST(req('/api/onboarding', { method: 'POST', userId: NOVO, body: { skipped: false } }))).status).toBe(200)
  })

  it('os usuários sintéticos já passaram pelo primeiro acesso', async () => {
    expect(await ver(USERS.admin.id)).toBe(false)
  })

  it('recusa corpo inválido', async () => {
    for (const body of [{}, { skipped: 'sim' }, null]) expect((await POST(req('/api/onboarding', { method: 'POST', userId: NOVO, body }))).status).toBe(400)
  })
})
