// Testes do módulo de sessão (src/lib/jwt.ts). Segredos aqui são fixos e só de teste.
import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { signJWT, verifyJWT, isJwtConfigured, JwtConfigError, SESSION_TTL_SECONDS, SHORT_SESSION_TTL_SECONDS, type SessionClaims } from '@/lib/jwt'

const SEGREDO = 'segredo-unitario-de-teste-0123456789abcdef'
const OUTRO_SEGREDO = 'outro-segredo-unitario-de-teste-0123456789'
const NOW = 1_800_000_000

const claims: SessionClaims = { sub: 'syn-user-x', sid: 'syn-sessao-x', email: 'x@example.test', name: 'José Ñoño 🧠', plan: 'free', role: 'user' }

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
function forge(secret: string, payload: Record<string, unknown>, header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' }) {
  const head = `${b64(header)}.${b64(payload)}`
  return `${head}.${createHmac('sha256', secret).update(head).digest('base64url')}`
}
const full = (extra: Record<string, unknown> = {}) => ({ ...claims, iat: NOW, exp: NOW + 3600, ...extra })

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SEGREDO)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('signJWT / verifyJWT', () => {
  it('ida e volta preserva os dados, inclusive acentos e emoji (UTF-8)', async () => {
    const token = await signJWT(claims, NOW)
    const p = await verifyJWT(token, NOW + 1)
    expect(p).toEqual({ ...claims, iat: NOW, exp: NOW + SESSION_TTL_SECONDS })
  })
  it('sem "manter conectado" (short) vale 24 h; short de tipo errado é recusado', async () => {
    const p = await verifyJWT(await signJWT({ ...claims, short: true }, NOW), NOW + 1)
    expect(p).toMatchObject({ short: true, exp: NOW + SHORT_SESSION_TTL_SECONDS })
    expect(SHORT_SESSION_TTL_SECONDS).toBe(86_400)
    expect(await verifyJWT(forge(SEGREDO, full({ short: 'sim' })), NOW)).toBeNull()
  })
  it('token gerado é compatível com HMAC-SHA256 padrão (node:crypto)', async () => {
    expect(await verifyJWT(forge(SEGREDO, full()), NOW)).toMatchObject({ sub: 'syn-user-x' })
  })
  it('expira: no instante exp ou depois → null', async () => {
    const token = await signJWT(claims, NOW)
    expect(await verifyJWT(token, NOW + SESSION_TTL_SECONDS - 1)).not.toBeNull()
    expect(await verifyJWT(token, NOW + SESSION_TTL_SECONDS)).toBeNull()
  })
  it('token ausente ou vazio → null', async () => {
    expect(await verifyJWT(undefined, NOW)).toBeNull()
    expect(await verifyJWT(null, NOW)).toBeNull()
    expect(await verifyJWT('', NOW)).toBeNull()
  })
})

describe('recusa tokens inválidos', () => {
  it('payload trocado mantendo a assinatura → null', async () => {
    const [h, , s] = (await signJWT(claims, NOW)).split('.')
    expect(await verifyJWT(`${h}.${b64(full({ sub: 'outro', role: 'admin' }))}.${s}`, NOW)).toBeNull()
  })
  it('assinatura alterada → null', async () => {
    const token = await signJWT(claims, NOW)
    const ultimo = token.at(-1) === 'A' ? 'B' : 'A'
    expect(await verifyJWT(token.slice(0, -1) + ultimo, NOW)).toBeNull()
  })
  it('assinado com outro segredo → null', async () => {
    expect(await verifyJWT(forge(OUTRO_SEGREDO, full()), NOW)).toBeNull()
  })
  it('segredo padrão antigo do código não é mais aceito', async () => {
    expect(await verifyJWT(forge('second-brain-insecure-default', full({ role: 'admin' })), NOW)).toBeNull()
  })
  it('alg "none" sem assinatura → null', async () => {
    expect(await verifyJWT(`${b64({ alg: 'none', typ: 'JWT' })}.${b64(full())}.`, NOW)).toBeNull()
  })
  it('header com outro algoritmo (HS512), mesmo com HMAC-SHA256 válido → null', async () => {
    expect(await verifyJWT(forge(SEGREDO, full(), { alg: 'HS512', typ: 'JWT' }), NOW)).toBeNull()
  })
  it('formato errado (2 ou 4 partes, base64 inválido, JSON inválido) → null', async () => {
    const t = await signJWT(claims, NOW)
    expect(await verifyJWT(t.split('.').slice(0, 2).join('.'), NOW)).toBeNull()
    expect(await verifyJWT(`${t}.x`, NOW)).toBeNull()
    expect(await verifyJWT('a$b.c*d.e!f', NOW)).toBeNull()
    const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${Buffer.from('{não é json').toString('base64url')}`
    expect(await verifyJWT(`${head}.${createHmac('sha256', SEGREDO).update(head).digest('base64url')}`, NOW)).toBeNull()
  })
  it.each([
    ['sem sub', { sub: undefined }],
    ['sub vazio', { sub: '' }],
    ['sub numérico', { sub: 123 }],
    ['sem sid (token anterior às sessões revogáveis)', { sid: undefined }],
    ['sid vazio', { sid: '' }],
    ['role desconhecido', { role: 'superadmin' }],
    ['sem role', { role: undefined }],
    ['sem exp', { exp: undefined }],
    ['exp em texto', { exp: String(NOW + 3600) }],
    ['iat no futuro (além da tolerância)', { iat: NOW + 600, exp: NOW + 3600 }],
    ['exp antes de iat', { iat: NOW, exp: NOW - 1 }],
    ['email ausente', { email: undefined }],
  ])('campos inválidos: %s → null', async (_nome, extra) => {
    expect(await verifyJWT(forge(SEGREDO, full(extra)), NOW)).toBeNull()
  })
  it('payload que não é objeto → null', async () => {
    const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64('texto')}`
    expect(await verifyJWT(`${head}.${createHmac('sha256', SEGREDO).update(head).digest('base64url')}`, NOW)).toBeNull()
  })
})

describe('sem JWT_SECRET configurado → falha fechada', () => {
  it.each([
    ['ausente', undefined],
    ['vazio', ''],
    ['curto (31 caracteres)', 'x'.repeat(31)],
  ])('segredo %s: não assina, não valida nada', async (_nome, valor) => {
    const tokenValido = await signJWT(claims, NOW) // assinado enquanto havia segredo
    vi.stubEnv('JWT_SECRET', valor)
    expect(isJwtConfigured()).toBe(false)
    await expect(signJWT(claims, NOW)).rejects.toBeInstanceOf(JwtConfigError)
    expect(await verifyJWT(tokenValido, NOW)).toBeNull()
    // nem um token assinado com o próprio valor (vazio/curto) é aceito
    expect(await verifyJWT(forge(valor ?? '', full()), NOW)).toBeNull()
  })
  it('segredo com exatamente 32 caracteres é aceito', async () => {
    vi.stubEnv('JWT_SECRET', 'y'.repeat(32))
    expect(isJwtConfigured()).toBe(true)
    expect(await verifyJWT(await signJWT(claims, NOW), NOW)).not.toBeNull()
  })
})
