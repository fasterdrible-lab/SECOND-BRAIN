// Carrega dados SINTÉTICOS no banco LOCAL (nunca dados pessoais reais).
//   npm run db:seed
// Idempotente: apaga e recria só os registros sintéticos (ids com prefixo "syn-").
//
// Embeddings sintéticos: vetores determinísticos de 1536 dimensões em que fragmentos
// com tópicos em comum ficam próximos (soma normalizada de um vetor-base por tópico).
// Servem para exercitar o caminho de busca semântica, NÃO representam significado real.
import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { loadEnv, dbConfig, assertIsolated, connect } from './db-lib.mjs'

loadEnv()
const cfg = dbConfig()
assertIsolated(cfg)

export const SEED_PASSWORD = 'Senha-Teste-123'
const DIM = 1536

// Mesmo formato de src/lib/auth.ts: saltHex:hashHex, PBKDF2-SHA256, 100k iterações, 32 bytes.
function hashPassword(pw) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${pbkdf2Sync(pw, salt, 100_000, 32, 'sha256').toString('hex')}`
}

function prng(seedText) {
  let h = 2166136261
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5
    return ((h >>> 0) / 4294967296) * 2 - 1
  }
}
const topicVector = (t) => { const r = prng(`topic:${t}`); return Array.from({ length: DIM }, r) }
function syntheticEmbedding(id, topics) {
  const noise = prng(`noise:${id}`)
  const v = Array.from({ length: DIM }, () => noise() * 0.15)
  for (const t of topics) topicVector(t).forEach((x, i) => { v[i] += x })
  const norm = Math.hypot(...v)
  return v.map((x) => Number((x / norm).toFixed(6)))
}

const users = [
  { id: 'syn-user-admin', name: 'Admin Sintético', email: 'admin.sintetico@example.test', role: 'admin', status: 'active', plan: 'pro' },
  { id: 'syn-user-alice', name: 'Alice Sintética', email: 'alice.sintetica@example.test', role: 'user', status: 'active', plan: 'free' },
  { id: 'syn-user-bob', name: 'Bob Sintético', email: 'bob.sintetico@example.test', role: 'user', status: 'active', plan: 'free' },
  { id: 'syn-user-pend', name: 'Pendente Sintético', email: 'pendente.sintetico@example.test', role: 'user', status: 'pending', plan: 'free' },
  { id: 'syn-user-desat', name: 'Desativado Sintético', email: 'desativado.sintetico@example.test', role: 'user', status: 'disabled', plan: 'free' },
]

// [id, dono, origem, tipo, tópicos, texto]
const F = (id, owner, source, type, topics, text, opts = {}) => ({ id, owner, source, type, topics, text, ...opts })
const fragments = [
  F('syn-frag-a1', 'syn-user-alice', 'Artigo sintético: reconhecimento de voz', 'url', ['reconhecimento de voz', 'whisper'],
    'O Whisper é um modelo de reconhecimento de voz que transcreve áudio em vários idiomas, incluindo português brasileiro. Funciona melhor com áudio limpo e sem ruído de fundo.'),
  F('syn-frag-a2', 'syn-user-alice', 'Anotação sintética', 'text', ['reconhecimento de voz', 'vosk'],
    'Testei o Vosk em 10/11 como alternativa offline ao Whisper. Ele roda sem internet, mas a precisão em português foi menor nos meus testes com áudios do celular.'),
  F('syn-frag-a3', 'syn-user-alice', 'Livro sintético: Hábitos', 'file', ['produtividade', 'hábitos'],
    'Pequenas melhorias diárias se acumulam ao longo do tempo. A ideia central é focar em sistemas em vez de metas, ajustando o ambiente para facilitar o comportamento desejado.'),
  F('syn-frag-a4', 'syn-user-alice', 'Reunião sintética de planejamento', 'text', ['planejamento', 'decisão'],
    'Decisão registrada: o projeto pessoal de jardinagem vai usar sensores de umidade baratos e um registro semanal manual antes de qualquer automação.'),
  F('syn-frag-a5', 'syn-user-alice', 'Anotação sintética', 'text', ['culinária'],
    'Receita sintética de pão de fermentação natural: 500 g de farinha, 350 ml de água, 100 g de levain e 10 g de sal. Fermentar por 12 horas na geladeira.'),
  F('syn-frag-a6', 'syn-user-alice', 'Vídeo sintético sobre investimentos', 'url', ['investimentos', 'renda fixa'],
    'Títulos de renda fixa pós-fixados acompanham a taxa básica de juros. A liquidez diária é útil para reserva de emergência, enquanto prazos maiores costumam pagar mais.'),
  F('syn-frag-a7', 'syn-user-alice', 'Anotação sintética sem embedding', 'text', ['jardinagem'],
    'Regar as suculentas apenas quando o substrato estiver completamente seco. Excesso de água é a principal causa de apodrecimento das raízes.', { noEmbedding: true }),
  F('syn-frag-a8', 'syn-user-alice', 'Anotação sintética sem tópicos', 'text', null,
    'Lembrete sintético: a revisão anual do carro inclui troca de óleo, filtro de ar e verificação dos freios. Guardar a nota fiscal na pasta de documentos.'),
  F('syn-frag-b1', 'syn-user-bob', 'Curso sintético de TypeScript', 'file', ['typescript', 'programação'],
    'Em TypeScript, tipos discriminados permitem modelar estados mutuamente exclusivos. O compilador estreita o tipo após checar o campo discriminante em um switch.'),
  F('syn-frag-b2', 'syn-user-bob', 'Anotação sintética do Bob', 'text', ['reconhecimento de voz', 'whisper'],
    'Conteúdo PRIVADO do Bob: usei o Whisper para transcrever entrevistas do meu podcast fictício. Este texto nunca deve aparecer para a Alice.'),
  F('syn-frag-b3', 'syn-user-bob', 'Artigo sintético: café', 'url', ['café', 'culinária'],
    'O método de extração V60 usa proporção aproximada de 1 grama de café para 15 ml de água, com água entre 90 e 96 graus e moagem média-fina.'),
  F('syn-frag-orfao', null, 'Fragmento sintético sem dono', 'text', ['legado'],
    'Fragmento sintético anterior ao multiusuário, sem user_id. Reproduz os 35 fragmentos órfãos da produção para testes de migração.'),
]

const conversations = [
  { id: 'syn-conv-a1', owner: 'syn-user-alice', q: 'O que eu aprendi sobre reconhecimento de voz?', a: 'Resposta sintética: você registrou o Whisper e testou o Vosk [fonte: Anotação sintética].' },
  { id: 'syn-conv-a2', owner: 'syn-user-alice', q: 'Qual delas eu já testei?', a: 'Resposta sintética: o Vosk, em 10/11.' },
  { id: 'syn-conv-b1', owner: 'syn-user-bob', q: 'Como faço café no V60?', a: 'Resposta sintética: proporção 1:15.' },
]

const conn = await connect(cfg)
try {
  await conn.beginTransaction()
  await conn.query("DELETE FROM sb_conversations WHERE id LIKE 'syn-%'")
  await conn.query("DELETE FROM sb_fragments WHERE id LIKE 'syn-%'")
  await conn.query("DELETE FROM sb_users WHERE id LIKE 'syn-%'")
  await conn.query("DELETE FROM sb_onboarding WHERE user_id LIKE 'syn-%'")

  for (const u of users) {
    await conn.execute(
      'INSERT INTO sb_users (id, name, email, password_hash, plan, role, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [u.id, u.name, u.email, hashPassword(SEED_PASSWORD), u.plan, u.role, u.status],
    )
  }
  for (const f of fragments) {
    const embedding = f.noEmbedding ? [] : syntheticEmbedding(f.id, f.topics ?? [])
    await conn.execute(
      'INSERT INTO sb_fragments (id, text, source, source_type, embedding, topics, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [f.id, f.text, f.source, f.type, JSON.stringify(embedding), f.topics ? JSON.stringify(f.topics) : null, f.owner],
    )
  }
  for (const c of conversations) {
    await conn.execute(
      'INSERT INTO sb_conversations (id, question, answer, user_id) VALUES (?, ?, ?, ?)',
      [c.id, c.q, c.a, c.owner],
    )
  }
  // Os usuários sintéticos já passaram pelo primeiro acesso; o teste dele usa uma conta nova.
  for (const u of users) await conn.execute('INSERT INTO sb_onboarding (user_id) VALUES (?)', [u.id])
  await conn.commit()
  console.log(`OK: ${users.length} usuários, ${fragments.length} fragmentos, ${conversations.length} conversas sintéticos em ${cfg.database}`)
  console.log(`Senha de todos os usuários sintéticos: ${SEED_PASSWORD}`)
} catch (err) {
  await conn.rollback()
  throw err
} finally {
  await conn.end()
}
