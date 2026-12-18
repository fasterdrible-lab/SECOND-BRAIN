// Proxy Webshare da transcrição do YouTube. Sem ele, o YouTube bloqueia o IP do servidor ("not a bot").
//
// O admin cadastra usuário e senha no painel: ficam cifrados juntos em sb_settings (secretBox.ts).
// Sem cadastro no painel, valem WEBSHARE_USER/WEBSHARE_PASS do .env (como era antes).
import type mysql from 'mysql2/promise'
import { ensureSettingsTable } from './aiSettings'
import { db } from './db'
import { decryptSecret, encryptSecret, isSecretBoxConfigured, maskSecret } from './secretBox'
import { fetchYoutubeTranscript, TranscriptError } from './youtubeTranscript'

export type ProxyLogin = { user: string; pass: string }
type Source = 'admin' | 'env'

const NAME = 'youtube.proxy'
/** Vídeo público com legendas, usado só para conferir se o proxy passa pelo bloqueio. */
export const TEST_VIDEO = 'dQw4w9WgXcQ'

export class ProxyError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

function fromEnv(): ProxyLogin | null {
  const user = process.env.WEBSHARE_USER?.trim(), pass = process.env.WEBSHARE_PASS?.trim()
  return user && pass ? { user, pass } : null
}

async function readSaved(): Promise<{ login: ProxyLogin | null; unreadable: boolean }> {
  await ensureSettingsTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT value FROM sb_settings WHERE name = ?', [NAME])
  const enc = rows[0] ? String(rows[0].value) : null
  if (!enc) return { login: null, unreadable: false }
  const plain = isSecretBoxConfigured() ? decryptSecret(enc) : null
  try {
    const v = plain ? JSON.parse(plain) as Partial<ProxyLogin> : null
    if (v && typeof v.user === 'string' && typeof v.pass === 'string') return { login: { user: v.user, pass: v.pass }, unreadable: false }
  } catch { /* cai no "não consegue decifrar" abaixo */ }
  return { login: null, unreadable: true }
}

/** O login que a importação usa: o do painel; se não houver, o do .env; se nenhum, sem proxy. */
export async function getYoutubeProxy(): Promise<ProxyLogin | undefined> {
  return (await readSaved()).login ?? fromEnv() ?? undefined
}

/** Para o painel do admin: nunca contém a senha, e do usuário só os 4 últimos caracteres. */
export async function getProxySettings() {
  const { login, unreadable } = await readSaved()
  const env = fromEnv()
  const active: ProxyLogin | null = login ?? env
  const source: Source | null = login ? 'admin' : env ? 'env' : null
  return { encryptionReady: isSecretBoxConfigured(), source, userHint: active ? maskSecret(active.user) : null, unreadable }
}

export type ProxyInput = { login: ProxyLogin | null }

const SAFE = /^[\x21-\x7E]+$/ // ASCII visível, sem espaço

export function validateProxyInput(body: unknown, { allowEmpty = false } = {}): { ok: true; value: ProxyInput | null } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return allowEmpty ? { ok: true, value: null } : { ok: false, error: 'Corpo inválido' }
  const b = body as Record<string, unknown>
  if (b.user === null && b.pass === null) return { ok: true, value: { login: null } }
  if (b.user === undefined && b.pass === undefined && allowEmpty) return { ok: true, value: null }
  if (typeof b.user !== 'string' || typeof b.pass !== 'string') return { ok: false, error: 'Informe o usuário e a senha do Webshare' }
  // No painel do Webshare o usuário pode aparecer com "-rotate"; o sufixo é acrescentado aqui.
  const user = b.user.trim().replace(/-rotate$/i, ''), pass = b.pass.trim()
  if (!user || user.length > 100 || !SAFE.test(user)) return { ok: false, error: 'Usuário do Webshare em formato inválido' }
  if (!pass || pass.length > 200 || !SAFE.test(pass)) return { ok: false, error: 'Senha do Webshare em formato inválido' }
  return { ok: true, value: { login: { user, pass } } }
}

export async function saveProxySettings(input: ProxyInput, adminId: string): Promise<void> {
  await ensureSettingsTable()
  if (!input.login) { await db().execute('DELETE FROM sb_settings WHERE name = ?', [NAME]); return }
  if (!isSecretBoxConfigured()) throw new ProxyError('O servidor não tem AI_SETTINGS_KEY configurada; não é possível guardar senhas com segurança.', 503)
  await db().execute(
    'INSERT INTO sb_settings (name, value, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)',
    [NAME, encryptSecret(JSON.stringify(input.login)), adminId],
  )
}

const mentions407 = (e: unknown): boolean => {
  for (let x: unknown = e, i = 0; x && i < 4; x = (x as { cause?: unknown }).cause, i++) {
    if (/\b407\b/.test(String((x as Error).message ?? x))) return true
  }
  return false
}

/** Busca a legenda de um vídeo público pelo proxy. Resolve se o YouTube respondeu; lança ProxyError explicado se não. */
export async function testProxy(login: ProxyLogin): Promise<void> {
  try {
    await fetchYoutubeTranscript(TEST_VIDEO, { languages: ['pt', 'en'], proxy: login, retriesWhenBlocked: 1 })
  } catch (err) {
    if (err instanceof TranscriptError && (err.code === 'NO_TRANSCRIPT' || err.code === 'DISABLED')) return // chegou ao YouTube
    if (mentions407(err)) throw new ProxyError('O Webshare recusou o usuário ou a senha.', 502)
    if (err instanceof TranscriptError && err.code === 'BLOCKED') throw new ProxyError('O proxy conectou, mas o YouTube bloqueou mesmo assim. Tente de novo em alguns minutos.', 502)
    throw new ProxyError('Não foi possível conectar pelo proxy do Webshare. Confira o usuário e a senha.', 502)
  }
}
