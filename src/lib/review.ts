// Revisão de conhecimentos: cada tema da memória é um assunto. Depois de revisar, a pessoa diz se lembrou;
// "lembrei" espaça a próxima revisão (1, 3, 7, 14, 30 dias), "não lembrei" volta para 1 dia.
import type mysql from 'mysql2/promise'
import { db } from './db'

export const INTERVAL_DAYS = [1, 3, 7, 14, 30] as const
/** A partir deste passo o tema conta como "revisado": lembrou duas vezes seguidas (passos 0 e 1). */
export const LEARNED_STEP = 1
const DAY = 86_400_000

export type ReviewState = 'due' | 'studying' | 'learned'
export type ReviewRow = { topic: string; step: number; dueAt: Date; lastReviewedAt: Date; reviews: number; lapses: number }
export type ReviewTopic = { name: string; fragments: number; state: ReviewState; step: number; lastReviewedAt: string | null; dueAt: string | null }

export const topicKey = (s: string) => s.trim().toLocaleLowerCase('pt-BR').slice(0, 191)

/** Próximo agendamento (puro, testável). */
export function schedule(prev: { step: number } | null, remembered: boolean, now = new Date()): { step: number; dueAt: Date } {
  const step = remembered ? Math.min((prev?.step ?? -1) + 1, INTERVAL_DAYS.length - 1) : 0
  return { step, dueAt: new Date(now.getTime() + INTERVAL_DAYS[step] * DAY) }
}

/** Estado de cada tema (puro, testável). Temas nunca revisados entram em "para revisar". */
export function classify(topicCounts: Map<string, number>, rows: ReviewRow[], now = new Date()): ReviewTopic[] {
  const byTopic = new Map(rows.map((r) => [r.topic, r]))
  const list: ReviewTopic[] = [...topicCounts].map(([name, fragments]) => {
    const r = byTopic.get(name)
    if (!r) return { name, fragments, state: 'due', step: -1, lastReviewedAt: null, dueAt: null }
    const state: ReviewState = r.dueAt.getTime() <= now.getTime() ? 'due' : r.step >= LEARNED_STEP ? 'learned' : 'studying'
    return { name, fragments, state, step: r.step, lastReviewedAt: r.lastReviewedAt.toISOString(), dueAt: r.dueAt.toISOString() }
  })
  // Vencidos há mais tempo primeiro; depois os nunca revisados, dos temas com mais conteúdo.
  const rank = (t: ReviewTopic) => (t.dueAt ? Date.parse(t.dueAt) : Number.MAX_SAFE_INTEGER)
  return list.sort((a, b) => rank(a) - rank(b) || b.fragments - a.fragments || a.name.localeCompare(b.name, 'pt-BR'))
}

// ─── Perguntas da IA ───

export type ReviewQuestion = { question: string; answer: string }

/** Extrai a lista JSON da resposta da IA; descarta itens incompletos. */
export function parseQuestions(raw: string): ReviewQuestion[] {
  const match = raw.match(/\[[\s\S]*\]/)
  if (!match) return []
  try {
    const list = JSON.parse(match[0]) as unknown
    if (!Array.isArray(list)) return []
    return list
      .map((q) => q as { pergunta?: unknown; resposta?: unknown })
      .filter((q) => typeof q.pergunta === 'string' && q.pergunta.trim() && typeof q.resposta === 'string' && q.resposta.trim())
      .map((q) => ({ question: String(q.pergunta).trim().slice(0, 400), answer: String(q.resposta).trim().slice(0, 1200) }))
      .slice(0, 3)
  } catch { return [] }
}

// ─── Banco ─────────────────────────────────────────────────────────────────

let ready = false
async function ensureTable() {
  if (ready) return
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_reviews (
      user_id          VARCHAR(36)  NOT NULL,
      topic            VARCHAR(191) NOT NULL,
      step             TINYINT      NOT NULL DEFAULT 0,
      due_at           DATETIME     NOT NULL,
      last_reviewed_at DATETIME     NOT NULL,
      reviews          INT          NOT NULL DEFAULT 0,
      lapses           INT          NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, topic),
      KEY idx_due (user_id, due_at)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
  ready = true
}

/** Quantos fragmentos da pessoa têm cada tema (normalizado). */
export async function topicCounts(userId: string): Promise<Map<string, number>> {
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT topics FROM sb_fragments WHERE user_id = ? AND topics IS NOT NULL', [userId])
  const counts = new Map<string, number>()
  for (const r of rows) {
    let ts: unknown
    try { ts = JSON.parse(String(r.topics)) } catch { continue }
    if (!Array.isArray(ts)) continue
    for (const t of new Set(ts.filter((x): x is string => typeof x === 'string').map(topicKey).filter(Boolean))) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  return counts
}

export async function readReviews(userId: string): Promise<ReviewRow[]> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT topic, step, due_at, last_reviewed_at, reviews, lapses FROM sb_reviews WHERE user_id = ?', [userId])
  return rows.map((r) => ({ topic: String(r.topic), step: Number(r.step), dueAt: r.due_at as Date, lastReviewedAt: r.last_reviewed_at as Date, reviews: Number(r.reviews), lapses: Number(r.lapses) }))
}

export async function listReviewTopics(userId: string, now = new Date()): Promise<ReviewTopic[]> {
  const [counts, rows] = await Promise.all([topicCounts(userId), readReviews(userId)])
  return classify(counts, rows, now)
}

/** Trechos da pessoa sobre o tema, mais recentes primeiro, até `maxChars`. */
export async function fragmentsForTopic(userId: string, topic: string, maxChars = 6000): Promise<{ text: string; source: string }[]> {
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT text, source, topics FROM sb_fragments WHERE user_id = ? AND topics IS NOT NULL ORDER BY created_at DESC', [userId])
  const out: { text: string; source: string }[] = []
  let used = 0
  for (const r of rows) {
    let ts: unknown
    try { ts = JSON.parse(String(r.topics)) } catch { continue }
    if (!Array.isArray(ts) || !ts.some((t) => typeof t === 'string' && topicKey(t) === topic)) continue
    const text = String(r.text).replace(/\s+/g, ' ').trim().slice(0, 1500)
    out.push({ text, source: String(r.source ?? 'sem fonte') })
    used += text.length
    if (used >= maxChars) break
  }
  return out
}

export async function recordReview(userId: string, topic: string, remembered: boolean, now = new Date()): Promise<ReviewRow> {
  await ensureTable()
  const prev = (await readReviews(userId)).find((r) => r.topic === topic) ?? null
  const next = schedule(prev, remembered, now)
  await db().execute(
    `INSERT INTO sb_reviews (user_id, topic, step, due_at, last_reviewed_at, reviews, lapses) VALUES (?, ?, ?, ?, ?, 1, ?)
     ON DUPLICATE KEY UPDATE step = VALUES(step), due_at = VALUES(due_at), last_reviewed_at = VALUES(last_reviewed_at),
       reviews = reviews + 1, lapses = lapses + VALUES(lapses)`,
    [userId, topic, next.step, next.dueAt, now, remembered ? 0 : 1],
  )
  return { topic, step: next.step, dueAt: next.dueAt, lastReviewedAt: now, reviews: (prev?.reviews ?? 0) + 1, lapses: (prev?.lapses ?? 0) + (remembered ? 0 : 1) }
}
