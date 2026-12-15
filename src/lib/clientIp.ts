import { BlockList, isIP } from 'node:net'

// IP real do visitante (Tarefa 1.7). Caminho em produção: visitante → Cloudflare → nginx → app.
// O nginx sobrescreve X-Real-IP com quem conectou nele (não dá para forjar). Quando esse IP é do
// Cloudflare, o visitante real vem em CF-Connecting-IP. Se a conexão NÃO veio do Cloudflare
// (alguém indo direto no IP do servidor), CF-Connecting-IP é ignorado, porque seria forjável.
// Faixas oficiais: https://www.cloudflare.com/ips-v4 e /ips-v6 (conferidas em 2026-12-15).
const CLOUDFLARE_V4 = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18',
  '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17',
  '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
]
const CLOUDFLARE_V6 = [
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32',
  '2a06:98c0::/29', '2c0f:f248::/32',
]

const cloudflare = new BlockList()
for (const c of CLOUDFLARE_V4) { const [n, p] = c.split('/'); cloudflare.addSubnet(n, Number(p), 'ipv4') }
for (const c of CLOUDFLARE_V6) { const [n, p] = c.split('/'); cloudflare.addSubnet(n, Number(p), 'ipv6') }

function clean(value: string | null | undefined): string | null {
  const v = value?.split(',')[0]?.trim()
  return v && isIP(v) ? v : null
}

export function isCloudflareIp(ip: string): boolean {
  const kind = isIP(ip)
  if (kind === 4) return cloudflare.check(ip, 'ipv4')
  if (kind === 6) return cloudflare.check(ip, 'ipv6')
  return false
}

/** IP do visitante, ou 'desconhecido' (ex.: chamada local sem proxy na frente). */
export function clientIp(headers: Headers): string {
  const peer = clean(headers.get('x-real-ip'))
  if (peer) {
    if (isCloudflareIp(peer)) return clean(headers.get('cf-connecting-ip')) ?? peer
    return peer
  }
  return 'desconhecido'
}
