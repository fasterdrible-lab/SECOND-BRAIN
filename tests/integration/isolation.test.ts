// Tarefa 1.6 — isolamento de dados entre usuários. Alice e Bob (seed sintético) tentam ler,
// criar, atualizar, apagar, exportar, buscar, ver histórico e grafo um do outro.
// A busca pela rota /api/query (contexto enviado à IA) está em api-query.test.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as fragmentsGet, DELETE as fragmentsClear } from '@/app/api/fragments/route'
import { DELETE as fragmentDelete } from '@/app/api/fragments/[id]/route'
import { GET as historyGet, DELETE as historyClear } from '@/app/api/history/route'
import { DELETE as historyDelete } from '@/app/api/history/[id]/route'
import { GET as exportGet } from '@/app/api/vault/export/route'
import { GET as graphGet } from '@/app/api/vault/graph/route'
import { POST as ingest } from '@/app/api/ingest/route'
import { POST as upload } from '@/app/api/upload/route'
import { POST as ingestUrl } from '@/app/api/ingest/url/route'
import { PATCH as profilePatch } from '@/app/api/auth/profile/route'
import { DELETE as sessionDelete } from '@/app/api/auth/sessions/[id]/route'
import { GET as sessionsGet } from '@/app/api/auth/sessions/route'
import { proxy } from '@/proxy'
import { db } from '@/lib/db'
import { readHistory, saveConversation } from '@/lib/history'
import { readKnowledge, readKnowledgeLight, saveFragments } from '@/lib/knowledge'
import { TEST_JWT_SECRET } from '../setup/test-env'
import { req, routeCtx, sessionCookie, USERS } from './helpers'

const A = USERS.alice.id
const B = USERS.bob.id
// Usuário temporário para os testes destrutivos ("apagar tudo"), sem tocar nos dados do seed.
const CAROL = 'syn-tmp-carol'

// Textos que só existem nos fragmentos/conversas da Alice.
const SEGREDOS_ALICE = ['levain', 'suculentas', 'Vosk', 'renda fixa', 'jardinagem']
const semAlice = (texto: string) => SEGREDOS_ALICE.forEach((s) => expect(texto).not.toContain(s))

async function contagens() {
  const [rows] = await db().query<import('mysql2').RowDataPacket[]>(
    `SELECT user_id, COUNT(*) c FROM sb_fragments WHERE user_id IN (?, ?) GROUP BY user_id
     UNION ALL SELECT CONCAT('conv:', user_id), COUNT(*) FROM sb_conversations WHERE user_id IN (?, ?) GROUP BY user_id`,
    [A, B, A, B],
  )
  return Object.fromEntries(rows.map((r) => [r.user_id, Number(r.c)]))
}

let antes: Record<string, number>
beforeAll(async () => {
  await db().execute(
    `INSERT INTO sb_users (id, name, email, password_hash, plan, role, status) VALUES (?, 'Carol Temporária', 'carol.tmp@example.test', 'x', 'free', 'user', 'active')
     ON DUPLICATE KEY UPDATE status = 'active'`,
    [CAROL],
  )
  antes = await contagens()
})
afterAll(async () => {
  await db().execute('DELETE FROM sb_fragments WHERE user_id = ?', [CAROL])
  await db().execute('DELETE FROM sb_conversations WHERE user_id = ?', [CAROL])
  await db().execute('DELETE FROM sb_sessions WHERE user_id = ?', [CAROL])
  await db().execute('DELETE FROM sb_users WHERE id = ?', [CAROL])
  // Nenhum teste deste arquivo pode ter alterado os dados de Alice e Bob.
  expect(await contagens()).toEqual(antes)
})

describe('leitura', () => {
  it('Bob lista só os próprios fragmentos; Alice só os dela; órfãos não aparecem para ninguém', async () => {
    const b = await (await fragmentsGet(req('/api/fragments', { userId: B }))).json()
    expect(b.fragments.map((f: { id: string }) => f.id).sort()).toEqual(['syn-frag-b1', 'syn-frag-b2', 'syn-frag-b3'])
    semAlice(JSON.stringify(b))
    const a = await (await fragmentsGet(req('/api/fragments', { userId: A }))).json()
    expect(a.fragments.every((f: { id: string }) => f.id.startsWith('syn-frag-a'))).toBe(true)
    expect(JSON.stringify(a)).not.toContain('PRIVADO do Bob')
    expect(JSON.stringify([a, b])).not.toContain('syn-frag-orfao')
  })
})

