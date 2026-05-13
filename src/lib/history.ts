import mysql from 'mysql2/promise'

function getPool() {
  return mysql.createPool({
    host:     process.env.MYSQL_HOST     || '177.104.186.227',
    port:     Number(process.env.MYSQL_PORT || 3306),
    user:     process.env.MYSQL_USER     || 'fast5342_AV3D',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'fast5342_AV3D',
    waitForConnections: true,
    connectionLimit: 3,
    charset: 'utf8mb4',
  })
}

let pool: mysql.Pool | null = null
function db(): mysql.Pool {
  if (!pool) pool = getPool()
  return pool
}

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

export async function saveConversation(question: string, answer: string, userId: string): Promise<void> {
  await withTable()
  await db().execute(
    'INSERT INTO sb_conversations (id, question, answer, created_at, user_id) VALUES (?, ?, ?, NOW(), ?)',
    [crypto.randomUUID(), question, answer, userId]
  )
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

export async function deleteConversation(id: string, userId: string): Promise<void> {
  await withTable()
  await db().execute('DELETE FROM sb_conversations WHERE id = ? AND user_id = ?', [id, userId])
}

export async function clearHistory(userId: string): Promise<void> {
  await withTable()
  await db().execute('DELETE FROM sb_conversations WHERE user_id = ?', [userId])
}
