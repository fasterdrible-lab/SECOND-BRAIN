// Busca de páginas da internet pedidas pelo usuário, sem SSRF (Tarefa 1.4).
//
// - Só http/https, portas 80/443, sem usuário:senha na URL.
// - O nome é resolvido no DNS e TODOS os endereços precisam ser públicos (bloqueia loopback, redes
//   privadas, a rede do Docker, link-local/metadados de nuvem, CGNAT, multicast, reservados, IPv6
//   local e IPv4 embutido em IPv6). A conexão usa o endereço JÁ validado (lookup fixado), então um
//   DNS que muda entre a checagem e a conexão (DNS rebinding) não escapa.
// - Redirecionamentos são seguidos à mão (no máximo 5), cada um validado de novo.
// - Timeout total, limite de bytes (contado DEPOIS de descomprimir) e só conteúdo de texto/HTML.
// Sem dependências: node:http/https/dns/net/zlib.
import dns from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import zlib from 'node:zlib'
import type { Readable } from 'node:stream'

export type SafeFetchErrorCode =
  | 'INVALID_URL' | 'PROTOCOL' | 'PORT' | 'CREDENTIALS' | 'BLOCKED_ADDRESS' | 'DNS'
  | 'TOO_MANY_REDIRECTS' | 'TIMEOUT' | 'TOO_LARGE' | 'CONTENT_TYPE' | 'HTTP' | 'NETWORK'

export class SafeFetchError extends Error {
  constructor(readonly code: SafeFetchErrorCode, message: string, readonly status?: number) {
    super(message)
    this.name = 'SafeFetchError'
  }
}

// ─── Endereços ──────────────────────────────────────────────────────────────

const blocked = new net.BlockList()
for (const [ip, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(ip, prefix, 'ipv4')
for (const [ip, prefix] of [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 23],
  ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
] as const) blocked.addSubnet(ip, prefix, 'ipv6')

/** IPv4 embutido em IPv6 (::ffff:a.b.c.d ou ::a.b.c.d), ou null. */
function embeddedIpv4(ip: string): string | null {
  const m = /^::(?:ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (m) return m[1]
  const h = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(ip)
  if (h) {
    const a = parseInt(h[1], 16), b = parseInt(h[2], 16)
    return `${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`
  }
  return null
}

export function isPublicAddress(ip: string): boolean {
  const family = net.isIP(ip)
  if (family === 4) return !blocked.check(ip, 'ipv4')
  if (family === 6) {
    const v4 = embeddedIpv4(ip)
    if (v4) return isPublicAddress(v4)
    return !blocked.check(ip, 'ipv6')
  }
  return false
}

// ─── Opções ─────────────────────────────────────────────────────────────────

export type ResolvedAddress = { address: string; family: number }

export type SafeFetchOptions = {
  timeoutMs?: number
  maxBytes?: number
  maxRedirects?: number
  allowedPorts?: number[]
  allowedContentTypes?: string[]
  /** Só para testes: resolução e política de endereço substituíveis. */
  resolve?: (hostname: string) => Promise<ResolvedAddress[]>
  isAllowedAddress?: (ip: string) => boolean
}

export type SafeFetchResult = { url: string; status: number; contentType: string; text: string }

const DEFAULTS = {
  timeoutMs: 15_000,
  maxBytes: 5 * 1024 * 1024,
  maxRedirects: 5,
  allowedPorts: [80, 443],
  allowedContentTypes: ['text/html', 'application/xhtml+xml', 'text/plain'],
}

const defaultResolve = async (hostname: string): Promise<ResolvedAddress[]> =>
  dns.lookup(hostname, { all: true, verbatim: true })

function validateUrl(raw: string, allowedPorts: number[]): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new SafeFetchError('INVALID_URL', 'URL inválida')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new SafeFetchError('PROTOCOL', 'Apenas URLs http/https são permitidas')
  if (url.username || url.password) throw new SafeFetchError('CREDENTIALS', 'URL com usuário/senha não é permitida')
  const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80
  if (!allowedPorts.includes(port)) throw new SafeFetchError('PORT', 'Porta não permitida')
  const host = url.hostname.toLowerCase()
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    throw new SafeFetchError('BLOCKED_ADDRESS', 'Endereço não permitido')
  }
  return url
}

async function resolveAllowed(hostname: string, opts: Required<Pick<SafeFetchOptions, 'resolve' | 'isAllowedAddress'>>): Promise<ResolvedAddress> {
  const bare = hostname.replace(/^\[|\]$/g, '')
  let addrs: ResolvedAddress[]
  if (net.isIP(bare)) {
    addrs = [{ address: bare, family: net.isIP(bare) }]
  } else {
    try {
      addrs = await opts.resolve(bare)
    } catch {
      throw new SafeFetchError('DNS', 'Não foi possível encontrar esse endereço (DNS)')
    }
  }
  if (addrs.length === 0) throw new SafeFetchError('DNS', 'Não foi possível encontrar esse endereço (DNS)')
  // Todos precisam ser públicos: um nome que aponta também para um IP interno é recusado.
  if (!addrs.every((a) => opts.isAllowedAddress(a.address))) throw new SafeFetchError('BLOCKED_ADDRESS', 'Endereço não permitido')
  return addrs[0]
}

