// Sessões no servidor (Tarefa 1.2). O cookie sb_session é um JWT que carrega o id da sessão (sid);
// a sessão só vale enquanto existir aqui, não revogada, não expirada e com o usuário ativo.
// Isso dá: logout efetivo, encerrar outras sessões, revogação pelo admin, invalidação após troca
// de senha e bloqueio imediato de usuário desativado (o Proxy confere a cada requisição).
import type mysql from 'mysql2/promise'
import type { NextRequest, NextResponse } from 'next/server'
import { clientIp } from './clientIp'
import { db } from './db'
import { SESSION_TTL_SECONDS, SHORT_SESSION_TTL_SECONDS, signJWT, verifyJWT, type JWTPayload } from './jwt'

export const SESSION_COOKIE = 'sb_session'
const TOUCH_EVERY_SECONDS = 300
const KEEP_HISTORY_DAYS = 30

export type RevokeReason = 'logout' | 'user' | 'others' | 'password_change' | 'admin_password_reset' | 'password_reset' | 'admin_disabled' | 'admin_revoke'

export type SessionUser = { id: string; email: string; name: string; plan: string; role: 'admin' | 'user' }
export type AuthenticatedSession = { sid: string; user: SessionUser; payload: JWTPayload }

export type SessionInfo = {
  id: string
  createdAt: string
  lastSeenAt: string
  expiresAt: string
  userAgent: string | null
  ip: string | null
  current: boolean
}

let ensured = false
async function ensureTable(): Promise<void> {
  if (ensured) return
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_sessions (
      id             VARCHAR(36)  PRIMARY KEY,
      user_id        VARCHAR(36)  NOT NULL,
      created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_seen_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      expires_at     DATETIME     NOT NULL,
      revoked_at     DATETIME     NULL,
      revoked_reason VARCHAR(30)  NULL,
      user_agent     VARCHAR(255) NULL,
      ip             VARCHAR(64)  NULL,
      KEY idx_user (user_id),
      KEY idx_expires (expires_at)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
  ensured = true
}

function clientInfo(req: NextRequest) {
  const h = req.headers
  // Mesmo critério dos limites de requisição: CF-Connecting-IP só vale vindo do Cloudflare.
  const real = clientIp(h)
  const ip = real === 'desconhecido' ? null : real
  return {
    userAgent: h.get('user-agent')?.slice(0, 255) ?? null,
    ip: ip?.trim().slice(0, 64) || null,
  }
}

export async function createSession(userId: string, info: { userAgent: string | null; ip: string | null }, remember = true): Promise<string> {
  await ensureTable()
  const id = crypto.randomUUID()
  await db().execute(
    `INSERT INTO sb_sessions (id, user_id, expires_at, user_agent, ip)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? SECOND), ?, ?)`,
    [id, userId, remember ? SESSION_TTL_SECONDS : SHORT_SESSION_TTL_SECONDS, info.userAgent, info.ip],
  )
  // Limpeza oportunista: sessões vencidas há mais de KEEP_HISTORY_DAYS.
  await db().execute('DELETE FROM sb_sessions WHERE expires_at < DATE_SUB(NOW(), INTERVAL ? DAY)', [KEEP_HISTORY_DAYS])
  return id
}

/** Sem "manter conectado" o cookie não leva maxAge: o navegador o descarta ao ser fechado. */
function setCookie(res: NextResponse, token: string, remember: boolean) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    ...(remember ? { maxAge: SESSION_TTL_SECONDS } : {}),
  })
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}

const claimsFor = (sid: string, user: SessionUser, remember: boolean) => ({
  sub: user.id, sid, email: user.email, name: user.name, plan: user.plan, role: user.role,
  ...(remember ? {} : { short: true }),
})

/** Cria a sessão no banco, assina o token e grava o cookie. */
export async function startSession(req: NextRequest, res: NextResponse, user: SessionUser, remember = true): Promise<string> {
  const sid = await createSession(user.id, clientInfo(req), remember)
  setCookie(res, await signJWT(claimsFor(sid, user, remember)), remember)
  return sid
}