describe('criação', () => {
  it('o que Bob cria (texto, arquivo) fica com Bob e não aparece para Alice', async () => {
    const marca = `criado-pelo-bob-${Date.now()}`
    const texto = `${marca}: anotação sintética longa o bastante para virar um fragmento de conhecimento do Bob.`
    expect((await ingest(req('/api/ingest', { method: 'POST', userId: B, body: { text: texto } }))).status).toBe(200)
    const form = new FormData()
    form.set('file', new File([`${marca} arquivo: ${texto}`], `${marca}.txt`))
    const { NextRequest } = await import('next/server')
    const up = await upload(new NextRequest('http://localhost/api/upload', { method: 'POST', headers: { 'x-user-id': B }, body: form }))
    expect(up.status).toBe(200)

    const doBob = (await readKnowledgeLight(B)).fragments.filter((f) => f.text.includes(marca))
    expect(doBob.length).toBe(2)
    expect(JSON.stringify(await readKnowledgeLight(A))).not.toContain(marca)
    for (const f of doBob) await fragmentDelete(req(`/api/fragments/${f.id}`, { method: 'DELETE', userId: B }), routeCtx(f.id))
  })

  it('pelo proxy, x-user-id forjado pelo cliente não muda o dono (vale também em rota pública)', async () => {
    const { cookie } = await sessionCookie(TEST_JWT_SECRET, B)
    const protegida = await proxy(req('/api/ingest', { method: 'POST', userId: A, cookie, body: { text: 'x' } }))
    expect(protegida.headers.get('x-middleware-request-x-user-id')).toBe(B)

    // Rota pública: o cabeçalho forjado é removido antes de chegar à rota.
    const r = req('/api/auth/login', { method: 'POST', userId: A, body: {} })
    r.headers.set('x-user-role', 'admin')
    const publica = await proxy(r)
    expect(publica.headers.get('x-middleware-next')).toBe('1')
    expect(publica.headers.get('x-middleware-request-x-user-id')).toBeNull()
    expect(publica.headers.get('x-middleware-request-x-user-role')).toBeNull()
    expect(publica.headers.get('x-middleware-override-headers') ?? '').not.toMatch(/x-user-id|x-user-role/)
  })
})

describe('atualização', () => {
  it('Bob gravando um fragmento com o id de um da Alice não altera o dela', async () => {
    const original = (await readKnowledgeLight(A)).fragments.find((f) => f.id === 'syn-frag-a1')!
    await saveFragments([{
      id: 'syn-frag-a1', text: 'SOBRESCRITO PELO BOB', source: 'ataque', sourceType: 'text',
      embedding: [0.1, 0.2, 0.3], embeddingModel: 'ollama:teste-isolamento', createdAt: new Date().toISOString(), topics: [],
    }], B)
    const depois = (await readKnowledgeLight(A)).fragments.find((f) => f.id === 'syn-frag-a1')!
    expect(depois.text).toBe(original.text)
    expect(JSON.stringify(await readKnowledgeLight(B))).not.toContain('SOBRESCRITO')
    const [vet] = await db().query<import('mysql2').RowDataPacket[]>(
      "SELECT COUNT(*) c FROM sb_fragment_embeddings WHERE fragment_id = 'syn-frag-a1' AND model = 'ollama:teste-isolamento'",
    )
    expect(Number(vet[0].c)).toBe(0)
  })

  it('perfil: Bob só altera o próprio nome, mesmo mandando o id da Alice no corpo', async () => {
    const { cookie } = await sessionCookie(TEST_JWT_SECRET, B)
    const [[alice]] = await db().query<import('mysql2').RowDataPacket[]>('SELECT name FROM sb_users WHERE id = ?', [A])
    const [[bob]] = await db().query<import('mysql2').RowDataPacket[]>('SELECT name FROM sb_users WHERE id = ?', [B])
    const res = await profilePatch(req('/api/auth/profile', { method: 'PATCH', cookie, body: { id: A, userId: A, name: 'Bob Renomeado' } }))
    expect(res.status).toBe(200)
    const [[a2]] = await db().query<import('mysql2').RowDataPacket[]>('SELECT name FROM sb_users WHERE id = ?', [A])
    const [[b2]] = await db().query<import('mysql2').RowDataPacket[]>('SELECT name FROM sb_users WHERE id = ?', [B])
    expect(a2.name).toBe(alice.name)
    expect(b2.name).toBe('Bob Renomeado')
    await db().execute('UPDATE sb_users SET name = ? WHERE id = ?', [bob.name, B])
  })
})

