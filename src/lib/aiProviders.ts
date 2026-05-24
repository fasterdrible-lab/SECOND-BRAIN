import { createOpenAI, openai } from '@ai-sdk/openai'

function createDeepseekProvider() {
  return createOpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseURL: 'https://api.deepseek.com',
    compatibility: 'compatible',
    name: 'deepseek',
  })
}

export function createDeepSeekModel(model: string) {
  return createDeepseekProvider().chat(model)
}

export const AI_PROVIDERS = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    envKey: 'DEEPSEEK_API_KEY',
    modelEnvKey: 'DEEPSEEK_MODEL',
    defaultModel: 'deepseek-v4-flash',
    createModel: (model: string) => createDeepSeekModel(model),
  },
  {
    id: 'openai',
    label: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    modelEnvKey: 'OPENAI_MODEL',
    defaultModel: 'gpt-4o-mini',
    createModel: (model: string) => openai(model),
  },
] as const

export type AiProviderId = (typeof AI_PROVIDERS)[number]['id']
const DEFAULT_PROVIDER_PRIORITY: AiProviderId[] = ['deepseek', 'openai']

type Env = NodeJS.ProcessEnv

export function isAiProviderId(value: unknown): value is AiProviderId {
  return typeof value === 'string' && AI_PROVIDERS.some((provider) => provider.id === value)
}

function getProviderConfig(providerId: AiProviderId) {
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
  const preferred = env.AI_CHAT_PROVIDER

  for (const providerId of DEFAULT_PROVIDER_PRIORITY) {
    const providerConfig = getProviderConfig(providerId)
    if (providerConfig && env[providerConfig.envKey]) {
      return providerId
    }
  }

  if (isAiProviderId(preferred)) {
    const preferredConfig = getProviderConfig(preferred)
    if (preferredConfig && env[preferredConfig.envKey]) {
      return preferred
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

  if (!env[provider.envKey]) {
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
    model: provider.createModel(model),
  }
}
