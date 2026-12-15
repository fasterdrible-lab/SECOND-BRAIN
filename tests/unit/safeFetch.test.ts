// Tarefa 1.4 — busca de URL sem SSRF. Servidor HTTP local de verdade; o "site público" é o próprio
// 127.0.0.1 liberado SÓ nestes testes (resolve/isAllowedAddress substituídos). Nada sai da máquina.
import http from 'node:http'
import zlib from 'node:zlib'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { isPublicAddress, safeFetchText, SafeFetchError, type SafeFetchOptions } from '@/lib/safeFetch'

let server: http.Server
let port = 0
let hits: string[] = []
const HTML = '<html><head><title>Página pública</title></head><body><p>Conteúdo com acentuação: ação, coração.</p></body></html>'

beforeAll(async () => {
  server = http.createServer((req, res) => {
    hits.push(req.url ?? '')
    const send = (status: number, headers: http.OutgoingHttpHeaders, body?: string | Buffer) => { res.writeHead(status, headers); res.end(body) }
    switch (req.url) {
      case '/ok': return send(200, { 'content-type': 'text/html; charset=utf-8' }, HTML)
      case '/latin1': return send(200, { 'content-type': 'text/html; charset=iso-8859-1' }, Buffer.from('<p>ação</p>', 'latin1'))
      case '/gzip': return send(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }, zlib.gzipSync(HTML))
      case '/redir-ok': return send(302, { location: '/ok' })
      case '/redir-meta': return send(302, { location: 'http://169.254.169.254/latest/meta-data/' })
      case '/redir-local': return send(301, { location: 'http://10.0.0.5/admin' })
      case '/redir-ftp': return send(302, { location: 'ftp://site.test/arquivo' })
      case '/redir-loop': return send(302, { location: '/redir-loop' })
      case '/big': return send(200, { 'content-type': 'text/html', 'content-length': String(6 * 1024 * 1024) }, Buffer.alloc(10))
      case '/stream': {
        res.writeHead(200, { 'content-type': 'text/html' })
        let n = 0
        const t = setInterval(() => { if (n++ > 50 || res.destroyed) { clearInterval(t); res.end() } else res.write('x'.repeat(1000)) }, 1)
        return
      }
      case '/bomb': return send(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }, zlib.gzipSync(Buffer.alloc(2_000_000, 'a')))
      case '/slow': return // nunca responde
      case '/pdf': return send(200, { 'content-type': 'application/pdf' }, '%PDF-1.4')
      case '/404': return send(404, { 'content-type': 'text/html' }, 'não achei')
      default: return send(500, {}, '')
    }
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  port = (server.address() as AddressInfo).port
})
afterAll(() => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()) }))

/** "site.test" → 127.0.0.1, liberado só aqui; todo o resto segue a política real. */
const local: SafeFetchOptions = {
  allowedPorts: [80, 443, 0],
  resolve: async (h) => (h === 'site.test' ? [{ address: '127.0.0.1', family: 4 }] : [{ address: '93.184.215.14', family: 4 }]),
  isAllowedAddress: (ip) => ip === '127.0.0.1' || isPublicAddress(ip),
}
const site = (path: string) => `http://site.test:${port}${path}`
const opts = (extra: SafeFetchOptions = {}): SafeFetchOptions => ({ ...local, allowedPorts: [80, 443, port], ...extra })
const code = (p: Promise<unknown>) => p.then(() => 'OK', (e) => (e instanceof SafeFetchError ? e.code : `OUTRO: ${e}`))

describe('isPublicAddress', () => {
  it.each(['8.8.8.8', '1.1.1.1', '93.184.215.14', '2606:4700:4700::1111', '2001:4860:4860::8888'])('%s é público', (ip) => {
    expect(isPublicAddress(ip)).toBe(true)
  })
  it.each([
    '127.0.0.1', '127.255.255.254', '10.0.0.1', '172.16.0.1', '172.20.0.1', '172.31.255.255', '192.168.1.1',
    '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '192.0.2.1', '198.18.0.1',
    '::1', '::', 'fe80::1', 'fc00::1', 'fd12:3456::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:7f00:1',
    '::ffff:169.254.169.254', '64:ff9b::a9fe:a9fe', '2002:7f00:1::', '2001:db8::1', 'não-é-ip',
  ])('%s é bloqueado', (ip) => {
    expect(isPublicAddress(ip)).toBe(false)
  })
})