describe('exclusão', () => {
  it('Bob apagando fragmento da Alice → 404 (igual a inexistente) e o fragmento continua', async () => {
    const res = await fragmentDelete(req('/api/fragments/syn-frag-a1', { method: 'DELETE', userId: B }), routeCtx('syn-frag-a1'))
    expect(res.status).toBe(404)
    const inexistente = await fragmentDelete(req('/api/fragments/nao-existe', { method: 'DELETE', userId: B }), routeCtx('nao-existe'))
    expect(inexistente.status).toBe(404)
    expect(await res.json()).toEqual(await inexistente.json())
    expect((await readKnowledgeLight(A)).fragments.some((f) => f.id === 'syn-frag-a1')).toBe(true)
  })

  it('Bob apagando conversa da Alice → 404 e a conversa continua', async () => {
    const res = await historyDelete(req('/api/history/syn-conv-a1', { method: 'DELETE', userId: B }), routeCtx('syn-conv-a1'))
    expect(res.status).toBe(404)
    expect((await readHistory(A)).some((c) => c.id === 'syn-conv-a1')).toBe(true)
  })

  it('o dono apaga o próprio fragmento e a própria conversa → 200', async () => {
    const id = `syn-tmp-frag-${Date.now()}`
    await saveFragments([{ id, text: 'temporário', source: 't', sourceType: 'text', embedding: [], createdAt: new Date().toISOString(), topics: [] }], CAROL)
    expect((await fragmentDelete(req(`/api/fragments/${id}`, { method: 'DELETE', userId: CAROL }), routeCtx(id))).status).toBe(200)
    await saveConversation('pergunta da Carol', 'resposta', CAROL)
    const conv = (await readHistory(CAROL))[0]
    expect((await historyDelete(req(`/api/history/${conv.id}`, { method: 'DELETE', userId: CAROL }), routeCtx(conv.id))).status).toBe(200)
  })

  it('"apagar tudo" (fragmentos e histórico) só afeta quem pediu', async () => {
    await saveFragments([{ id: `syn-tmp-frag-c-${Date.now()}`, text: 'da Carol', source: 't', sourceType: 'text', embedding: [], createdAt: new Date().toISOString(), topics: [] }], CAROL)
    await saveConversation('outra da Carol', 'resposta', CAROL)
    expect((await fragmentsClear(req('/api/fragments', { method: 'DELETE', userId: CAROL }))).status).toBe(200)
    expect((await historyClear(req('/api/history', { method: 'DELETE', userId: CAROL }))).status).toBe(200)
    expect((await readKnowledgeLight(CAROL)).fragments).toHaveLength(0)
    expect(await readHistory(CAROL)).toHaveLength(0)
    expect(await contagens()).toEqual(antes)
  })

  it('Bob não encerra sessão da Alice → 404 e a sessão dela continua', async () => {
    const alice = await sessionCookie(TEST_JWT_SECRET, A)
    const bob = await sessionCookie(TEST_JWT_SECRET, B)
    const res = await sessionDelete(
      req(`/api/auth/sessions/${alice.sid}`, { method: 'DELETE', userId: B, sessionId: bob.sid }), routeCtx(alice.sid),
    )
    expect(res.status).toBe(404)
    const lista = await (await sessionsGet(req('/api/auth/sessions', { userId: A, sessionId: alice.sid }))).json()
    expect(lista.sessions.some((s: { id: string }) => s.id === alice.sid)).toBe(true)
    const deBob = await (await sessionsGet(req('/api/auth/sessions', { userId: B, sessionId: bob.sid }))).json()
    expect(deBob.sessions.some((s: { id: string }) => s.id === alice.sid)).toBe(false)
  })
})

describe('exportação', () => {
  it.each(['json', 'markdown'])('formato %s: Bob exporta só o que é dele', async (format) => {
    const res = await exportGet(req(`/api/vault/export?format=${format}`, { userId: B }))
    expect(res.status).toBe(200)
    const corpo = await res.text()
    expect(corpo).toContain('PRIVADO do Bob')
    expect(corpo).toContain('V60')
    semAlice(corpo)
    expect(corpo).not.toContain('syn-frag-orfao')
  })
})

describe('busca', () => {
  it('o conjunto pesquisado (legado e vetores por modelo) é só do usuário', async () => {
    const legado = await readKnowledge(B)
    expect(legado.fragments.every((f) => f.id.startsWith('syn-frag-b'))).toBe(true)
    // Vetor de outro modelo gravado no fragmento da Alice não entra na busca do Bob.
    const modelo = 'ollama:isolamento-busca'
    await db().execute(
      "INSERT INTO sb_fragment_embeddings (fragment_id, model, dim, `vector`) VALUES ('syn-frag-a5', ?, 3, '[1,0,0]')", [modelo],
    )
    try {
      const doBob = await readKnowledge(B, modelo)
      expect(doBob.fragments.map((f) => f.id)).not.toContain('syn-frag-a5')
      semAlice(JSON.stringify(doBob))
      const daAlice = await readKnowledge(A, modelo)
      expect(daAlice.fragments.find((f) => f.id === 'syn-frag-a5')?.embedding).toEqual([1, 0, 0])
    } finally {
      await db().execute("DELETE FROM sb_fragment_embeddings WHERE fragment_id = 'syn-frag-a5' AND model = ?", [modelo])
    }
  })
})

