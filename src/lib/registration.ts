// Cadastro de contas (Tarefa 1.3).
//
// - Ninguém vira administrador só por ser o primeiro a se cadastrar: com o banco vazio, só o e-mail
//   de ADMIN_BOOTSTRAP_EMAIL (definido no servidor) cria o primeiro admin. Sem ele, a instalação
//   recusa cadastros até o dono configurar — evita que um visitante "tome" uma instalação pública.
// - Contagem e criação acontecem sob uma trava do banco (GET_LOCK): cadastros simultâneos não
//   produzem dois "primeiros" administradores.
// - Cadastro público: "open" (novas contas aguardam aprovação) ou "closed". Precedência:
//   escolha do admin (sb_settings) > REGISTRATION_MODE no env > "open" (comportamento anterior).
import type mysql from 'mysql2/promise'
import { db } from './db'
import { countUsers, createUser, getUserByEmail, type User } from './auth'

export type RegistrationMode = 'open' | 'closed'
const SETTING = 'auth.registration'
const LOCK = 'sb_register'
const LOCK_TIMEOUT_SECONDS = 10

export function isRegistrationMode(v: unknown): v is RegistrationMode {
  return v === 'open' || v === 'closed'
}

async function ensureSettingsTable(): Promise<void> {
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_settings (
      name        VARCHAR(100) PRIMARY KEY,
      value       TEXT         NOT NULL,
      updated_by  VARCHAR(36)  NULL,
      updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
}

export async function getRegistrationMode(env: Record<string, string | undefined> = process.env): Promise<{ mode: RegistrationMode; source: 'admin' | 'env' | 'default' }> {
  await ensureSettingsTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT value FROM sb_settings WHERE name = ?', [SETTING])
  const stored = rows[0]?.value
  if (isRegistrationMode(stored)) return { mode: stored, source: 'admin' }
  const fromEnv = env.REGISTRATION_MODE?.trim().toLowerCase()
  if (isRegistrationMode(fromEnv)) return { mode: fromEnv, source: 'env' }
  return { mode: 'open', source: 'default' }
}

export async function setRegistrationMode(mode: RegistrationMode, adminId: string): Promise<void> {
  await ensureSettingsTable()
  await db().execute(
    `INSERT INTO sb_settings (name, value, updated_by) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)`,
    [SETTING, mode, adminId],
  )
}

export type RegisterResult =
  | { kind: 'admin'; user: User }       // primeiro administrador (bootstrap)
  | { kind: 'pending'; user: User }     // conta criada, aguardando aprovação
  | { kind: 'duplicate' }               // e-mail já existe (a rota responde igual a "pending")
  | { kind: 'closed' }                  // cadastro público fechado
  | { kind: 'no-admin' }                // banco vazio e e-mail não é o ADMIN_BOOTSTRAP_EMAIL
  | { kind: 'busy' }                    // não conseguiu a trava a tempo

function isDuplicate(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'ER_DUP_ENTRY'
}

/** Papel, status e plano são decididos aqui, nunca pelo que o cliente enviar. */
export async function registerAccount(
  name: string,
  email: string,
  password: string,
  env: Record<string, string | undefined> = process.env,
): Promise<RegisterResult> {
  const conn = await db().getConnection()
  try {
    const [lock] = await conn.query<mysql.RowDataPacket[]>('SELECT GET_LOCK(?, ?) AS ok', [LOCK, LOCK_TIMEOUT_SECONDS])
    if (Number(lock[0]?.ok) !== 1) return { kind: 'busy' }
    try {
      const bootstrap = env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase() ?? ''
      if ((await countUsers()) === 0) {
        if (!bootstrap || email.trim().toLowerCase() !== bootstrap) return { kind: 'no-admin' }
        const user = await createUser(name, email, password, { role: 'admin', status: 'active', plan: 'pro' })
        return { kind: 'admin', user }
      }
      if ((await getRegistrationMode(env)).mode === 'closed') return { kind: 'closed' }
      if (await getUserByEmail(email)) return { kind: 'duplicate' }
      try {
        const user = await createUser(name, email, password, { role: 'user', status: 'pending', plan: 'free' })
        return { kind: 'pending', user }
      } catch (err) {
        if (isDuplicate(err)) return { kind: 'duplicate' }
        throw err
      }
    } finally {
      await conn.query('SELECT RELEASE_LOCK(?)', [LOCK])
    }
  } finally {
    conn.release()
  }
}