describe('URL pública válida', () => {
  it('baixa HTML e respeita UTF-8', async () => {
    const r = await safeFetchText(site('/ok'), opts())
    expect(r.text).toBe(HTML)
    expect(r.status).toBe(200)
  })
  it('respeita charset latin1 e descomprime gzip', async () => {
    expect((await safeFetchText(site('/latin1'), opts())).text).toBe('<p>ação</p>')
    expect((await safeFetchText(site('/gzip'), opts())).text).toBe(HTML)
  })
  it('segue redirecionamento permitido e informa a URL final', async () => {
    const r = await safeFetchText(site('/redir-ok'), opts())
    expect(r.url).toBe(site('/ok'))
  })
})

describe('URL inválida', () => {
  it.each([
    ['nada disso', 'INVALID_URL'],
    ['ftp://site.test/arquivo', 'PROTOCOL'],
    ['file:///etc/passwd', 'PROTOCOL'],
    ['javascript:alert(1)', 'PROTOCOL'],
    ['http://usuario:senha@site.test/', 'CREDENTIALS'],
    ['http://exemplo.com:22/', 'PORT'],
    ['http://exemplo.com:3306/', 'PORT'],
  ])('%s → %s', async (url, expected) => {
    expect(await code(safeFetchText(url, local))).toBe(expected)
  })
})

describe('destino privado bloqueado (política real, sem conexão)', () => {
  it.each([
    'http://127.0.0.1/', 'http://localhost/', 'http://sub.localhost/', 'http://10.0.0.1/', 'http://172.20.0.1:80/',
    'http://192.168.0.1/', 'http://169.254.169.254/latest/meta-data/', 'http://metadata.google.internal/',
    'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'http://0x7f.1/', 'http://0177.0.0.1/',
    'http://0.0.0.0/', 'http://impressora.local/',
  ])('%s → BLOCKED_ADDRESS', async (url) => {
    const before = hits.length
    expect(await code(safeFetchText(url))).toBe('BLOCKED_ADDRESS')
    expect(hits.length).toBe(before)
  })
  it('nome que resolve para IP interno é bloqueado; nome com um IP público E um interno também', async () => {
    const interno = { resolve: async () => [{ address: '10.1.2.3', family: 4 }] }
    expect(await code(safeFetchText('http://parece-publico.example/', interno))).toBe('BLOCKED_ADDRESS')
    const misto = { resolve: async () => [{ address: '93.184.215.14', family: 4 }, { address: '127.0.0.1', family: 4 }] }
    expect(await code(safeFetchText('http://misto.example/', misto))).toBe('BLOCKED_ADDRESS')
  })
})

describe('redirecionamento proibido', () => {
  it('para metadados de nuvem, para loopback e para outro protocolo', async () => {
    expect(await code(safeFetchText(site('/redir-meta'), opts()))).toBe('BLOCKED_ADDRESS')
    const before = hits.length
    expect(await code(safeFetchText(site('/redir-local'), opts()))).toBe('BLOCKED_ADDRESS')
    expect(hits.slice(before)).toEqual(['/redir-local']) // o primeiro salto aconteceu; o destino interno, não
    expect(await code(safeFetchText(site('/redir-ftp'), opts()))).toBe('PROTOCOL')
  })
  it('redirecionamentos em excesso', async () => {
    expect(await code(safeFetchText(site('/redir-loop'), opts()))).toBe('TOO_MANY_REDIRECTS')
  })
})

describe('resposta excessivamente grande', () => {
  it('Content-Length acima do limite é recusado antes de baixar', async () => {
    expect(await code(safeFetchText(site('/big'), opts()))).toBe('TOO_LARGE')
  })
  it('sem Content-Length: corta ao passar do limite', async () => {
    expect(await code(safeFetchText(site('/stream'), opts({ maxBytes: 10_000 })))).toBe('TOO_LARGE')
  })
  it('bomba de compressão: o limite vale para o conteúdo descomprimido', async () => {
    expect(await code(safeFetchText(site('/bomb'), opts({ maxBytes: 100_000 })))).toBe('TOO_LARGE')
  })
})

describe('timeout, DNS e outros', () => {
  it('servidor que não responde → TIMEOUT dentro do prazo', async () => {
    const t0 = Date.now()
    expect(await code(safeFetchText(site('/slow'), opts({ timeoutMs: 300 })))).toBe('TIMEOUT')
    expect(Date.now() - t0).toBeLessThan(2000)
  })
  it('erro de DNS (resolver falha ou nome inexistente de verdade)', async () => {
    expect(await code(safeFetchText('http://qualquer.example/', { resolve: async () => { throw new Error('ENOTFOUND') } }))).toBe('DNS')
    expect(await code(safeFetchText('http://nao-existe.invalid/'))).toBe('DNS')
  })
  it('conteúdo que não é texto → CONTENT_TYPE; 404 → HTTP', async () => {
    expect(await code(safeFetchText(site('/pdf'), opts()))).toBe('CONTENT_TYPE')
    expect(await code(safeFetchText(site('/404'), opts()))).toBe('HTTP')
  })
})
