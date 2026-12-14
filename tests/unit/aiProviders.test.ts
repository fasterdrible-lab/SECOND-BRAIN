import { describe, expect, it } from 'vitest'
import { getDefaultProviderId, getProviderConfig, getProviderStatuses, resolveChatProvider } from '@/lib/aiProviders'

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

  // B5 (corrigido): a preferência vem antes da prioridade fixa.
  it('B5: respeita AI_CHAT_PROVIDER quando os dois estão configurados', () => {
    expect(getDefaultProviderId(env({ OPENAI_API_KEY: 'x', DEEPSEEK_API_KEY: 'y', AI_CHAT_PROVIDER: 'openai' }))).toBe('openai')
  })

  it('ignora AI_CHAT_PROVIDER quando o preferido não tem chave', () => {
    expect(getDefaultProviderId(env({ OPENAI_API_KEY: 'x', AI_CHAT_PROVIDER: 'deepseek' }))).toBe('openai')
  })

  it('usa a chave do env recebido (não a do process.env) ao criar o modelo', () => {
    const r = resolveChatProvider('openai', env({ OPENAI_API_KEY: 'chave-do-env-passado', OPENAI_MODEL: 'modelo-x' }))
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.modelName).toBe('modelo-x')
  })

  it('Groq: entra por último na ordem automática e pode ser o preferido', () => {
    expect(getDefaultProviderId(env({ GROQ_API_KEY: 'g' }))).toBe('groq')
    expect(getDefaultProviderId(env({ GROQ_API_KEY: 'g', OPENAI_API_KEY: 'o' }))).toBe('openai')
    expect(getDefaultProviderId(env({ GROQ_API_KEY: 'g', DEEPSEEK_API_KEY: 'd', AI_CHAT_PROVIDER: 'groq' }))).toBe('groq')
    const r = resolveChatProvider('groq', env({ GROQ_API_KEY: 'g' }))
    expect(r.ok && r.modelName).toBe('openai/gpt-oss-120b')
    expect(getProviderConfig('groq')?.keyCheckUrl).toBe('https://api.groq.com/openai/v1/models')
  })
})
