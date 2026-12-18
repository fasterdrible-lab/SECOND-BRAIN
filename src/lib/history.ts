import mysql from 'mysql2/promise'
import { db } from './db'
import { deleteAnswerMeta } from './answerMeta'

async function ensureTable(): Promise<void> {
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_conversations (
      id         VARCHAR(36)  PRIMARY KEY,
      question   LONGTEXT     NOT NULL,
      answer     LONGTEXT     NOT NULL,
      created_at DATETIME     DEFAULT NOW()
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
  // Idempotent migration: add user_id if missing
  try {
    await db().execute('ALTER TABLE sb_conversations ADD COLUMN user_id VARCHAR(36) NULL')
  } catch { /* already exists */ }
}

let tableReady = false
async function withTable(): Promise<void> {
  if (tableReady) return
  await ensureTable()
  tableReady = true
}

export interface Conversation {
  id: string
  question: string
  answer: string
  createdAt: string
}

/** Grava a conversa. `id` vem da rota quando o navegador já recebeu o número (para avaliar a resposta). */
export async function saveConversation(question: string, answer: string, userId: string, id: string = crypto.randomUUID()): Promise<string> {
  await withTable()
  await db().execute(
    'INSERT INTO sb_conversations (id, question, answer, created_at, user_id) VALUES (?, ?, ?, NOW(), ?)',
    [id, question, answer, userId]
  )
  return id
}

export async function readHistory(userId: string, limit = 100): Promise<Conversation[]> {
  await withTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT id, question, answer, created_at FROM sb_conversations WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
    [userId, limit]
  )
  return rows.map((r) => ({
    id:        r.id as string,
    question:  r.question as string,
    answer:    r.answer as string,
    createdAt: (r.created_at as Date).toISOString(),
  }))
}

/** Apaga só se a conversa for do usuário. Devolve false se não existe ou é de outro. */
export async function deleteConversation(id: string, userId: string): Promise<boolean> {
  await withTable()
  const [res] = await db().execute<mysql.ResultSetHeader>('DELETE FROM sb_conversations WHERE id = ? AND user_id = ?', [id, userId])
  if (res.affectedRows > 0) await deleteAnswerMeta(userId, id)
  return res.affectedRows > 0
}

export async function clearHistory(userId: string): Promise<void> {
  await withTable()
  await db().execute('DELETE FROM sb_conversations WHERE user_id = ?', [userId])
  await deleteAnswerMeta(userId)
}
