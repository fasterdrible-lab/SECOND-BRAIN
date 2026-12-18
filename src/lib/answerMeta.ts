// Fontes e avaliação de cada resposta do SB (mockup mobile_06: "Ver fontes", 👍 / 👎).
// Tabela à parte: sb_conversations não muda. Sem linha = resposta antiga, sem fontes guardadas e sem avaliação.
import type mysql from 'mysql2/promise'
import { db } from './db'

/** Trecho da memória usado na resposta, como a pessoa vê em "Ver fontes". */
export type AnswerSource = { id: string; source: string; sourceType: string; createdAt: string; excerpt: string }
export type Rating = 1 | -1

const EXCERPT = 280
export const toSource = (f: { id: string; source: string; sourceType?: string | null; createdAt: string; text: string }): AnswerSource => {
  const t = f.text.replace(/\s+/g, ' ').trim()
  return { id: f.id, source: f.source || 'Sem fonte', sourceType: f.sourceType || 'text', createdAt: f.createdAt, excerpt: t.length > EXCERPT ? `${t.slice(0, EXCERPT - 1).trimEnd()}…` : t }
}

let ready = false
async function ensureTable() {
  if (ready) return
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_answer_meta (
      conversation_id VARCHAR(36) NOT NULL PRIMARY KEY,
      user_id         VARCHAR(36) NOT NULL,
      sources         LONGTEXT    NULL,
      rating          TINYINT     NULL,
      updated_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY user_id (user_id)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
  ready = true
}

export async function saveAnswerSources(conversationId: string, userId: string, sources: AnswerSource[]): Promise<void> {
  await ensureTable()
  await db().execute(
    'INSERT INTO sb_answer_meta (conversation_id, user_id, sources) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE sources = VALUES(sources)',
    [conversationId, userId, JSON.stringify(sources)],
  )
}

/**
 * Avalia (1 = útil, -1 = não ajudou, null = tirar). Só grava se a conversa for da pessoa.
 * Devolve a avaliação gravada, ou undefined se a conversa não existe ou é de outra pessoa.
 */
export async function rateAnswer(conversationId: string, userId: string, rating: Rating | null): Promise<Rating | null | undefined> {
  await ensureTable()
  const [own] = await db().query<mysql.RowDataPacket[]>('SELECT 1 FROM sb_conversations WHERE id = ? AND user_id = ?', [conversationId, userId])
  if (!own.length) return undefined
  await db().execute(
    'INSERT INTO sb_answer_meta (conversation_id, user_id, rating) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE rating = VALUES(rating)',
    [conversationId, userId, rating],
  )
  return rating
}

export async function readAnswerMeta(userId: string): Promise<Map<string, { sources: AnswerSource[] | null; rating: Rating | null }>> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT conversation_id, sources, rating FROM sb_answer_meta WHERE user_id = ?', [userId])
  return new Map(rows.map((r) => {
    let sources: AnswerSource[] | null = null
    try { sources = r.sources ? JSON.parse(String(r.sources)) as AnswerSource[] : null } catch { sources = null }
    return [String(r.conversation_id), { sources, rating: r.rating == null ? null : (Number(r.rating) as Rating) }]
  }))
}

/** Para quem apaga conversas: tira fontes e avaliação junto. */
export async function deleteAnswerMeta(userId: string, conversationId?: string): Promise<void> {
  await ensureTable()
  if (conversationId) await db().execute('DELETE FROM sb_answer_meta WHERE conversation_id = ? AND user_id = ?', [conversationId, userId])
  else await db().execute('DELETE FROM sb_answer_meta WHERE user_id = ?', [userId])
}