describe('histórico', () => {
  it('Bob vê só as próprias conversas', async () => {
    const b = await (await historyGet(req('/api/history', { userId: B }))).json()
    expect(b.conversations.map((c: { id: string }) => c.id)).toContain('syn-conv-b1')
    expect(b.conversations.some((c: { id: string }) => c.id.startsWith('syn-conv-a'))).toBe(false)
    semAlice(JSON.stringify(b))
  })
})

describe('grafo', () => {
  it('filtro de período: conta só o guardado no período e recusa valor inválido', async () => {
    await db().execute("INSERT INTO sb_fragments (id, text, source, source_type, embedding, created_at, topics, user_id) VALUES ('syn-graph-velho', 't', 's', 'text', '[]', NOW() - INTERVAL 60 DAY, ?, ?)", [JSON.stringify(['tema-antigo-grafo']), B])
    try {
      const ids = async (q: string) => ((await (await graphGet(req(`/api/vault/graph${q}`, { userId: B }))).json()).nodes as { id: string }[]).map((n) => n.id)
      expect(await ids('')).toContain('tema-antigo-grafo')
      expect(await ids('?period=month')).not.toContain('tema-antigo-grafo')
      expect(await ids('?period=week')).not.toContain('tema-antigo-grafo')
      expect((await graphGet(req('/api/vault/graph?period=toString', { userId: B }))).status).toBe(400)
    } finally { await db().execute("DELETE FROM sb_fragments WHERE id = 'syn-graph-velho'") }
  })

  it('Bob vê só os tópicos dos próprios fragmentos', async () => {
    const res = await graphGet(req('/api/vault/graph', { userId: B }))
    expect(res.status).toBe(200)
    const { nodes, links } = await res.json()
    const ids = nodes.map((n: { id: string }) => n.id)
    expect(ids).toEqual(expect.arrayContaining(['typescript', 'whisper', 'café']))
    for (const deOutro of ['jardinagem', 'investimentos', 'produtividade', 'legado']) expect(ids).not.toContain(deOutro)
    // "culinária" é de ambos: conta só a ocorrência do Bob.
    expect(nodes.find((n: { id: string }) => n.id === 'culinária')?.count).toBe(1)
    for (const l of links) expect(ids).toEqual(expect.arrayContaining([l.source, l.target]))
  })
})

describe('sem identidade (rota chamada sem passar pelo proxy) → 401, nada lido nem gravado', () => {
  const casos: [string, () => Promise<Response>][] = [
    ['GET /api/fragments', () => fragmentsGet(req('/api/fragments'))],
    ['DELETE /api/fragments', () => fragmentsClear(req('/api/fragments', { method: 'DELETE' }))],
    ['DELETE /api/fragments/[id]', () => fragmentDelete(req('/api/fragments/syn-frag-a1', { method: 'DELETE' }), routeCtx('syn-frag-a1'))],
    ['GET /api/history', () => historyGet(req('/api/history'))],
    ['DELETE /api/history', () => historyClear(req('/api/history', { method: 'DELETE' }))],
    ['DELETE /api/history/[id]', () => historyDelete(req('/api/history/syn-conv-a1', { method: 'DELETE' }), routeCtx('syn-conv-a1'))],
    ['GET /api/vault/export', () => exportGet(req('/api/vault/export'))],
    ['GET /api/vault/graph', () => graphGet(req('/api/vault/graph'))],
    ['POST /api/ingest', () => ingest(req('/api/ingest', { method: 'POST', body: { text: 'texto suficiente para virar fragmento sem dono nenhum aqui.' } }))],
    ['POST /api/ingest/url', () => ingestUrl(req('/api/ingest/url', { method: 'POST', body: { url: 'https://example.com/' } }))],
    ['DELETE /api/auth/sessions/[id]', () => sessionDelete(req('/api/auth/sessions/x', { method: 'DELETE' }), routeCtx('x'))],
  ]
  it.each(casos)('%s', async (_, chamar) => {
    const res = await chamar()
    expect(res.status).toBe(401)
    expect(JSON.stringify(await res.json())).not.toMatch(/syn-frag|syn-conv/)
    const [vazios] = await db().query<import('mysql2').RowDataPacket[]>(
      "SELECT COUNT(*) c FROM sb_fragments WHERE user_id = '' UNION ALL SELECT COUNT(*) FROM sb_conversations WHERE user_id = ''",
    )
    expect(vazios.map((r) => Number(r.c))).toEqual([0, 0])
    expect(await contagens()).toEqual(antes)
  })
})
