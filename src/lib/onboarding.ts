// Primeiro acesso: aparece uma vez por conta, só para quem ainda não guardou nada.
// Concluir ou pular grava a conta em sb_onboarding e a tela não volta mais.
import type mysql from 'mysql2/promise'
import { db } from './db'

let ready = false
async function ensureTable() {
  if (ready) return
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_onboarding (
      user_id  VARCHAR(36) NOT NULL PRIMARY KEY,
      done_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
      skipped  TINYINT(1)  NOT NULL DEFAULT 0
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
  ready = true
}

/** true = mostrar o primeiro acesso: a conta nunca concluiu nem pulou, e a memória está vazia. */
export async function needsOnboarding(userId: string): Promise<boolean> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    `SELECT EXISTS(SELECT 1 FROM sb_onboarding WHERE user_id = ?) AS done,
            EXISTS(SELECT 1 FROM sb_fragments WHERE user_id = ?) AS has_memory`,
    [userId, userId],
  )
  return !Number(rows[0].done) && !Number(rows[0].has_memory)
}

export async function finishOnboarding(userId: string, skipped: boolean): Promise<void> {
  await ensureTable()
  await db().execute('INSERT IGNORE INTO sb_onboarding (user_id, skipped) VALUES (?, ?)', [userId, skipped ? 1 : 0])
}
