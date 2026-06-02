const windows = new Map<string, number[]>()

/**
 * Sliding-window rate limiter (in-memory).
 * Returns true if the request is allowed, false if it exceeds the limit.
 */
export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now()
  const timestamps = (windows.get(key) ?? []).filter((t) => t > now - windowMs)

  if (timestamps.length >= maxRequests) return false

  timestamps.push(now)
  windows.set(key, timestamps)
  return true
}

export function rateLimitResponse() {
  return Response.json(
    { error: 'Muitas requisições. Aguarde antes de tentar novamente.' },
    {
      status: 429,
      headers: { 'Retry-After': '60' },
    }
  )
}
