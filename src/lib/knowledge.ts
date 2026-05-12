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

// Pool singleton para reutilizar conexões
let pool: mysql.Pool | null = null
function db(): mysql.Pool {
  if (!pool) pool = getPool()
  return pool
}

export async function readKnowledge(): Promise<KnowledgeBase> {
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT id, text, source, source_type, embedding, created_at, topics FROM sb_fragments ORDER BY created_at ASC'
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

export async function saveFragments(fragments: Fragment[]): Promise<void> {
  if (fragments.length === 0) return
  const conn = await db().getConnection()
  try {
    await conn.beginTransaction()
    for (const f of fragments) {
      await conn.execute(
        `INSERT INTO sb_fragments (id, text, source, source_type, embedding, created_at, topics)
         VALUES (?, ?, ?, ?, ?, NOW(), ?)
         ON DUPLICATE KEY UPDATE text=VALUES(text)`,
        [
          f.id,
          f.text,
          f.source ?? null,
          f.sourceType ?? null,
          JSON.stringify(f.embedding),
          f.topics ? JSON.stringify(f.topics) : null,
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

export async function clearKnowledge(): Promise<void> {
  await db().execute('DELETE FROM sb_fragments')
}

export async function deleteFragment(id: string): Promise<void> {
  await db().execute('DELETE FROM sb_fragments WHERE id = ?', [id])
}

// Compatibilidade: retorna fragmentos sem embedding para a UI
export async function readKnowledgeLight(): Promise<KnowledgeBase> {
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT id, text, source, source_type, created_at, topics FROM sb_fragments ORDER BY created_at DESC'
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
