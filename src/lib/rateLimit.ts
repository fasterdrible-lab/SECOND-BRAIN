import { NextResponse } from 'next/server'

// Limite de requisições em memória, por janela deslizante (Tarefa 1.7).
// Avaliação de limite distribuído: em produção o app roda em UM processo PM2 (fork), então a
// memória do processo é a fonte única. Se um dia rodar em cluster ou em mais de um servidor,
// estes contadores precisam ir para um armazenamento comum (MySQL/Redis). Um reinício zera os
// contadores de curto prazo; as cotas diárias (usageQuota.ts) ficam no banco e não zeram.

interface Bucket { hits: number[]; windowMs: number }

const buckets = new Map<string, Bucket>()
const MAX_KEYS = 50_000
const TRIM_TO = Math.floor(MAX_KEYS * 0.9)
let calls = 0

function live(key: string, windowMs: number, now: number): number[] {
  const b = buckets.get(key)
  if (!b) return []
  const hits = b.hits.filter((t) => t > now - windowMs)
  if (hits.length === 0) buckets.delete(key)
  else b.hits = hits
  return hits
}

/** Remove chaves vencidas para a memória não crescer sem fim (IPs e e-mails aleatórios). */
function sweep(now: number) {
  for (const [key, b] of buckets) {
    if (!b.hits.some((t) => t > now - b.windowMs)) buckets.delete(key)
  }
  // Sob ataque com chaves sempre novas: descarta as mais antigas até 90% do teto. A folga evita
  // varrer o mapa inteiro a cada requisição (o que deixaria o servidor lento sob ataque).
  if (buckets.size >= MAX_KEYS) {
    let excess = buckets.size - TRIM_TO
    for (const key of buckets.keys()) {
      if (excess-- <= 0) break
      buckets.delete(key)
    }
  }
}

function maybeSweep(now: number) {
  if (++calls % 500 === 0 || buckets.size >= MAX_KEYS) sweep(now)
}

/** Conta a requisição e diz se ela está dentro do limite. */
export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now()
  maybeSweep(now)
  const hits = live(key, windowMs, now)
  if (hits.length >= maxRequests) return false
  hits.push(now)
  buckets.set(key, { hits, windowMs })
  return true
}

/** Diz se ainda cabe mais uma, sem contar (para contar só as falhas, como no login). */
export function isRateLimited(key: string, maxRequests: number, windowMs: number): boolean {
  return live(key, windowMs, Date.now()).length >= maxRequests
}

/** Registra uma ocorrência (ex.: senha errada). */
export function recordHit(key: string, windowMs: number): void {
  const now = Date.now()
  maybeSweep(now)
  const hits = live(key, windowMs, now)
  hits.push(now)
  buckets.set(key, { hits, windowMs })
}

export function resetRateLimit(key: string): void {
  buckets.delete(key)
}

/** Segundos até a próxima requisição caber na janela (mínimo 1). */
export function retryAfterSeconds(key: string, maxRequests: number, windowMs: number): number {
  const now = Date.now()
  const hits = live(key, windowMs, now)
  if (hits.length < maxRequests) return 1
  const oldestThatMatters = hits[hits.length - maxRequests]
  return Math.max(1, Math.ceil((oldestThatMatters + windowMs - now) / 1000))
}

export function rateLimitResponse(retryAfter = 60, message = 'Muitas requisições. Aguarde antes de tentar novamente.') {
  return NextResponse.json(
    { error: message },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } },
  )
}

/** Atalho: conta e, se passou do limite, devolve a resposta 429 pronta. */
export function limitOrNull(key: string, maxRequests: number, windowMs: number, message?: string): NextResponse | null {
  if (checkRateLimit(key, maxRequests, windowMs)) return null
  return rateLimitResponse(retryAfterSeconds(key, maxRequests, windowMs), message)
}

/** Só para testes. */
export function _resetAllRateLimits(): void {
  buckets.clear()
  calls = 0
}
export function _rateLimitKeyCount(): number {
  return buckets.size
}
