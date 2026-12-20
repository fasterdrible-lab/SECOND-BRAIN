import mysql from 'mysql2/promise'
import type { Fragment, KnowledgeBase } from '@/types/knowledge'
import { db } from './db'
import { LEGACY_EMBEDDING_MODEL } from './embeddings'
import { deleteFragmentMeta } from './fragmentMeta'
import { enforceFragmentLimit } from './planLimits'

// Adds user_id column if it doesn't exist yet (idempotent migration)
async function ensureUserIdColumn(): Promise<void> {
  try {
    await db().execute('ALTER TABLE sb_fragments ADD COLUMN user_id VARCHAR(36) NULL')
  } catch { /* column already exists */ }
}

// Vetores por modelo (aditivo: os vetores legados da OpenAI continuam em sb_fragments.embedding).
async function ensureEmbeddingsTable(): Promise<void> {
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_fragment_embeddings (
      fragment_id VARCHAR(36)  NOT NULL,
      model       VARCHAR(100) NOT NULL,
      dim         SMALLINT UNSIGNED NOT NULL,
      \`vector\`    MEDIUMTEXT   NOT NULL,
      created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (fragment_id, model),
      KEY idx_model (model)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
}

let migrated = false
async function withMigration(): Promise<void> {
  if (migrated) return
  await ensureUserIdColumn()
  await ensureEmbeddingsTable()
  migrated = true
}

function parseVector(raw: unknown): number[] {
  if (typeof raw !== 'string' || raw === '') return []
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? (v as number[]) : []
  } catch {
    return []
  }
}

function rowToFragment(r: mysql.RowDataPacket, embedding: number[], embeddingModel?: string): Fragment {
  return {
    id:         r.id as string,
    text:       r.text as string,
    source:     (r.source as string | null) ?? '',
    sourceType: r.source_type as Fragment['sourceType'],
    embedding,
    ...(embeddingModel ? { embeddingModel } : {}),
    createdAt:  (r.created_at as Date).toISOString(),
    topics:     r.topics ? JSON.parse(r.topics as string) as string[] : [],
  }
}

/**
 * Lê os fragmentos do usuário com os vetores do modelo pedido. Fragmentos sem vetor
 * desse modelo vêm com embedding [] (a busca os acha pela via lexical).
 */
export async function readKnowledge(userId: string, model: string = LEGACY_EMBEDDING_MODEL): Promise<KnowledgeBase> {
  await withMigration()
  if (model === LEGACY_EMBEDDING_MODEL) {
    const [rows] = await db().query<mysql.RowDataPacket[]>(
      'SELECT id, text, source, source_type, embedding, created_at, topics FROM sb_fragments WHERE user_id = ? ORDER BY created_at ASC',
      [userId]
    )
    const fragments = rows.map((r) => {
      const vec = parseVector(r.embedding)
      return rowToFragment(r, vec, vec.length ? LEGACY_EMBEDDING_MODEL : undefined)
    })
    return { fragments, lastUpdated: new Date().toISOString() }
  }
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    `SELECT f.id, f.text, f.source, f.source_type, f.created_at, f.topics, e.\`vector\`
       FROM sb_fragments f
       LEFT JOIN sb_fragment_embeddings e ON e.fragment_id = f.id AND e.model = ?
      WHERE f.user_id = ?
      ORDER BY f.created_at ASC`,
    [model, userId]
  )
  const fragments = rows.map((r) => {
    const vec = parseVector(r.vector)
    return rowToFragment(r, vec, vec.length ? model : undefined)
  })
  return { fragments, lastUpdated: new Date().toISOString() }
}

