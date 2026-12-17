// Voz do SB na nuvem: Google Cloud Text-to-Speech, voz Aoede (a mesma do MeLembraAI).
//
// O texto falado vai ao Google e NÃO é guardado aqui (nem texto, nem áudio): vem da memória pessoal.
// A chave é do projeto próprio do Second Brain, cifrada em sb_settings (secretBox.ts).
// O teto mensal soma todas as pessoas e segura o gasto: passou dele, o app usa a voz do aparelho.
import type mysql from 'mysql2/promise'
import { ensureSettingsTable } from './aiSettings'
import { forGoogleVoice, type GoogleSpeech } from './assistantName'
import { db } from './db'
import { readWav, shortenNamePauses, writeWav } from './namePause'
import { decryptSecret, encryptSecret, isSecretBoxConfigured, maskSecret } from './secretBox'
import { quotaDay } from './usageQuota'

const URL_SINTESE = 'https://texttospeech.googleapis.com/v1/text:synthesize'
export const CLOUD_VOICE = 'pt-BR-Chirp3-HD-Aoede'
const TIMEOUT_MS = 10_000
/** Um trecho por pedido (speechChunks corta em 220). */
export const SPEAK_MAX_CHARS = 300
/** ≈ 160 respostas de 600 caracteres. O admin muda no painel. */
export const DEFAULT_MONTHLY_CHARS = 100_000
/** Faixa grátis do Google para esta voz (consultada em 2026-12-16). O painel não passa dela. */
export const MAX_MONTHLY_CHARS = 1_000_000

const KEY = 'voice.google_key'
const LIMIT = 'voice.monthly_limit'

export class VoiceError extends Error {
  /** billed: o Google pode ter cobrado (resposta perdida), então o consumo não é devolvido. */
  constructor(message: string, readonly status: number, readonly billed = false) { super(message) }
}

// ─── Configuração ──────────────────────────────────────────────────────────

async function readSettings() {
  await ensureSettingsTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>('SELECT name, value FROM sb_settings WHERE name IN (?, ?)', [KEY, LIMIT])
  const map = new Map(rows.map((r) => [String(r.name), String(r.value)]))
  const enc = map.get(KEY)
  const key = enc && isSecretBoxConfigured() ? decryptSecret(enc) : null
  const limit = Number(map.get(LIMIT))
  return { key, unreadable: !!enc && !key, monthlyLimit: map.has(LIMIT) && Number.isInteger(limit) ? limit : DEFAULT_MONTHLY_CHARS }
}

export async function isCloudVoiceReady(): Promise<boolean> {
  return !!(await readSettings()).key
}

/** Para o painel do admin: nunca contém a chave inteira. */
export async function getVoiceSettings() {
  const s = await readSettings()
  return {
    encryptionReady: isSecretBoxConfigured(), keyHint: s.key ? maskSecret(s.key) : null, unreadable: s.unreadable,
    monthlyLimit: s.monthlyLimit, maxMonthlyLimit: MAX_MONTHLY_CHARS, usedThisMonth: await usedThisMonth(),
  }
}

export type VoiceSettingsInput = { apiKey?: string | null; monthlyLimit?: number }

export function validateVoiceSettings(body: unknown): { ok: true; value: VoiceSettingsInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Corpo inválido' }
  const b = body as Record<string, unknown>
  const value: VoiceSettingsInput = {}
  if ('apiKey' in b) {
    if (b.apiKey === null) value.apiKey = null
    else if (typeof b.apiKey === 'string' && /^[\x21-\x7E]{20,300}$/.test(b.apiKey.trim())) value.apiKey = b.apiKey.trim()
    else return { ok: false, error: 'Chave do Google em formato inválido' }
  }
  if ('monthlyLimit' in b) {
    const n = b.monthlyLimit
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > MAX_MONTHLY_CHARS) {
      return { ok: false, error: `O limite mensal vai de 0 a ${MAX_MONTHLY_CHARS.toLocaleString('pt-BR')} caracteres` }
    }
    value.monthlyLimit = n
  }
  return { ok: true, value }
}

export async function saveVoiceSettings(input: VoiceSettingsInput, adminId: string): Promise<void> {
  if (input.apiKey && !isSecretBoxConfigured()) throw new VoiceError('O servidor não tem AI_SETTINGS_KEY configurada; não é possível guardar chaves com segurança.', 503)
  await ensureSettingsTable()
  const upsert = (name: string, value: string) => db().execute(
    'INSERT INTO sb_settings (name, value, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)',
    [name, value, adminId],
  )
  if (input.apiKey === null) await db().execute('DELETE FROM sb_settings WHERE name = ?', [KEY])
  else if (input.apiKey) await upsert(KEY, encryptSecret(input.apiKey))
  if (input.monthlyLimit !== undefined) await upsert(LIMIT, String(input.monthlyLimit))
}

