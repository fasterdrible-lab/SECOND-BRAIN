import { createOpenAI } from '@ai-sdk/openai'

// As funções aceitam um "env" para que a configuração efetiva (variáveis de
// ambiente + chaves salvas pelo admin, ver aiSettings.ts) seja passada pelo chamador.
type Env = Record<string, string | undefined>

export function createDeepSeekModel(model: string, apiKey: string | undefined = process.env.DEEPSEEK_API_KEY) {
  return createOpenAI({
    apiKey,
    baseURL: 'https://api.deepseek.com',
    compatibility: 'compatible',
    name: 'deepseek',
  }).chat(model)
}

export function createOpenAiModel(model: string, apiKey: string | undefined = process.env.OPENAI_API_KEY) {
  return createOpenAI({ apiKey, compatibility: 'strict' })(model)
}

export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1'

export function createGroqModel(model: string, apiKey: string | undefined = process.env.GROQ_API_KEY) {
  return createOpenAI({
    apiKey,
    baseURL: GROQ_BASE_URL,
    compatibility: 'compatible',
    name: 'groq',
  }).chat(model)
}

export const AI_PROVIDERS = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    envKey: 'DEEPSEEK_API_KEY',
    modelEnvKey: 'DEEPSEEK_MODEL',
    defaultModel: 'deepseek-v4-flash',
    // Lista de modelos: valida a chave sem gastar tokens.
    keyCheckUrl: 'https://api.deepseek.com/models',
    createModel: (model: string, apiKey?: string) => createDeepSeekModel(model, apiKey),
  },
  {
    id: 'openai',
    label: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    modelEnvKey: 'OPENAI_MODEL',
    defaultModel: 'gpt-4o-mini',
    keyCheckUrl: 'https://api.openai.com/v1/models',
    createModel: (model: string, apiKey?: string) => createOpenAiModel(model, apiKey),
  },
  {
    // Também transcreve áudio (Whisper na Groq), mais barato e rápido que o da OpenAI.
    id: 'groq',
    label: 'Groq',
    envKey: 'GROQ_API_KEY',
    modelEnvKey: 'GROQ_MODEL',
    defaultModel: 'openai/gpt-oss-120b',
    keyCheckUrl: `${GROQ_BASE_URL}/models`,
    createModel: (model: string, apiKey?: string) => createGroqModel(model, apiKey),
  },
] as const

export type AiProviderId = (typeof AI_PROVIDERS)[number]['id']
const DEFAULT_PROVIDER_PRIORITY: AiProviderId[] = ['deepseek', 'openai', 'groq']

export function isAiProviderId(value: unknown): value is AiProviderId {
  return typeof value === 'string' && AI_PROVIDERS.some((provider) => provider.id === value)
}

export function getProviderConfig(providerId: AiProviderId) {
  return AI_PROVIDERS.find((provider) => provider.id === providerId)
}

export function getProviderStatuses(env: Env = process.env) {
  return AI_PROVIDERS.map((provider) => ({
    id: provider.id,
    label: provider.label,
    model: env[provider.modelEnvKey] || provider.defaultModel,
    configured: Boolean(env[provider.envKey]),
  }))
}

export function getDefaultProviderId(env: Env = process.env): AiProviderId {
  // A preferência (AI_CHAT_PROVIDER ou a escolha do admin) vem primeiro, se tiver chave.
  const preferred = env.AI_CHAT_PROVIDER
  if (isAiProviderId(preferred)) {
    const preferredConfig = getProviderConfig(preferred)
    if (preferredConfig && env[preferredConfig.envKey]) {
      return preferred
    }
  }

  for (const providerId of DEFAULT_PROVIDER_PRIORITY) {
    const providerConfig = getProviderConfig(providerId)
    if (providerConfig && env[providerConfig.envKey]) {
      return providerId
    }
  }

  return getProviderStatuses(env).find((provider) => provider.configured)?.id ?? AI_PROVIDERS[0].id
}

export function getNextConfiguredProviderId(
  currentProviderId: AiProviderId,
  env: Env = process.env,
): AiProviderId | null {
  const configured = getProviderStatuses(env).filter((provider) => provider.configured)
  if (configured.length < 2) return null

  const currentIndex = configured.findIndex((provider) => provider.id === currentProviderId)
  return configured[(currentIndex + 1) % configured.length].id
}

export function resolveChatProvider(preferredProvider: unknown, env: Env = process.env) {
  const providerId = isAiProviderId(preferredProvider) ? preferredProvider : getDefaultProviderId(env)
  const provider = getProviderConfig(providerId)

  if (!provider) {
    return {
      ok: false as const,
      providerId,
      statusCode: 400,
      error: 'Provedor de IA desconhecido.',
    }
  }

  const model = env[provider.modelEnvKey] || provider.defaultModel
  const apiKey = env[provider.envKey]

  if (!apiKey) {
    return {
      ok: false as const,
      providerId,
      statusCode: 503,
      error: `${provider.label} nao esta configurado no servidor.`,
    }
  }

  return {
    ok: true as const,
    providerId,
    label: provider.label,
    modelName: model,
    model: provider.createModel(model, apiKey),
  }
}