export async function saveFragments(fragments: Fragment[], userId: string): Promise<void> {
  if (fragments.length === 0) return
  await withMigration()
  const conn = await db().getConnection()
  try {
    await conn.beginTransaction()
    // Limite do plano (gratuito: 500). Trava o usuário: duas importações simultâneas não furam o teto.
    await enforceFragmentLimit(conn, userId, fragments.length)
    for (const f of fragments) {
      const model = f.embeddingModel ?? LEGACY_EMBEDDING_MODEL
      const legacy = model === LEGACY_EMBEDDING_MODEL
      await conn.execute(
        `INSERT INTO sb_fragments (id, text, source, source_type, embedding, created_at, topics, user_id)
         VALUES (?, ?, ?, ?, ?, NOW(), ?, ?)
         ON DUPLICATE KEY UPDATE text = IF(user_id <=> VALUES(user_id), VALUES(text), text)`,
        [
          f.id,
          f.text,
          f.source ?? null,
          f.sourceType ?? null,
          // Vetor de outro modelo não vai para a coluna legada: código antigo o compararia com vetores OpenAI.
          JSON.stringify(legacy ? f.embedding : []),
          f.topics ? JSON.stringify(f.topics) : null,
          userId,
        ]
      )
      if (!legacy && f.embedding.length > 0) {
        await conn.execute(
          // Só grava o vetor se o fragmento com esse id for deste usuário (nunca no de outro).
          `INSERT INTO sb_fragment_embeddings (fragment_id, model, dim, \`vector\`)
           SELECT id, ?, ?, ? FROM sb_fragments WHERE id = ? AND user_id = ?
           ON DUPLICATE KEY UPDATE dim=VALUES(dim), \`vector\`=VALUES(\`vector\`), created_at=NOW()`,
          [model, f.embedding.length, JSON.stringify(f.embedding), f.id, userId]
        )
      }
    }
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

// ─── Indexação (vetores que faltam para um modelo) ─────────────────────────

export async function embeddingCoverage(model: string): Promise<{ total: number; indexed: number }> {
  await withMigration()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    `SELECT COUNT(*) AS total, COUNT(e.fragment_id) AS indexed
       FROM sb_fragments f
       LEFT JOIN sb_fragment_embeddings e ON e.fragment_id = f.id AND e.model = ?`,
    [model]
  )
  return { total: Number(rows[0].total), indexed: Number(rows[0].indexed) }
}

export async function listFragmentsMissingEmbedding(model: string, limit: number): Promise<{ id: string; text: string }[]> {
  await withMigration()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    `SELECT f.id, f.text
       FROM sb_fragments f
       LEFT JOIN sb_fragment_embeddings e ON e.fragment_id = f.id AND e.model = ?
      WHERE e.fragment_id IS NULL
      ORDER BY f.created_at ASC
      LIMIT ?`,
    [model, limit]
  )
  return rows.map((r) => ({ id: String(r.id), text: String(r.text) }))
}

export async function saveEmbeddings(model: string, items: { id: string; vector: number[] }[]): Promise<number> {
  await withMigration()
  let saved = 0
  for (const it of items) {
    if (it.vector.length === 0) continue
    await db().execute(
      `INSERT INTO sb_fragment_embeddings (fragment_id, model, dim, \`vector\`)
       SELECT id, ?, ?, ? FROM sb_fragments WHERE id = ?
       ON DUPLICATE KEY UPDATE dim=VALUES(dim), \`vector\`=VALUES(\`vector\`), created_at=NOW()`,
      [model, it.vector.length, JSON.stringify(it.vector), it.id]
    )
    saved++
  }
  return saved
}

// ─── Remoção ───────────────────────────────────────────────────────────────

export async function clearKnowledge(userId: string): Promise<void> {
  await withMigration()
  await db().execute(
    'DELETE e FROM sb_fragment_embeddings e JOIN sb_fragments f ON f.id = e.fragment_id WHERE f.user_id = ?',
    [userId]
  )
  await db().execute('DELETE FROM sb_fragments WHERE user_id = ?', [userId])
  await deleteFragmentMeta(userId)
}

/** Apaga só se o fragmento for do usuário. Devolve false se não existe ou é de outro. */
export async function deleteFragment(id: string, userId: string): Promise<boolean> {
  await withMigration()
  await db().execute(
    'DELETE e FROM sb_fragment_embeddings e JOIN sb_fragments f ON f.id = e.fragment_id WHERE f.id = ? AND f.user_id = ?',
    [id, userId]
  )
  const [res] = await db().execute<mysql.ResultSetHeader>('DELETE FROM sb_fragments WHERE id = ? AND user_id = ?', [id, userId])
  if (res.affectedRows > 0) await deleteFragmentMeta(userId, id)
  return res.affectedRows > 0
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
  const fragments = rows.map((r) => rowToFragment(r, []))
  return { fragments, lastUpdated: new Date().toISOString() }
}
