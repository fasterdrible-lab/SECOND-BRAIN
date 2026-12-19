// Fontes e avaliação de cada resposta do SB (mockup mobile_06: "Ver fontes", 👍 / 👎) e conversa favorita (mockup 08/12).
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
      favorite        TINYINT(1)  NOT NULL DEFAULT 0,
      updated_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY user_id (user_id)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
  // Tabela criada antes das favoritas: acrescenta a coluna (só adiciona; nada é apagado).
  try { await db().execute('ALTER TABLE sb_answer_meta ADD COLUMN favorite TINYINT(1) NOT NULL DEFAULT 0 AFTER rating') }
  catch (e) { if ((e as { code?: string }).code !== 'ER_DUP_FIELDNAME') throw e }
  ready = true
}

export async function saveAnswerSources(conversationId: string, userId: string, sources: AnswerSource[]): Promise<void> {
  await ensureTable()
  await db().execute(
    'INSERT INTO sb_answer_meta (conversation_id, user_id, sources) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE sources = VALUES(sources)',
    [conversationId, userId, JSON.stringify(sources)],
  )
}

export type AnswerMeta = { sources: AnswerSource[] | null; rating: Rating | null; favorite: boolean }

/**
 * Avalia (1 = útil, -1 = não ajudou, null = tirar) e/ou marca como favorita; um campo não apaga o outro.
 * Só grava se a conversa for da pessoa. Devolve o resultado, ou undefined se a conversa não existe ou é de outra.
 */
export async function setAnswerMeta(
  conversationId: string, userId: string, change: { rating?: Rating | null; favorite?: boolean },
): Promise<{ rating: Rating | null; favorite: boolean } | undefined> {
  await ensureTable()
  const [own] = await db().query<mysql.RowDataPacket[]>('SELECT 1 FROM sb_conversations WHERE id = ? AND user_id = ?', [conversationId, userId])
  if (!own.length) return undefined
  await db().execute(
    `INSERT INTO sb_answer_meta (conversation_id, user_id, rating, favorite) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       rating   = ${change.rating === undefined ? 'rating' : 'VALUES(rating)'},
       favorite = ${change.favorite === undefined ? 'favorite' : 'VALUES(favorite)'}`,
    [conversationId, userId, change.rating ?? null, change.favorite ? 1 : 0],
  )
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT rating, favorite FROM sb_answer_meta WHERE conversation_id = ? AND user_id = ?', [conversationId, userId])
  return { rating: rows[0]?.rating == null ? null : (Number(rows[0].rating) as Rating), favorite: !!Number(rows[0]?.favorite) }
}

export async function readAnswerMeta(userId: string): Promise<Map<string, AnswerMeta>> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT conversation_id, sources, rating, favorite FROM sb_answer_meta WHERE user_id = ?', [userId])
  return new Map(rows.map((r) => {
    let sources: AnswerSource[] | null = null
    try { sources = r.sources ? JSON.parse(String(r.sources)) as AnswerSource[] : null } catch { sources = null }
    return [String(r.conversation_id), { sources, rating: r.rating == null ? null : (Number(r.rating) as Rating), favorite: !!Number(r.favorite) }]
  }))
}

/** Para quem apaga conversas: tira fontes e avaliação junto. */
export async function deleteAnswerMeta(userId: string, conversationId?: string): Promise<void> {
  await ensureTable()
  if (conversationId) await db().execute('DELETE FROM sb_answer_meta WHERE conversation_id = ? AND user_id = ?', [conversationId, userId])
  else await db().execute('DELETE FROM sb_answer_meta WHERE user_id = ?', [userId])
}
