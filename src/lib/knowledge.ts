import mysql from 'mysql2/promise'
import type { Fragment, KnowledgeBase } from '@/types/knowledge'

function getPool() {
  return mysql.createPool({
    host:     process.env.MYSQL_HOST     || '177.104.186.227',
    port:     Number(process.env.MYSQL_PORT || 3306),
    user:     process.env.MYSQL_USER     || 'fast5342_AV3D',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'fast5342_AV3D',
    waitForConnections: true,
    connectionLimit: 5,
    charset: 'utf8mb4',
  })
}

let pool: mysql.Pool | null = null
function db(): mysql.Pool {
  if (!pool) pool = getPool()
  return pool
}

// Adds user_id column if it doesn't exist yet (idempotent migration)
async function ensureUserIdColumn(): Promise<void> {
  try {
    await db().execute('ALTER TABLE sb_fragments ADD COLUMN user_id VARCHAR(36) NULL')
  } catch { /* column already exists */ }
}

let migrated = false
async function withMigration(): Promise<void> {
  if (migrated) return
  await ensureUserIdColumn()
  migrated = true
}

export async function readKnowledge(userId: string): Promise<KnowledgeBase> {
  await withMigration()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT id, text, source, source_type, embedding, created_at, topics FROM sb_fragments WHERE user_id = ? ORDER BY created_at ASC',
    [userId]
  )
  const fragments: Fragment[] = rows.map((r) => ({
    id:         r.id as string,
    text:       r.text as string,
    source:     (r.source as string | null) ?? '',
    sourceType: r.source_type as Fragment['sourceType'],
    embedding:  JSON.parse(r.embedding as string) as number[],
    createdAt:  (r.created_at as Date).toISOString(),
    topics:     r.topics ? JSON.parse(r.topics as string) as string[] : [],
  }))
  return { fragments, lastUpdated: new Date().toISOString() }
}

export async function saveFragments(fragments: Fragment[], userId: string): Promise<void> {
  if (fragments.length === 0) return
  await withMigration()
  const conn = await db().getConnection()
  try {
    await conn.beginTransaction()
    for (const f of fragments) {
      await conn.execute(
        `INSERT INTO sb_fragments (id, text, source, source_type, embedding, created_at, topics, user_id)
         VALUES (?, ?, ?, ?, ?, NOW(), ?, ?)
         ON DUPLICATE KEY UPDATE text=VALUES(text)`,
        [
          f.id,
          f.text,
          f.source ?? null,
          f.sourceType ?? null,
          JSON.stringify(f.embedding),
          f.topics ? JSON.stringify(f.topics) : null,
          userId,
        ]
      )
    }
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

export async function clearKnowledge(userId: string): Promise<void> {
  await withMigration()
  await db().execute('DELETE FROM sb_fragments WHERE user_id = ?', [userId])
}

export async function deleteFragment(id: string, userId: string): Promise<void> {
  await withMigration()
  await db().execute('DELETE FROM sb_fragments WHERE id = ? AND user_id = ?', [id, userId])
}

export async function countFragments(userId: string): Promise<number> {
  await withMigration()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT COUNT(*) as c FROM sb_fragments WHERE user_id = ?', [userId]
  )
  return Number((rows[0] as { c: number }).c)
}

export async function readKnowledgeLight(userId: string): Promise<KnowledgeBase> {
  await withMigration()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT id, text, source, source_type, created_at, topics FROM sb_fragments WHERE user_id = ? ORDER BY created_at DESC',
    [userId]
  )
  const fragments = rows.map((r) => ({
    id:         r.id as string,
    text:       r.text as string,
    source:     (r.source as string | null) ?? '',
    sourceType: r.source_type as Fragment['sourceType'],
    embedding:  [] as number[],
    createdAt:  (r.created_at as Date).toISOString(),
    topics:     r.topics ? JSON.parse(r.topics as string) as string[] : [],
  }))
  return { fragments, lastUpdated: new Date().toISOString() }
}