// ─── Teto mensal ───────────────────────────────────────────────────────────

let ready: Promise<void> | null = null
function ensureUsageTable(): Promise<void> {
  ready ??= db().execute(`
    CREATE TABLE IF NOT EXISTS sb_voice_usage (
      month CHAR(7) PRIMARY KEY,
      chars INT     NOT NULL DEFAULT 0
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `).then(() => undefined).catch((err) => { ready = null; throw err })
  return ready
}
const month = () => quotaDay().slice(0, 7)

async function usedThisMonth(): Promise<number> {
  await ensureUsageTable()
  const [rows] = await db().execute<mysql.RowDataPacket[]>('SELECT chars FROM sb_voice_usage WHERE month = ?', [month()])
  return Number(rows[0]?.chars ?? 0)
}

/** Atômico: pedidos simultâneos não passam do teto. Devolve o mês reservado, ou null se não couber. */
async function reserve(chars: number, limit: number): Promise<string | null> {
  await ensureUsageTable()
  const m = month()
  await db().execute('INSERT IGNORE INTO sb_voice_usage (month, chars) VALUES (?, 0)', [m])
  const [r] = await db().execute<mysql.ResultSetHeader>('UPDATE sb_voice_usage SET chars = chars + ? WHERE month = ? AND chars + ? <= ?', [chars, m, chars, limit])
  return r.affectedRows === 1 ? m : null
}

// ─── Síntese ───────────────────────────────────────────────────────────────

/** Motivo do Google em português, para o admin saber o que corrigir. */
const REASONS: Record<string, string> = {
  API_KEY_INVALID: 'chave inválida. Confira se copiou a chave inteira.',
  API_KEY_IP_ADDRESS_BLOCKED: 'a chave não aceita o endereço deste servidor. Confira os endereços IP nas restrições da chave.',
  API_KEY_SERVICE_BLOCKED: 'a chave não está liberada para a Cloud Text-to-Speech API. Confira as restrições de API da chave.',
  SERVICE_DISABLED: 'a Cloud Text-to-Speech API não está ativada no projeto.',
  BILLING_DISABLED: 'o projeto está sem conta de faturamento.',
  RATE_LIMIT_EXCEEDED: 'limite de uso do Google atingido. Tente de novo em instantes.',
}

export type SpokenAudio = { audio: Uint8Array<ArrayBuffer>; type: 'audio/mpeg' | 'audio/wav' }

async function synthesize(key: string, { input, names }: GoogleSpeech): Promise<SpokenAudio> {
  // Com o nome SB vem WAV, para encurtar a pausa; sem ele, MP3, que é bem menor.
  const encoding = names.length ? 'LINEAR16' : 'MP3'
  let res: Response
  try {
    res = await fetch(URL_SINTESE, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ input, voice: { languageCode: 'pt-BR', name: CLOUD_VOICE }, audioConfig: { audioEncoding: encoding } }),
      signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store',
    })
  } catch (err) {
    throw new VoiceError(`Voz do Google fora do ar (${err instanceof Error ? err.name : 'erro'}).`, 502, true)
  }
  if (!res.ok) {
    const d = await res.json().catch(() => null) as { error?: { details?: { reason?: string }[] } } | null
    const reason = d?.error?.details?.find((x) => x.reason)?.reason ?? ''
    throw new VoiceError(`Voz do Google: ${REASONS[reason] ?? `pedido recusado (HTTP ${res.status}).`}`, 502)
  }
  const d = await res.json().catch(() => null) as { audioContent?: string } | null
  if (!d?.audioContent) throw new VoiceError('Voz do Google: resposta sem áudio.', 502, true)
  const audio = new Uint8Array(Buffer.from(d.audioContent, 'base64'))
  if (!names.length) return { audio, type: 'audio/mpeg' }
  const pcm = readWav(audio)
  return { audio: pcm ? writeWav(shortenNamePauses(pcm, names).pcm) : audio, type: 'audio/wav' }
}

/** Áudio com a Aoede falando `text`. `apiKey` só no teste de uma chave ainda não salva. */
export async function speakCloud(text: string, apiKey?: string): Promise<SpokenAudio> {
  const s = await readSettings()
  const key = apiKey ?? s.key
  if (!key) throw new VoiceError('A voz natural ainda não foi configurada.', 503)
  const speech = forGoogleVoice(text)
  const chars = [...speech.input.text].length
  const m = await reserve(chars, s.monthlyLimit)
  if (!m) throw new VoiceError('O limite mensal da voz natural acabou. Até o mês virar, vale a voz do aparelho.', 429)
  try {
    return await synthesize(key, speech)
  } catch (err) {
    if (err instanceof VoiceError && !err.billed) await db().execute('UPDATE sb_voice_usage SET chars = GREATEST(0, chars - ?) WHERE month = ?', [chars, m])
    throw err
  }
}
