import { describe, expect, it } from 'vitest'
import { getDefaultProviderId, getProviderStatuses, resolveChatProvider } from '@/lib/aiProviders'

const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv

describe('aiProviders', () => {
  it('marca como configurado só o provedor com chave', () => {
    const s = getProviderStatuses(env({ OPENAI_API_KEY: 'x' }))
    expect(s.find((p) => p.id === 'openai')?.configured).toBe(true)
    expect(s.find((p) => p.id === 'deepseek')?.configured).toBe(false)
  })

  it('usa o único provedor configurado', () => {
    expect(getDefaultProviderId(env({ OPENAI_API_KEY: 'x' }))).toBe('openai')
  })

  it('devolve 503 quando o provedor pedido não tem chave, sem expor segredos', () => {
    const r = resolveChatProvider('deepseek', env({ OPENAI_API_KEY: 'x' }))
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.statusCode).toBe(503)
      expect(r.error).not.toContain('x')
    }
  })

  // BUG B5: o laço de prioridade roda antes da preferência, então AI_CHAT_PROVIDER é ignorado.
  it.fails('B5: respeita AI_CHAT_PROVIDER quando os dois estão configurados', () => {
    expect(getDefaultProviderId(env({ OPENAI_API_KEY: 'x', DEEPSEEK_API_KEY: 'y', AI_CHAT_PROVIDER: 'openai' }))).toBe('openai')
  })
})
