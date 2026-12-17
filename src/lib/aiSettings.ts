// Configuração de IA editável pelo administrador (chaves de API, modelos, provedor principal).
//
// Precedência: valor salvo pelo admin no banco > variável de ambiente > padrão do código.
// As chaves ficam cifradas (secretBox.ts) e nunca voltam inteiras para o navegador.
import type mysql from 'mysql2/promise'
import { db } from './db'
import { AI_PROVIDERS, getDefaultProviderId, getProviderConfig, isAiProviderId, type AiProviderId } from './aiProviders'
import { decryptSecret, encryptSecret, isSecretBoxConfigured, maskSecret } from './secretBox'
import { logError } from '@/lib/safeLog'

type Env = Record<string, string | undefined>
export type StoredSettings = Map<string, string>

const KEY_PREFIX = 'ai.key.'
const MODEL_PREFIX = 'ai.model.'
const DEFAULT_PROVIDER = 'ai.default_provider'
const CACHE_TTL_MS = 30_000
const KEY_CHECK_TIMEOUT_MS = 10_000

// ─── Banco ──────────────────────────────────────────────────────────────────

export async function ensureSettingsTable(): Promise<void> {
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_settings (
      name        VARCHAR(100) PRIMARY KEY,
      value       TEXT         NOT NULL,
      updated_by  VARCHAR(36)  NULL,
      updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
}

export async function readStoredSettings(): Promise<StoredSettings> {
  await ensureSettingsTable()
  const [rows] = await db().query<mysql.RowDataPacket[]>("SELECT name, value FROM sb_settings WHERE name LIKE 'ai.%'")
  return new Map(rows.map((r) => [String(r.name), String(r.value)]))
}

// ─── Configuração efetiva (pura, testável) ─────────────────────────────────

export type KeySource = 'admin' | 'env' | 'none'

/**
 * Sobrepõe ao env as configurações salvas. Uma chave salva que não pode ser
 * decifrada (sem AI_SETTINGS_KEY ou chave trocada) é ignorada, e a do env vale.
 */
export function mergeAiEnv(env: Env, stored: StoredSettings, secretEnv: Env = env) {
  const merged: Env = { ...env }
  const sources: Record<AiProviderId, KeySource> = {} as Record<AiProviderId, KeySource>
  const unreadable: AiProviderId[] = []
  const canDecrypt = isSecretBoxConfigured(secretEnv)

  for (const p of AI_PROVIDERS) {
    const enc = stored.get(KEY_PREFIX + p.id)
    const key = enc && canDecrypt ? decryptSecret(enc, secretEnv) : null
    if (enc && !key) unreadable.push(p.id)

    if (key) {
      merged[p.envKey] = key
      sources[p.id] = 'admin'
    } else {
      sources[p.id] = env[p.envKey] ? 'env' : 'none'
    }

    const model = stored.get(MODEL_PREFIX + p.id)
    if (model) merged[p.modelEnvKey] = model
  }

  const preferred = stored.get(DEFAULT_PROVIDER)
  if (isAiProviderId(preferred)) merged.AI_CHAT_PROVIDER = preferred

  return { env: merged, sources, unreadable }
}

// ─── Cache em memória (um processo PM2) ────────────────────────────────────

let cache: { at: number; value: ReturnType<typeof mergeAiEnv> } | null = null
let warnedUnreadable = false

export function invalidateAiSettingsCache() {
  cache = null
}

async function loadMerged() {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.value
  let stored: StoredSettings
  try {
    stored = await readStoredSettings()
  } catch (err) {
    // Banco fora do ar: segue com o env, mas sem guardar no cache.
    logError('aiSettings', err, 'falha ao ler sb_settings; usando só variáveis de ambiente:')
    return mergeAiEnv(process.env, new Map())
  }
  const value = mergeAiEnv(process.env, stored)
  if (value.unreadable.length && !warnedUnreadable) {
    warnedUnreadable = true
    console.warn(`[aiSettings] chaves salvas ilegíveis (${value.unreadable.join(', ')}): AI_SETTINGS_KEY ausente ou diferente da usada ao salvar`)
  }
  cache = { at: Date.now(), value }
  return value
}

/** Env efetivo para os provedores de IA (use no lugar de process.env). */
export async function getAiEnv(): Promise<Env> {
  return (await loadMerged()).env
}

// ─── Visão do admin (nunca contém chave completa) ──────────────────────────

export async function getAdminAiSettings() {
  const { env, sources, unreadable } = await loadMerged()
  return {
    encryptionReady: isSecretBoxConfigured(),
    defaultProvider: getDefaultProviderId(env),
    preferredProvider: isAiProviderId(env.AI_CHAT_PROVIDER) ? env.AI_CHAT_PROVIDER : null,
    providers: AI_PROVIDERS.map((p) => {
      const key = env[p.envKey]
      return {
        id: p.id,
        label: p.label,
        source: sources[p.id],
        keyHint: key ? maskSecret(key) : null,
        unreadable: unreadable.includes(p.id),
        model: env[p.modelEnvKey] || p.defaultModel,
        defaultModel: p.defaultModel,
      }
    }),
  }
}

// ─── Validação da entrada do admin (pura) ──────────────────────────────────

export type AiSettingsInput = {
  defaultProvider?: AiProviderId | null
  providers: Partial<Record<AiProviderId, { apiKey?: string | null; model?: string | null }>>
}

const API_KEY_RE = /^[\x21-\x7E]{20,300}$/ // ASCII visível, sem espaços
const MODEL_RE = /^[A-Za-z0-9._:/-]{1,100}$/

export function validateAiSettingsInput(body: unknown): { ok: true; value: AiSettingsInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Corpo inválido' }
  const b = body as Record<string, unknown>
  const value: AiSettingsInput = { providers: {} }

  if ('defaultProvider' in b) {
    if (b.defaultProvider === null) value.defaultProvider = null
    else if (isAiProviderId(b.defaultProvider)) value.defaultProvider = b.defaultProvider
    else return { ok: false, error: 'Provedor principal inválido' }
  }

  if (b.providers !== undefined) {
    if (!b.providers || typeof b.providers !== 'object') return { ok: false, error: 'Lista de provedores inválida' }
    for (const [id, raw] of Object.entries(b.providers as Record<string, unknown>)) {
      if (!isAiProviderId(id)) return { ok: false, error: `Provedor desconhecido: ${id.slice(0, 30)}` }
      if (!raw || typeof raw !== 'object') return { ok: false, error: `Dados inválidos para ${id}` }
      const r = raw as Record<string, unknown>
      const entry: { apiKey?: string | null; model?: string | null } = {}

      if ('apiKey' in r) {
        if (r.apiKey === null) entry.apiKey = null
        else if (typeof r.apiKey === 'string' && API_KEY_RE.test(r.apiKey.trim())) entry.apiKey = r.apiKey.trim()
        else return { ok: false, error: `Chave de ${getProviderConfig(id)?.label} em formato inválido` }
      }
      if ('model' in r) {
        if (r.model === null || r.model === '') entry.model = null
        else if (typeof r.model === 'string' && MODEL_RE.test(r.model.trim())) entry.model = r.model.trim()
        else return { ok: false, error: `Modelo de ${getProviderConfig(id)?.label} inválido` }
      }
      value.providers[id] = entry
    }
  }

  return { ok: true, value }
}

// ─── Gravação ──────────────────────────────────────────────────────────────

export class AiSettingsEncryptionError extends Error {}

export async function saveAiSettings(input: AiSettingsInput, adminId: string): Promise<void> {
  const settingKey = Object.values(input.providers).some((p) => typeof p?.apiKey === 'string')
  if (settingKey && !isSecretBoxConfigured()) {
    throw new AiSettingsEncryptionError('AI_SETTINGS_KEY não configurada no servidor')
  }

  await ensureSettingsTable()
  const conn = await db().getConnection()
  const upsert = (name: string, value: string) =>
    conn.execute(
      'INSERT INTO sb_settings (name, value, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)',
      [name, value, adminId],
    )
  const remove = (name: string) => conn.execute('DELETE FROM sb_settings WHERE name = ?', [name])

  try {
    await conn.beginTransaction()
    for (const [id, p] of Object.entries(input.providers)) {
      if (!p) continue
      if (p.apiKey === null) await remove(KEY_PREFIX + id)
      else if (typeof p.apiKey === 'string') await upsert(KEY_PREFIX + id, encryptSecret(p.apiKey))
      if (p.model === null) await remove(MODEL_PREFIX + id)
      else if (typeof p.model === 'string') await upsert(MODEL_PREFIX + id, p.model)
    }
    if (input.defaultProvider === null) await remove(DEFAULT_PROVIDER)
    else if (input.defaultProvider) await upsert(DEFAULT_PROVIDER, input.defaultProvider)
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
    invalidateAiSettingsCache()
  }
}

// ─── Teste de chave (sem gastar tokens) ────────────────────────────────────

export type KeyCheckResult = { ok: boolean; status: number | null; message: string }

export async function checkProviderKey(
  providerId: AiProviderId,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<KeyCheckResult> {
  const provider = getProviderConfig(providerId)
  if (!provider) return { ok: false, status: null, message: 'Provedor desconhecido' }

  try {
    const res = await fetchImpl(provider.keyCheckUrl, {
      headers: { authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(KEY_CHECK_TIMEOUT_MS),
      cache: 'no-store',
    })
    if (res.ok) return { ok: true, status: res.status, message: `${provider.label}: chave aceita` }
    const reason =
      res.status === 401 || res.status === 403 ? 'chave recusada (inválida ou revogada)'
      : res.status === 402 ? 'sem saldo na conta'
      : res.status === 429 ? 'limite de requisições atingido'
      : `erro HTTP ${res.status}`
    return { ok: false, status: res.status, message: `${provider.label}: ${reason}` }
  } catch (err) {
    const timeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
    return { ok: false, status: null, message: `${provider.label}: ${timeout ? 'sem resposta (timeout)' : 'falha de conexão'}` }
  }
}
