import type mysql from 'mysql2/promise'
import { NextResponse } from 'next/server'
import { db } from './db'

// Limite de fragmentos por plano (decisão do proprietário, 2026-12-15).
// Plano gratuito: até FREE_PLAN_MAX_FRAGMENTS (padrão 500; 0 = sem limite).
// Plano Pro e administradores: sem limite. Plano e papel vêm SEMPRE do banco,
// nunca de cabeçalho ou do corpo da requisição.

export const DEFAULT_FREE_PLAN_MAX_FRAGMENTS = 500

export function freePlanMaxFragments(): number {
  const raw = process.env.FREE_PLAN_MAX_FRAGMENTS
  if (raw === undefined || raw.trim() === '') return DEFAULT_FREE_PLAN_MAX_FRAGMENTS
  const n = Number(raw)
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_FREE_PLAN_MAX_FRAGMENTS
}

/** Limite para o plano/papel. null = sem limite. Usuário sem cadastro conta como gratuito. */
export function fragmentLimitFor(plan: string | null | undefined, role: string | null | undefined): number | null {
  if (role === 'admin' || plan === 'pro') return null
  const max = freePlanMaxFragments()
  return max > 0 ? max : null
}

type Queryable = Pick<mysql.Pool | mysql.PoolConnection, 'query'>

async function readPlanAndCount(conn: Queryable, userId: string, lock: boolean) {
  const [users] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT plan, role FROM sb_users WHERE id = ? LIMIT 1${lock ? ' FOR UPDATE' : ''}`, [userId]
  )
  const [rows] = await conn.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS c FROM sb_fragments WHERE user_id = ?', [userId])
  const u = users[0]
  return { limit: fragmentLimitFor(u?.plan, u?.role), used: Number(rows[0].c) }
}

export type FragmentRoom = { ok: boolean; limit: number | null; used: number }

/** Verificação rápida antes de gastar IA (embeddings, transcrição). Não reserva espaço. */
export async function checkFragmentRoom(userId: string, incoming: number): Promise<FragmentRoom> {
  const { limit, used } = await readPlanAndCount(db(), userId, false)
  return { ok: limit === null || used + incoming <= limit, limit, used }
}

/** Para as rotas: devolve a resposta 403 se não cabe, ou null se pode seguir. */
export async function fragmentRoomOrNull(userId: string, incoming: number): Promise<NextResponse | null> {
  const room = await checkFragmentRoom(userId, incoming)
  return room.ok || room.limit === null ? null : fragmentLimitResponse(room.limit, room.used, incoming)
}

/** Converte o erro da gravação (corrida entre importações) na mesma resposta 403. */
export function fragmentLimitErrorResponse(err: unknown): NextResponse | null {
  return err instanceof FragmentLimitError ? fragmentLimitResponse(err.limit, err.used) : null
}

export class FragmentLimitError extends Error {
  constructor(readonly limit: number, readonly used: number) {
    super('Limite de fragmentos do plano atingido')
    this.name = 'FragmentLimitError'
  }
}

/**
 * Dentro da transação de gravação: trava a linha do usuário (serializa importações
 * simultâneas do mesmo usuário), conta e recusa se passar do limite.
 */
export async function enforceFragmentLimit(conn: mysql.PoolConnection, userId: string, incoming: number): Promise<void> {
  const { limit, used } = await readPlanAndCount(conn, userId, true)
  if (limit !== null && used + incoming > limit) throw new FragmentLimitError(limit, used)
}

export function fragmentLimitResponse(limit: number, used: number, incoming?: number) {
  const left = Math.max(0, limit - used)
  const extra = incoming !== undefined && left > 0
    ? ` Este conteúdo geraria ${incoming} fragmentos e restam ${left}.`
    : ''
  return NextResponse.json(
    {
      error: `Seu plano gratuito permite até ${limit} fragmentos e você já tem ${used}.${extra} Apague fragmentos que não usa mais ou peça o plano Pro ao administrador.`,
      code: 'fragment_limit',
      limit,
      used,
    },
    { status: 403 }
  )
}
