// Entrar com o Google (OpenID Connect, fluxo de código com PKCE). Só entra quem JÁ TEM conta ativa
// com o mesmo e-mail (decisão do dono): o Google não cria contas aqui.
// ID do cliente em sb_settings (google.client_id); chave secreta cifrada (google.client_secret).
import { createHash, randomBytes } from 'node:crypto'
import type mysql from 'mysql2/promise'
import { ensureSettingsTable } from './aiSettings'
import { db } from './db'
import { decryptSecret, encryptSecret, isSecretBoxConfigured, maskSecret } from './secretBox'

const ID = 'google.client_id'
const SECRET = 'google.client_secret'
export const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
export const TOKEN_URL = 'https://oauth2.googleapis.com/token'
export const FLOW_COOKIE = 'sb_google_flow'
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com'])

export const siteUrl = () => (process.env.APP_URL || 'https://seconbrain.com.br').replace(/\/+$/, '')
export const redirectUri = () => `${siteUrl()}/api/auth/google/callback`

export class GoogleAuthError extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

async function readSettings() {
  await ensureSettingsTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT name, value FROM sb_settings WHERE name IN (?, ?)', [ID, SECRET])
  const map = new Map(rows.map((r) => [String(r.name), String(r.value)]))
  const enc = map.get(SECRET)
  const secret = enc && isSecretBoxConfigured() ? decryptSecret(enc) : null
  return { clientId: map.get(ID) ?? null, secret, unreadable: !!enc && !secret }
}

export async function getGoogleClient(): Promise<{ clientId: string; secret: string } | null> {
  const s = await readSettings()
  return s.clientId && s.secret ? { clientId: s.clientId, secret: s.secret } : null
}

/** Para o painel do admin: o ID do cliente é público (vai na URL do Google); a chave nunca volta inteira. */
export async function getGoogleSettings() {
  const s = await readSettings()
  return { encryptionReady: isSecretBoxConfigured(), clientId: s.clientId, secretHint: s.secret ? maskSecret(s.secret) : null, unreadable: s.unreadable, redirectUri: redirectUri(), origin: siteUrl() }
}

export type GoogleSettingsInput = { clientId?: string; secret?: string | null }

export function validateGoogleSettings(body: unknown): { ok: true; value: GoogleSettingsInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Corpo inválido' }
  const b = body as Record<string, unknown>
  const value: GoogleSettingsInput = {}
  if ('clientId' in b) {
    if (typeof b.clientId !== 'string' || !/^[\w.-]{10,200}\.apps\.googleusercontent\.com$/.test(b.clientId.trim())) {
      return { ok: false, error: 'ID do cliente inválido (termina com .apps.googleusercontent.com)' }
    }
    value.clientId = b.clientId.trim()
  }
  if ('secret' in b) {
    if (b.secret === null) value.secret = null
    else if (typeof b.secret === 'string' && /^[\x21-\x7E]{10,200}$/.test(b.secret.trim())) value.secret = b.secret.trim()
    else return { ok: false, error: 'Chave secreta do cliente em formato inválido' }
  }
  return { ok: true, value }
}

export async function saveGoogleSettings(input: GoogleSettingsInput, adminId: string): Promise<void> {
  if (input.secret && !isSecretBoxConfigured()) throw new GoogleAuthError('O servidor não tem AI_SETTINGS_KEY configurada; não é possível guardar chaves com segurança.', 503)
  await ensureSettingsTable()
  const upsert = (name: string, value: string) => db().execute(
    'INSERT INTO sb_settings (name, value, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)',
    [name, value, adminId],
  )
  if (input.clientId) await upsert(ID, input.clientId)
  if (input.secret === null) await db().execute('DELETE FROM sb_settings WHERE name = ?', [SECRET])
  else if (input.secret) await upsert(SECRET, encryptSecret(input.secret))
}

// ─── Fluxo ─────────────────────────────────────────────────────────────────

/** state (contra CSRF no retorno) e verificador PKCE: ficam num cookie e são conferidos na volta. */
export function newFlow() {
  const state = randomBytes(24).toString('base64url')
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  return { state, verifier, challenge }
}

export function authorizationUrl(clientId: string, state: string, challenge: string): string {
  const u = new URL(AUTH_URL)
  u.search = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri(), response_type: 'code', scope: 'openid email',
    state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account',
  }).toString()
  return u.toString()
}

type Claims = { iss?: string; aud?: string; exp?: number; email?: string; email_verified?: boolean | string }

/**
 * Troca o código pelo id_token e devolve o e-mail verificado. O token vem direto do Google por HTTPS
 * (back-channel), então, como permite o OpenID Connect, basta conferir emissor, destinatário e validade.
 */
export async function exchangeCode(client: { clientId: string; secret: string }, code: string, verifier: string, now = Date.now()): Promise<string> {
  let res: Response
  try {
    res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: client.clientId, client_secret: client.secret, redirect_uri: redirectUri(), grant_type: 'authorization_code', code_verifier: verifier }).toString(),
      signal: AbortSignal.timeout(10_000),
    })
  } catch { throw new GoogleAuthError('Não foi possível falar com o Google.', 502) }
  const body = await res.json().catch(() => null) as { id_token?: unknown; error?: unknown } | null
  if (!res.ok || typeof body?.id_token !== 'string') throw new GoogleAuthError(`O Google recusou o login (${typeof body?.error === 'string' ? body.error : res.status}).`, 502)
  const part = body.id_token.split('.')[1]
  let claims: Claims
  try { claims = JSON.parse(Buffer.from(part ?? '', 'base64url').toString('utf8')) as Claims } catch { throw new GoogleAuthError('Resposta do Google inválida.', 502) }
  if (!claims.iss || !ISSUERS.has(claims.iss) || claims.aud !== client.clientId || !claims.exp || claims.exp * 1000 < now) {
    throw new GoogleAuthError('Resposta do Google inválida.', 502)
  }
  if (typeof claims.email !== 'string' || !(claims.email_verified === true || claims.email_verified === 'true')) {
    throw new GoogleAuthError('A conta Google não tem e-mail verificado.', 403)
  }
  return claims.email.toLowerCase()
}
