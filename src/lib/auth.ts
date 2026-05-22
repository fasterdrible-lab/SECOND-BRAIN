import mysql from 'mysql2/promise'

// ─── DB ──────────────────────────────────────────────────────────────────────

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

export interface JWTPayload {
  sub: string   // userId
  email: string
  name: string
  plan: string
  role: string
  iat: number
  exp: number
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

// ─── JWT (HS256 via Web Crypto — no extra deps) ───────────────────────────────

function b64url(data: string | ArrayBuffer): string {
  const bytes = typeof data === 'string'
    ? new TextEncoder().encode(data)
    : new Uint8Array(data)
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(str: string): string {
  return atob(str.replace(/-/g, '+').replace(/_/g, '/'))
}

async function getHmacKey(): Promise<CryptoKey> {
  const secret = process.env.JWT_SECRET ?? 'second-brain-insecure-default'
  return crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']
  )
}

export async function signJWT(payload: Omit<JWTPayload, 'iat' | 'exp'>): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const full: JWTPayload = { ...payload, iat: now, exp: now + 60 * 60 * 24 * 30 } // 30 days
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body   = b64url(JSON.stringify(full))
  const key    = await getHmacKey()
  const sig    = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${body}`))
  return `${header}.${body}.${b64url(sig)}`
}

export async function verifyJWT(token: string): Promise<JWTPayload | null> {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [header, body, sig] = parts
    const key = await getHmacKey()
    const sigBytes = Uint8Array.from(fromB64url(sig), c => c.charCodeAt(0))
    const valid = await crypto.subtle.verify(
      'HMAC', key, sigBytes, new TextEncoder().encode(`${header}.${body}`)
    )
    if (!valid) return null
    const payload = JSON.parse(fromB64url(body)) as JWTPayload
    if (payload.exp < Date.now() / 1000) return null
    return payload
  } catch {
    return null
  }
}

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

    const [fragmentTables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES LIKE ?', ['sb_fragments'])
    if (fragmentTables.length > 0) {
      await conn.execute('DELETE FROM sb_fragments WHERE user_id = ?', [id])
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
