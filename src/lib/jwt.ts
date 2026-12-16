// Assinatura e verificação de sessões (JWT HS256) — ÚNICO lugar do app que lida com tokens.
// Usado pelo Proxy (src/proxy.ts) e pelas rotas de autenticação. Não importa mysql2.
//
// Regras:
//  - Sem JWT_SECRET (ou com menos de 32 caracteres) NADA é assinado nem aceito: falha fechada.
//    Não existe segredo padrão.
//  - Só aceita header {alg: "HS256", typ: "JWT"} (recusa "none" e outros algoritmos).
//  - Exige sub/sid/email/name/plan/role/iat/exp válidos, exp no futuro e iat não muito no futuro.
//  - A assinatura só prova que o token foi emitido aqui; se a sessão (sid) ainda vale é
//    conferido no banco por src/lib/sessions.ts (logout, revogação, usuário desativado).

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30 // 30 dias ("manter conectado")
export const SHORT_SESSION_TTL_SECONDS = 60 * 60 * 24 // sem "manter conectado": até fechar o navegador, no máximo 24 h
export const MIN_SECRET_LENGTH = 32
const CLOCK_SKEW_SECONDS = 60

export interface JWTPayload {
  sub: string // id do usuário
  sid: string // id da sessão em sb_sessions
  email: string
  name: string
  plan: string
  role: 'admin' | 'user'
  short?: boolean // true = entrou sem "manter conectado"
  iat: number
  exp: number
}

export type SessionClaims = Omit<JWTPayload, 'iat' | 'exp'>

export class JwtConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'JwtConfigError'
  }
}

let warned = false

/** Segredo configurado, ou null (e um aviso no log) se ausente/curto. */
function readSecret(): string | null {
  const secret = process.env.JWT_SECRET ?? ''
  if (secret.length >= MIN_SECRET_LENGTH) return secret
  if (!warned) {
    warned = true
    console.error(
      `[auth] JWT_SECRET ${secret ? `curto (${secret.length} caracteres)` : 'ausente'} — ` +
        `mínimo ${MIN_SECRET_LENGTH}. Nenhuma sessão será criada nem aceita até configurar.`,
    )
  }
  return null
}

export function isJwtConfigured(): boolean {
  return readSecret() !== null
}

const enc = new TextEncoder()
const dec = new TextDecoder()

function b64urlEncode(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Lança em base64url inválido (caracteres fora do alfabeto). */
function b64urlDecode(str: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(str)) throw new Error('base64url inválido')
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

const decodeJson = (part: string): unknown => JSON.parse(dec.decode(b64urlDecode(part)))

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function signJWT(claims: SessionClaims, now = Math.floor(Date.now() / 1000)): Promise<string> {
  const secret = readSecret()
  if (!secret) throw new JwtConfigError('JWT_SECRET não configurado')
  const payload: JWTPayload = { ...claims, iat: now, exp: now + (claims.short ? SHORT_SESSION_TTL_SECONDS : SESSION_TTL_SECONDS) }
  const header = b64urlEncode(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const body = b64urlEncode(enc.encode(JSON.stringify(payload)))
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(`${header}.${body}`))
  return `${header}.${body}.${b64urlEncode(new Uint8Array(sig))}`
}

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

function validClaims(p: unknown, now: number): p is JWTPayload {
  if (typeof p !== 'object' || p === null) return false
  const c = p as Record<string, unknown>
  return (
    isNonEmptyString(c.sub) &&
    isNonEmptyString(c.sid) &&
    typeof c.email === 'string' &&
    typeof c.name === 'string' &&
    typeof c.plan === 'string' &&
    (c.role === 'admin' || c.role === 'user') &&
    (c.short === undefined || typeof c.short === 'boolean') &&
    isInt(c.iat) &&
    isInt(c.exp) &&
    c.exp > now &&
    c.iat <= now + CLOCK_SKEW_SECONDS &&
    c.exp > c.iat
  )
}

/**
 * Devolve o payload se o token for válido; null em qualquer outro caso
 * (sem segredo configurado, formato, algoritmo, assinatura, expiração ou campos inválidos).
 */
export async function verifyJWT(token: string | undefined | null, now = Math.floor(Date.now() / 1000)): Promise<JWTPayload | null> {
  const secret = readSecret()
  if (!secret || !token) return null
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [header, body, sig] = parts

    const h = decodeJson(header) as Record<string, unknown>
    if (h?.alg !== 'HS256' || h?.typ !== 'JWT') return null

    const ok = await crypto.subtle.verify(
      'HMAC', await hmacKey(secret), b64urlDecode(sig) as BufferSource, enc.encode(`${header}.${body}`),
    )
    if (!ok) return null

    const payload = decodeJson(body)
    return validClaims(payload, now) ? payload : null
  } catch {
    return null
  }
}
