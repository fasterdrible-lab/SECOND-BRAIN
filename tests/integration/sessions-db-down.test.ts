// Banco fora do ar: o Proxy nunca deixa passar sem conferir a sessão (503, não 200 nem 401).
import { describe, expect, it, vi } from 'vitest'
import { TEST_JWT_SECRET } from '../setup/test-env'
import { req, signToken } from './helpers'

vi.mock('@/lib/db', () => {
  const fail = async () => { throw new Error('connect ECONNREFUSED (simulado)') }
  return { db: () => ({ query: fail, execute: fail }) }
})
const { proxy } = await import('@/proxy')

describe('proxy com o banco indisponível', () => {
  it('token bem assinado → 503 na API e na página, sem injetar identidade', async () => {
    const now = Math.floor(Date.now() / 1000)
    const t = signToken(TEST_JWT_SECRET, { sub: 'syn-user-alice', sid: 's', email: 'x', name: 'x', plan: 'free', role: 'user', iat: now, exp: now + 60 })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const api = await proxy(req('/api/fragments', { cookie: `sb_session=${t}` }))
    expect(api.status).toBe(503)
    expect(api.headers.get('x-middleware-request-x-user-id')).toBeNull()
    expect((await proxy(req('/', { cookie: `sb_session=${t}` }))).status).toBe(503)
    log.mockRestore()
  })
})