/** Reemite o token da MESMA sessão (ex.: nome alterado), no mesmo modo de conexão. Não prolonga a validade no banco. */
export async function refreshSessionCookie(res: NextResponse, session: AuthenticatedSession, user: SessionUser) {
  const remember = !session.payload.short
  setCookie(res, await signJWT(claimsFor(session.sid, user, remember)), remember)
}

/**
 * Valida token + sessão no banco. Devolve o usuário com papel e plano ATUAIS (do banco, não do token),
 * ou null. Lança se o banco falhar (o chamador decide; o Proxy responde 503, nunca deixa passar).
 */
export async function authenticateToken(token: string | undefined | null): Promise<AuthenticatedSession | null> {
  const payload = await verifyJWT(token)
  if (!payload) return null
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    `SELECT u.id, u.email, u.name, u.plan, u.role,
            TIMESTAMPDIFF(SECOND, s.last_seen_at, NOW()) AS idle
       FROM sb_sessions s
       JOIN sb_users u ON u.id = s.user_id
      WHERE s.id = ? AND s.user_id = ?
        AND s.revoked_at IS NULL
        AND s.expires_at > NOW()
        AND u.status = 'active'`,
    [payload.sid, payload.sub],
  )
  const r = rows[0]
  if (!r) return null
  if (Number(r.idle) >= TOUCH_EVERY_SECONDS) {
    await db().execute('UPDATE sb_sessions SET last_seen_at = NOW() WHERE id = ?', [payload.sid])
  }
  return {
    sid: payload.sid,
    payload,
    user: { id: String(r.id), email: String(r.email), name: String(r.name), plan: String(r.plan), role: r.role === 'admin' ? 'admin' : 'user' },
  }
}

export function authenticateRequest(req: NextRequest) {
  return authenticateToken(req.cookies.get(SESSION_COOKIE)?.value)
}

export async function listSessions(userId: string, currentSid: string | null): Promise<SessionInfo[]> {
  await ensureTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    `SELECT id, created_at, last_seen_at, expires_at, user_agent, ip
       FROM sb_sessions
      WHERE user_id = ? AND revoked_at IS NULL AND expires_at > NOW()
      ORDER BY last_seen_at DESC`,
    [userId],
  )
  return rows.map((r) => ({
    id: String(r.id),
    createdAt: (r.created_at as Date).toISOString(),
    lastSeenAt: (r.last_seen_at as Date).toISOString(),
    expiresAt: (r.expires_at as Date).toISOString(),
    userAgent: (r.user_agent as string | null) ?? null,
    ip: (r.ip as string | null) ?? null,
    current: r.id === currentSid,
  }))
}

/** Revoga uma sessão do próprio usuário. Devolve false se não existir/não for dele/já revogada. */
export async function revokeSession(sid: string, userId: string, reason: RevokeReason): Promise<boolean> {
  await ensureTable()
  const [res] = await db().execute<mysql.ResultSetHeader>(
    'UPDATE sb_sessions SET revoked_at = NOW(), revoked_reason = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL',
    [reason, sid, userId],
  )
  return res.affectedRows > 0
}

export async function revokeOtherSessions(userId: string, keepSid: string, reason: RevokeReason): Promise<number> {
  await ensureTable()
  const [res] = await db().execute<mysql.ResultSetHeader>(
    'UPDATE sb_sessions SET revoked_at = NOW(), revoked_reason = ? WHERE user_id = ? AND id <> ? AND revoked_at IS NULL',
    [reason, userId, keepSid],
  )
  return res.affectedRows
}

export async function revokeAllSessions(userId: string, reason: RevokeReason): Promise<number> {
  await ensureTable()
  const [res] = await db().execute<mysql.ResultSetHeader>(
    'UPDATE sb_sessions SET revoked_at = NOW(), revoked_reason = ? WHERE user_id = ? AND revoked_at IS NULL',
    [reason, userId],
  )
  return res.affectedRows
}
