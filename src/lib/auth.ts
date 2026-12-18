import mysql from 'mysql2/promise'
import { db } from './db'

// ─── DB ──────────────────────────────────────────────────────────────────────

async function ensureTable(): Promise<void> {
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_users (
      id            VARCHAR(36)   PRIMARY KEY,
      name          VARCHAR(255)  NOT NULL,
      email         VARCHAR(255)  NOT NULL UNIQUE,
      password_hash VARCHAR(255)  NOT NULL,
      plan          VARCHAR(20)   NOT NULL DEFAULT 'free',
      role          VARCHAR(20)   NOT NULL DEFAULT 'user',
      status        VARCHAR(20)   NOT NULL DEFAULT 'pending',
      created_at    DATETIME      DEFAULT NOW()
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
  await ensureUserColumns()
}

async function ensureUserColumns(): Promise<void> {
  const [rows] = await db().query<mysql.RowDataPacket[]>('SHOW COLUMNS FROM sb_users')
  const columns = new Set(rows.map((row) => String(row.Field)))

  if (!columns.has('role')) {
    await db().execute("ALTER TABLE sb_users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user'")
  }

  if (!columns.has('status')) {
    await db().execute("ALTER TABLE sb_users ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'active'")
  }
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface User {
  id: string
  name: string
  email: string
  plan: 'free' | 'pro'
  role: 'admin' | 'user'
  status: 'pending' | 'active' | 'disabled'
  createdAt: string
}

// ─── Password (PBKDF2 via Web Crypto — no extra deps) ────────────────────────

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, key, 256
  )
  const toHex = (arr: Uint8Array) => Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('')
  return `${toHex(salt)}:${toHex(new Uint8Array(bits))}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [saltHex, hashHex] = stored.split(':')
    const salt = Uint8Array.from((saltHex.match(/.{2}/g) ?? []).map(h => parseInt(h, 16)))
    const key = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']
    )
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, key, 256
    )
    const computed = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('')
    // constant-time compare
    if (computed.length !== hashHex.length) return false
    let diff = 0
    for (let i = 0; i < computed.length; i++) diff |= computed.charCodeAt(i) ^ hashHex.charCodeAt(i)
    return diff === 0
  } catch {
    return false
  }
}

// ─── JWT ─────────────────────────────────────────────────────────────────────
// Toda a lógica de sessão vive em ./jwt (sem mysql2, usável pelo Proxy).
export { signJWT, verifyJWT, isJwtConfigured, JwtConfigError } from './jwt'
export type { JWTPayload } from './jwt'

// ─── User DB Operations ───────────────────────────────────────────────────────

export async function createUser(
  name: string,
  email: string,
  password: string,
  options: { role?: User['role']; status?: User['status']; plan?: User['plan'] } = {},
): Promise<User> {
  await ensureTable()
  const existing = await getUserByEmail(email)
  if (existing) throw new Error('E-mail já cadastrado')

  const id   = crypto.randomUUID()
  const hash = await hashPassword(password)
  const role = options.role ?? 'user'
  const status = options.status ?? 'pending'
  const plan = options.plan ?? 'free'
  await db().execute(
    'INSERT INTO sb_users (id, name, email, password_hash, plan, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())',
    [id, name, email.toLowerCase().trim(), hash, plan, role, status]
  )
  return { id, name, email: email.toLowerCase().trim(), plan, role, status, createdAt: new Date().toISOString() }
}

export async function getUserByEmail(email: string): Promise<(User & { passwordHash: string }) | null> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT id, name, email, password_hash, plan, role, status, created_at FROM sb_users WHERE email = ? LIMIT 1',
    [email.toLowerCase().trim()]
  )
  if (rows.length === 0) return null
  const r = rows[0]
  return {
    id: r.id as string,
    name: r.name as string,
    email: r.email as string,
    plan: r.plan as 'free' | 'pro',
    role: (r.role ?? 'user') as 'admin' | 'user',
    status: (r.status ?? 'active') as 'pending' | 'active' | 'disabled',
    createdAt: (r.created_at as Date).toISOString(),
    passwordHash: r.password_hash as string,
  }
}

export async function getUserById(id: string): Promise<User | null> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT id, name, email, plan, role, status, created_at FROM sb_users WHERE id = ? LIMIT 1',
    [id]
  )
  if (rows.length === 0) return null
  const r = rows[0]
  return {
    id: r.id as string,
    name: r.name as string,
    email: r.email as string,
    plan: r.plan as 'free' | 'pro',
    role: (r.role ?? 'user') as 'admin' | 'user',
    status: (r.status ?? 'active') as 'pending' | 'active' | 'disabled',
    createdAt: (r.created_at as Date).toISOString(),
  }
}

export async function updateUserName(id: string, name: string): Promise<void> {
  await db().execute('UPDATE sb_users SET name = ? WHERE id = ?', [name.trim(), id])
}

export async function updateUserPassword(id: string, newPassword: string): Promise<void> {
  const hash = await hashPassword(newPassword)
  await db().execute('UPDATE sb_users SET password_hash = ? WHERE id = ?', [hash, id])
}

export async function updateUserAccess(
  id: string,
  updates: { role?: User['role']; status?: User['status']; plan?: User['plan'] },
): Promise<void> {
  await ensureTable()
  const fields: string[] = []
  const values: string[] = []

  if (updates.role) {
    fields.push('role = ?')
    values.push(updates.role)
  }
  if (updates.status) {
    fields.push('status = ?')
    values.push(updates.status)
  }
  if (updates.plan) {
    fields.push('plan = ?')
    values.push(updates.plan)
  }

  if (fields.length === 0) return
  await db().execute(`UPDATE sb_users SET ${fields.join(', ')} WHERE id = ?`, [...values, id])
}

export async function listUsers(): Promise<User[]> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    'SELECT id, name, email, plan, role, status, created_at FROM sb_users ORDER BY created_at DESC'
  )

  return rows.map((r) => ({
    id: r.id as string,
    name: r.name as string,
    email: r.email as string,
    plan: r.plan as 'free' | 'pro',
    role: (r.role ?? 'user') as 'admin' | 'user',
    status: (r.status ?? 'active') as 'pending' | 'active' | 'disabled',
    createdAt: (r.created_at as Date).toISOString(),
  }))
}

export async function countUsers(): Promise<number> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT COUNT(*) as c FROM sb_users')
  return Number((rows[0] as { c: number }).c)
}

export async function countActiveAdmins(): Promise<number> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    "SELECT COUNT(*) as c FROM sb_users WHERE role = 'admin' AND status = 'active'"
  )
  return Number((rows[0] as { c: number }).c)
}

export async function deleteUser(id: string): Promise<void> {
  await ensureTable()
  const conn = await db().getConnection()
  try {
    await conn.beginTransaction()
    const [conversationTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_conversations'])
    if (conversationTables.length > 0) {
      await conn.execute('DELETE FROM sb_conversations WHERE user_id = ?', [id])
    }

    const [sessionTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_sessions'])
    if (sessionTables.length > 0) {
      await conn.execute('DELETE FROM sb_sessions WHERE user_id = ?', [id])
    }

    const [fragmentTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_fragments'])
    const [embeddingTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_fragment_embeddings'])
    if (fragmentTables.length > 0 && embeddingTables.length > 0) {
      await conn.execute(
        'DELETE e FROM sb_fragment_embeddings e JOIN sb_fragments f ON f.id = e.fragment_id WHERE f.user_id = ?', [id],
      )
    }
    if (fragmentTables.length > 0) {
      await conn.execute('DELETE FROM sb_fragments WHERE user_id = ?', [id])
    }

    const [usageTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_usage_daily'])
    if (usageTables.length > 0) {
      await conn.execute('DELETE FROM sb_usage_daily WHERE user_id = ?', [id])
    }

    const [reviewTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_reviews'])
    if (reviewTables.length > 0) {
      await conn.execute('DELETE FROM sb_reviews WHERE user_id = ?', [id])
    }
    const [onboardingTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_onboarding'])
    if (onboardingTables.length > 0) {
      await conn.execute('DELETE FROM sb_onboarding WHERE user_id = ?', [id])
    }
    const [answerTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_answer_meta'])
    if (answerTables.length > 0) {
      await conn.execute('DELETE FROM sb_answer_meta WHERE user_id = ?', [id])
    }
    const [metaTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_fragment_meta'])
    if (metaTables.length > 0) {
      await conn.execute('DELETE FROM sb_fragment_meta WHERE user_id = ?', [id])
    }
    const [resetTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_password_resets'])
    if (resetTables.length > 0) {
      await conn.execute('DELETE FROM sb_password_resets WHERE user_id = ?', [id])
    }

    await conn.execute('DELETE FROM sb_users WHERE id = ?', [id])
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}