function decompress(res: http.IncomingMessage): Readable {
  switch ((res.headers['content-encoding'] ?? '').toLowerCase().trim()) {
    case 'gzip': case 'x-gzip': return res.pipe(zlib.createGunzip())
    case 'deflate': return res.pipe(zlib.createInflate())
    case 'br': return res.pipe(zlib.createBrotliDecompress())
    default: return res
  }
}

function charsetOf(contentType: string): string {
  const m = /charset=["']?([\w-]+)/i.exec(contentType)
  const cs = m?.[1]?.toLowerCase() ?? 'utf-8'
  try {
    new TextDecoder(cs)
    return cs
  } catch {
    return 'utf-8'
  }
}

type Hop = { status: number; location?: string; contentType: string; body?: Buffer }

function requestOnce(url: URL, pinned: ResolvedAddress, deadline: number, maxBytes: number, readBody: (ct: string) => boolean): Promise<Hop> {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now()
    if (remaining <= 0) return reject(new SafeFetchError('TIMEOUT', 'O site demorou demais para responder'))
    const mod = url.protocol === 'https:' ? https : http
    // Conexão no endereço já validado: o hostname continua no Host/SNI, mas o DNS não é consultado de novo.
    const lookup: net.LookupFunction = (_host, options, cb) => {
      if ((options as { all?: boolean }).all) (cb as unknown as (e: null, a: ResolvedAddress[]) => void)(null, [pinned])
      else cb(null, pinned.address, pinned.family)
    }
    const req = mod.request(url, {
      method: 'GET',
      lookup,
      agent: false,
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; SecondBrainBot/1.0)',
        accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1',
        'accept-encoding': 'gzip, deflate, br',
      },
    })
    const timer = setTimeout(() => req.destroy(new SafeFetchError('TIMEOUT', 'O site demorou demais para responder')), remaining)
    const fail = (err: unknown) => {
      clearTimeout(timer)
      reject(err instanceof SafeFetchError ? err : new SafeFetchError('NETWORK', 'Erro ao acessar a URL'))
    }
    req.on('error', fail)
    req.on('response', (res) => {
      const status = res.statusCode ?? 0
      const contentType = String(res.headers['content-type'] ?? '')
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume()
        clearTimeout(timer)
        return resolve({ status, location: res.headers.location, contentType })
      }
      if (!readBody(contentType) || status < 200 || status >= 300) {
        res.resume()
        clearTimeout(timer)
        return resolve({ status, contentType })
      }
      const declared = Number(res.headers['content-length'])
      if (Number.isFinite(declared) && declared > maxBytes) {
        req.destroy()
        return fail(new SafeFetchError('TOO_LARGE', 'Página grande demais'))
      }
      const chunks: Buffer[] = []
      let total = 0
      const stream = decompress(res)
      stream.on('data', (c: Buffer) => {
        total += c.length
        if (total > maxBytes) {
          stream.destroy()
          req.destroy()
          fail(new SafeFetchError('TOO_LARGE', 'Página grande demais'))
          return
        }
        chunks.push(c)
      })
      stream.on('error', fail)
      stream.on('end', () => {
        clearTimeout(timer)
        resolve({ status, contentType, body: Buffer.concat(chunks) })
      })
    })
    req.end()
  })
}

/** Busca uma página pública com todas as proteções. Lança SafeFetchError (mensagens prontas para o usuário). */
export async function safeFetchText(rawUrl: string, options: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const o = { ...DEFAULTS, resolve: defaultResolve, isAllowedAddress: isPublicAddress, ...options }
  const deadline = Date.now() + o.timeoutMs
  const isAllowedType = (ct: string) => o.allowedContentTypes.some((t) => ct.toLowerCase().split(';')[0].trim() === t)

  let url = validateUrl(rawUrl, o.allowedPorts)
  for (let hop = 0; ; hop++) {
    const pinned = await resolveAllowed(url.hostname, o)
    const r = await requestOnce(url, pinned, deadline, o.maxBytes, isAllowedType)
    if (r.location) {
      if (hop >= o.maxRedirects) throw new SafeFetchError('TOO_MANY_REDIRECTS', 'Redirecionamentos demais')
      let next: string
      try {
        next = new URL(r.location, url).toString()
      } catch {
        throw new SafeFetchError('INVALID_URL', 'Redirecionamento inválido')
      }
      url = validateUrl(next, o.allowedPorts)
      continue
    }
    if (r.status < 200 || r.status >= 300) throw new SafeFetchError('HTTP', `O site respondeu ${r.status}`, r.status)
    if (!isAllowedType(r.contentType)) throw new SafeFetchError('CONTENT_TYPE', 'Esse endereço não é uma página de texto')
    const text = new TextDecoder(charsetOf(r.contentType)).decode(r.body ?? Buffer.alloc(0))
    return { url: url.toString(), status: r.status, contentType: r.contentType, text }
  }
}
