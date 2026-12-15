// Tarefa 1.7 — limitador em memória: dentro do limite, excesso, janela deslizante, Retry-After e
// memória limitada.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  _rateLimitKeyCount, _resetAllRateLimits, checkRateLimit, isRateLimited, limitOrNull, recordHit,
  resetRateLimit, retryAfterSeconds,
} from '@/lib/rateLimit'

beforeEach(() => { _resetAllRateLimits(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T12:00:00Z')) })
afterEach(() => vi.useRealTimers())

describe('checkRateLimit', () => {
  it('dentro do limite passa; o excesso é recusado', () => {
    for (let i = 0; i < 3; i++) expect(checkRateLimit('k', 3, 60_000)).toBe(true)
    expect(checkRateLimit('k', 3, 60_000)).toBe(false)
    expect(checkRateLimit('outra', 3, 60_000)).toBe(true) // chaves independentes
  })

  it('janela deslizante: libera conforme as antigas vencem', () => {
    checkRateLimit('k', 2, 60_000)
    vi.advanceTimersByTime(30_000)
    checkRateLimit('k', 2, 60_000)
    expect(checkRateLimit('k', 2, 60_000)).toBe(false)
    vi.advanceTimersByTime(30_001) // a primeira venceu
    expect(checkRateLimit('k', 2, 60_000)).toBe(true)
    expect(checkRateLimit('k', 2, 60_000)).toBe(false)
  })

  it('recusa não consome: quem espera o Retry-After consegue', () => {
    checkRateLimit('k', 1, 60_000)
    for (let i = 0; i < 5; i++) expect(checkRateLimit('k', 1, 60_000)).toBe(false)
    vi.advanceTimersByTime(60_001)
    expect(checkRateLimit('k', 1, 60_000)).toBe(true)
  })
})

describe('Retry-After', () => {
  it('informa quanto falta para a vaga abrir', () => {
    checkRateLimit('k', 2, 60_000)
    vi.advanceTimersByTime(20_000)
    checkRateLimit('k', 2, 60_000)
    expect(retryAfterSeconds('k', 2, 60_000)).toBe(40)
    const res = limitOrNull('k', 2, 60_000)!
    expect(res.status).toBe(429)
    expect(res.headers.get('Retry-After')).toBe('40')
  })
  it('limitOrNull devolve null dentro do limite', () => {
    expect(limitOrNull('k', 1, 60_000)).toBeNull()
  })
})

describe('contar só as falhas (login)', () => {
  it('isRateLimited não conta; recordHit conta; reset zera', () => {
    for (let i = 0; i < 10; i++) expect(isRateLimited('f', 3, 60_000)).toBe(false)
    recordHit('f', 60_000); recordHit('f', 60_000)
    expect(isRateLimited('f', 3, 60_000)).toBe(false)
    recordHit('f', 60_000)
    expect(isRateLimited('f', 3, 60_000)).toBe(true)
    resetRateLimit('f')
    expect(isRateLimited('f', 3, 60_000)).toBe(false)
  })
})

describe('memória', () => {
  it('chaves vencidas são removidas', () => {
    for (let i = 0; i < 1000; i++) checkRateLimit(`ip:${i}`, 5, 60_000)
    expect(_rateLimitKeyCount()).toBe(1000)
    vi.advanceTimersByTime(61_000)
    for (let i = 0; i < 500; i++) checkRateLimit('viva', 10_000, 60_000)
    expect(_rateLimitKeyCount()).toBe(1)
  })
  it('sob ataque com chaves sempre novas, o total fica no teto', () => {
    for (let i = 0; i < 60_000; i++) checkRateLimit(`ataque:${i}`, 5, 60 * 60_000)
    expect(_rateLimitKeyCount()).toBeLessThanOrEqual(50_000)
  })
})
