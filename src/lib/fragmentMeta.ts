// Estado e favorito de cada conhecimento (item "Memória: estados, favoritos e filtros").
// Tabela à parte: sb_fragments não muda. Sem linha = sem estado e não favorito.
import type mysql from 'mysql2/promise'
import { db } from './db'
import type { FragmentState } from './fragmentStates'

export type FragmentMeta = { state: FragmentState | null; favorite: boolean }

let ready = false
async function ensureTable() {
  if (ready) return
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_fragment_meta (
      fragment_id VARCHAR(36) NOT NULL PRIMARY KEY,
      user_id     VARCHAR(36) NOT NULL,
      state       VARCHAR(20) NULL,
      favorite    TINYINT(1)  NOT NULL DEFAULT 0,
      updated_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY user_id (user_id)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
  ready = true
}

export async function readFragmentMeta(userId: string): Promise<Map<string, FragmentMeta>> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT fragment_id, state, favorite FROM sb_fragment_meta WHERE user_id = ?', [userId],
  )
  return new Map(rows.map((r) => [String(r.fragment_id), { state: (r.state ?? null) as FragmentState | null, favorite: !!Number(r.favorite) }]))
}

/**
 * Muda o estado e/ou o favorito. Só grava se o fragmento for da pessoa (o INSERT parte de sb_fragments).
 * Devolve o resultado, ou null se o fragmento não existe ou é de outra pessoa.
 */
export async function setFragmentMeta(
  fragmentId: string, userId: string, change: { state?: FragmentState | null; favorite?: boolean },
): Promise<FragmentMeta | null> {
  await ensureTable()
  const state = change.state === undefined ? null : change.state
  const favorite = change.favorite === undefined ? 0 : change.favorite ? 1 : 0
  const [res] = await db().execute<mysql.ResultSetHeader>(
    `INSERT INTO sb_fragment_meta (fragment_id, user_id, state, favorite)
     SELECT id, user_id, ?, ? FROM sb_fragments WHERE id = ? AND user_id = ?
     ON DUPLICATE KEY UPDATE
       state    = ${change.state === undefined ? 'state' : 'VALUES(state)'},
       favorite = ${change.favorite === undefined ? 'favorite' : 'VALUES(favorite)'}`,
    [state, favorite, fragmentId, userId],
  )
  if (res.affectedRows === 0) {
    // 0 = nada inserido nem mudou: o fragmento não é da pessoa, ou o valor já era esse.
    const [own] = await db().query<mysql.RowDataPacket[]>('SELECT 1 FROM sb_fragments WHERE id = ? AND user_id = ?', [fragmentId, userId])
    if (!own.length) return null
  }
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT state, favorite FROM sb_fragment_meta WHERE fragment_id = ? AND user_id = ?', [fragmentId, userId],
  )
  return { state: (rows[0]?.state ?? null) as FragmentState | null, favorite: !!Number(rows[0]?.favorite) }
}

/** Para quem apaga fragmentos: tira o estado/favorito junto. Sem a tabela, não há o que apagar. */
export async function deleteFragmentMeta(userId: string, fragmentId?: string): Promise<void> {
  await ensureTable()
  if (fragmentId) await db().execute('DELETE FROM sb_fragment_meta WHERE fragment_id = ? AND user_id = ?', [fragmentId, userId])
  else await db().execute('DELETE FROM sb_fragment_meta WHERE user_id = ?', [userId])
}
