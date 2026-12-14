import type { NextRequest } from 'next/server'
import { getUserById, type User } from './auth'

/**
 * Admin ativo identificado pelo x-user-id que o Proxy injeta.
 * Revalida papel e status no banco a cada chamada (o token pode estar desatualizado).
 */
export async function requireAdmin(req: NextRequest): Promise<User | null> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return null

  const user = await getUserById(userId)
  if (!user || user.role !== 'admin' || user.status !== 'active') return null

  return user
}
