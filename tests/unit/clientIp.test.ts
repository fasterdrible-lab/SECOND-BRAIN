// Tarefa 1.7 — IP do visitante atrás de Cloudflare + nginx, sem aceitar cabeçalho forjado.
import { describe, expect, it } from 'vitest'
import { clientIp, isCloudflareIp } from '@/lib/clientIp'

const h = (o: Record<string, string>) => new Headers(o)

describe('clientIp', () => {
  it('conexão vinda do Cloudflare: usa CF-Connecting-IP', () => {
    expect(clientIp(h({ 'x-real-ip': '172.70.1.2', 'cf-connecting-ip': '200.162.10.20' }))).toBe('200.162.10.20')
    expect(clientIp(h({ 'x-real-ip': '2606:4700::1', 'cf-connecting-ip': '2804:14c::5' }))).toBe('2804:14c::5')
  })
  it('conexão direta (sem Cloudflare): CF-Connecting-IP forjado é ignorado', () => {
    expect(clientIp(h({ 'x-real-ip': '203.0.113.9', 'cf-connecting-ip': '1.2.3.4' }))).toBe('203.0.113.9')
  })
  it('Cloudflare sem CF-Connecting-IP válido: fica com o IP do Cloudflare', () => {
    expect(clientIp(h({ 'x-real-ip': '104.16.0.1', 'cf-connecting-ip': 'lixo' }))).toBe('104.16.0.1')
    expect(clientIp(h({ 'x-real-ip': '104.16.0.1' }))).toBe('104.16.0.1')
  })
  it('sem X-Real-IP (sem nginx na frente): desconhecido; X-Forwarded-For não é confiado', () => {
    expect(clientIp(h({ 'x-forwarded-for': '1.2.3.4' }))).toBe('desconhecido')
    expect(clientIp(h({ 'cf-connecting-ip': '1.2.3.4' }))).toBe('desconhecido')
    expect(clientIp(h({ 'x-real-ip': 'não-é-ip' }))).toBe('desconhecido')
  })
})

describe('faixas do Cloudflare', () => {
  it.each([
    ['173.245.48.1', true], ['162.159.255.255', true], ['104.23.255.1', true], ['172.71.0.1', true],
    ['2a06:98c7::1', true], ['8.8.8.8', false], ['172.20.0.1', false], ['200.162.10.20', false], ['::1', false],
  ])('%s → %s', (ip, esperado) => expect(isCloudflareIp(ip)).toBe(esperado))
})
