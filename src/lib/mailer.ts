// Envio de e-mail pelo Resend (https://resend.com). A chave fica cifrada em sb_settings (secretBox.ts);
// o remetente precisa ser de um domínio verificado no Resend (ex.: nao-responda@seconbrain.com.br).
import type mysql from 'mysql2/promise'
import { ensureSettingsTable } from './aiSettings'
import { db } from './db'
import { decryptSecret, encryptSecret, isSecretBoxConfigured, maskSecret } from './secretBox'

const KEY = 'mail.resend_key'
const FROM = 'mail.from'
const API = 'https://api.resend.com/emails'
const TIMEOUT_MS = 10_000

export class MailError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

async function readSettings() {
  await ensureSettingsTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT name, value FROM sb_settings WHERE name IN (?, ?)', [KEY, FROM])
  const map = new Map(rows.map((r) => [String(r.name), String(r.value)]))
  const enc = map.get(KEY)
  const key = enc && isSecretBoxConfigured() ? decryptSecret(enc) : null
  return { key, unreadable: !!enc && !key, from: map.get(FROM) ?? null }
}

export async function isMailReady(): Promise<boolean> {
  const s = await readSettings()
  return !!(s.key && s.from)
}

/** Para o painel do admin: nunca contém a chave inteira. */
export async function getMailSettings() {
  const s = await readSettings()
  return { encryptionReady: isSecretBoxConfigured(), keyHint: s.key ? maskSecret(s.key) : null, unreadable: s.unreadable, from: s.from }
}

export type MailSettingsInput = { apiKey?: string | null; from?: string }

// "Nome <email@dominio>" ou só o e-mail.
const FROM_RE = /^(?:[^<>\r\n]{1,60} <[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)$/

export function validateMailSettings(body: unknown): { ok: true; value: MailSettingsInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Corpo inválido' }
  const b = body as Record<string, unknown>
  const value: MailSettingsInput = {}
  if ('apiKey' in b) {
    if (b.apiKey === null) value.apiKey = null
    else if (typeof b.apiKey === 'string' && /^re_[\x21-\x7E]{10,200}$/.test(b.apiKey.trim())) value.apiKey = b.apiKey.trim()
    else return { ok: false, error: 'Chave do Resend em formato inválido (começa com re_)' }
  }
  if ('from' in b) {
    if (typeof b.from !== 'string' || !FROM_RE.test(b.from.trim())) return { ok: false, error: 'Remetente inválido. Use, por exemplo: Second Brain <nao-responda@seconbrain.com.br>' }
    value.from = b.from.trim()
  }
  return { ok: true, value }
}

export async function saveMailSettings(input: MailSettingsInput, adminId: string): Promise<void> {
  if (input.apiKey && !isSecretBoxConfigured()) throw new MailError('O servidor não tem AI_SETTINGS_KEY configurada; não é possível guardar chaves com segurança.', 503)
  await ensureSettingsTable()
  const upsert = (name: string, value: string) => db().execute(
    'INSERT INTO sb_settings (name, value, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)',
    [name, value, adminId],
  )
  if (input.apiKey === null) await db().execute('DELETE FROM sb_settings WHERE name = ?', [KEY])
  else if (input.apiKey) await upsert(KEY, encryptSecret(input.apiKey))
  if (input.from) await upsert(FROM, input.from)
}

/** Explica os erros comuns do Resend sem repassar a resposta crua. */
function explain(status: number, message: string): string {
  if (status === 401 || (status === 403 && /api key/i.test(message))) return 'O Resend recusou a chave.'
  if (status === 403) return 'O Resend recusou o remetente. Verifique o domínio dele em Resend → Domains.'
  if (status === 422) return 'O Resend não aceitou o e-mail (remetente ou destinatário inválido).'
  if (status === 429) return 'Limite de envios do Resend atingido. Tente mais tarde.'
  return `O Resend respondeu com erro (${status}).`
}

export async function sendMail(msg: { to: string; subject: string; html: string; text: string }, override?: { apiKey?: string; from?: string }): Promise<void> {
  const s = await readSettings()
  const key = override?.apiKey ?? s.key, from = override?.from ?? s.from
  if (!key || !from) throw new MailError('O envio de e-mail ainda não foi configurado pelo administrador.', 503)
  let res: Response
  try {
    res = await fetch(API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new MailError('Não foi possível falar com o Resend. Tente de novo.', 502)
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null) as { message?: unknown } | null
    throw new MailError(explain(res.status, typeof body?.message === 'string' ? body.message : ''), 502)
  }
}
