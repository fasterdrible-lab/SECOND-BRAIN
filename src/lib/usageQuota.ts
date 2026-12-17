import type mysql from 'mysql2/promise'
import { NextResponse } from 'next/server'
import { db } from './db'

// Controle de consumo das APIs pagas (Tarefa 1.7): cota diária por usuário, no banco (sobrevive a
// reinícios). Conta operações, não tokens: perguntas (chat), importações (texto, arquivo, URL,
// YouTube: embeddings + tópicos) e áudios (transcrição). Administradores não têm cota.
// Dia no fuso de São Paulo. 0 = sem limite.

export type QuotaKind = 'query' | 'import' | 'audio' | 'voice' | 'speak'

export const DEFAULT_DAILY_QUOTAS: Record<QuotaKind, number> = { query: 200, import: 150, audio: 20, voice: 150, speak: 200 }

const ENV_KEYS: Record<QuotaKind, string> = {
  query: 'QUOTA_DAILY_QUERIES',
  import: 'QUOTA_DAILY_IMPORTS',
  audio: 'QUOTA_DAILY_AUDIO',
  voice: 'QUOTA_DAILY_VOICE',
  speak: 'QUOTA_DAILY_SPEAK',
}

export function getDailyQuotas(env: NodeJS.ProcessEnv = process.env): Record<QuotaKind, number> {
  const out = { ...DEFAULT_DAILY_QUOTAS }
  for (const kind of Object.keys(ENV_KEYS) as QuotaKind[]) {
    const raw = env[ENV_KEYS[kind]]
    if (raw === undefined || raw === '') continue
    const n = Number(raw)
    if (Number.isInteger(n) && n >= 0) out[kind] = n
  }
  return out
}

export function quotaDay(now = new Date()): string {
  // en-CA formata como AAAA-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now)
}

let ready: Promise<void> | null = null
function ensureTable(): Promise<void> {
  ready ??= db().execute(`
    CREATE TABLE IF NOT EXISTS sb_usage_daily (
      user_id VARCHAR(36) NOT NULL,
      day     DATE        NOT NULL,
      kind    VARCHAR(16) NOT NULL,
      count   INT         NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, day, kind)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `).then(() => undefined).catch((err) => { ready = null; throw err })
  return ready
}

export type QuotaResult = { ok: true } | { ok: false; limit: number }

/**
 * Consome 1 da cota do dia. Atômico: o UPDATE só incrementa se ainda houver espaço, então
 * requisições simultâneas não passam do limite.
 */
export async function consumeQuota(userId: string, kind: QuotaKind, role: string | null, now = new Date()): Promise<QuotaResult> {
  if (role === 'admin') return { ok: true }
  const limit = getDailyQuotas()[kind]
  if (limit === 0) return { ok: true }
  await ensureTable()
  const day = quotaDay(now)
  await db().execute('INSERT IGNORE INTO sb_usage_daily (user_id, day, kind, count) VALUES (?, ?, ?, 0)', [userId, day, kind])
  const [res] = await db().execute<mysql.ResultSetHeader>(
    'UPDATE sb_usage_daily SET count = count + 1 WHERE user_id = ? AND day = ? AND kind = ? AND count < ?',
    [userId, day, kind, limit],
  )
  return res.affectedRows > 0 ? { ok: true } : { ok: false, limit }
}

export async function readUsage(userId: string, now = new Date()): Promise<Record<QuotaKind, number>> {
  await ensureTable()
  const [rows] = await db().execute<mysql.RowDataPacket[]>(
    'SELECT kind, count FROM sb_usage_daily WHERE user_id = ? AND day = ?', [userId, quotaDay(now)],
  )
  const out: Record<QuotaKind, number> = { query: 0, import: 0, audio: 0, voice: 0, speak: 0 }
  for (const r of rows) if (r.kind in out) out[r.kind as QuotaKind] = Number(r.count)
  return out
}

export async function deleteUsage(userId: string): Promise<void> {
  await ensureTable()
  await db().execute('DELETE FROM sb_usage_daily WHERE user_id = ?', [userId])
}

const LABEL: Record<QuotaKind, string> = { query: 'perguntas', import: 'importações', audio: 'áudios', voice: 'falas por voz', speak: 'trechos falados' }

export function quotaExceededResponse(kind: QuotaKind, limit: number) {
  return NextResponse.json(
    { error: `Limite diário de ${limit} ${LABEL[kind]} atingido. Ele renova à meia-noite (horário de Brasília).` },
    { status: 429 },
  )
}
