// Testes de BANCO: src/lib/knowledge.ts e src/lib/history.ts contra second_brain_test.
import { describe, expect, it } from 'vitest'
import { countFragments, deleteFragment, readKnowledge, readKnowledgeLight, saveFragments } from '@/lib/knowledge'
import { readHistory, saveConversation } from '@/lib/history'
import { db } from '@/lib/db'
import { USERS } from './helpers'

describe('banco de teste', () => {
  it('está conectado ao second_brain_test (nunca outro banco)', async () => {
    const [rows] = await db().query('SELECT DATABASE() AS d')
    expect((rows as { d: string }[])[0].d).toBe('second_brain_test')
  })
})

describe('knowledge (fragmentos)', () => {
  it('cada usuário lê só os próprios fragmentos; órfãos não aparecem', async () => {
    const alice = await readKnowledgeLight(USERS.alice.id)
    const bob = await readKnowledgeLight(USERS.bob.id)
    expect(alice.fragments).toHaveLength(8)
    expect(bob.fragments).toHaveLength(3)
    expect(alice.fragments.some((f) => f.text.includes('PRIVADO do Bob'))).toBe(false)
    expect([...alice.fragments, ...bob.fragments].some((f) => f.id === 'syn-frag-orfao')).toBe(false)
  })

  it('readKnowledgeLight não carrega embeddings; readKnowledge carrega', async () => {
    const light = await readKnowledgeLight(USERS.alice.id)
    expect(light.fragments.every((f) => f.embedding.length === 0)).toBe(true)
    const full = await readKnowledge(USERS.alice.id)
    expect(full.fragments.find((f) => f.id === 'syn-frag-a1')?.embedding).toHaveLength(1536)
    expect(full.fragments.find((f) => f.id === 'syn-frag-a7')?.embedding).toEqual([]) // caso "sem embedding"
  })

  it('salva, conta e apaga um fragmento, preservando acentuação', async () => {
    const id = `syn-tmp-${Date.now()}`
    const antes = await countFragments(USERS.alice.id)
    await saveFragments([{ id, text: 'Conteúdo com ação, coração e “aspas”.', source: 'teste', sourceType: 'text', embedding: [0.1, 0.2], createdAt: '', topics: ['teste'] }], USERS.alice.id)
    expect(await countFragments(USERS.alice.id)).toBe(antes + 1)
    const lido = (await readKnowledgeLight(USERS.alice.id)).fragments.find((f) => f.id === id)
    expect(lido?.text).toBe('Conteúdo com ação, coração e “aspas”.')
    expect(lido?.topics).toEqual(['teste'])
    await deleteFragment(id, USERS.alice.id)
    expect(await countFragments(USERS.alice.id)).toBe(antes)
  })

  it('um usuário não consegue apagar fragmento de outro', async () => {
    await deleteFragment('syn-frag-a1', USERS.bob.id)
    const alice = await readKnowledgeLight(USERS.alice.id)
    expect(alice.fragments.some((f) => f.id === 'syn-frag-a1')).toBe(true)
  })
})

describe('history (conversas)', () => {
  it('salva e lê conversa isolada por usuário', async () => {
    const q = `Pergunta de teste ${Date.now()}`
    await saveConversation(q, 'Resposta de teste', USERS.bob.id)
    expect((await readHistory(USERS.bob.id)).some((c) => c.question === q)).toBe(true)
    expect((await readHistory(USERS.alice.id)).some((c) => c.question === q)).toBe(false)
  })
})
