export type AiProviderId = 'deepseek' | 'openai' | 'groq'
export type AiProviderOption = { id: AiProviderId; label: string; model: string; configured: boolean }
export type CurrentUser = { id: string; name: string; email: string; plan: string; role: string; status: string; createdAt: string }
export type AnswerSource = { id: string; source: string; sourceType: string; createdAt: string; excerpt: string }
export type Conversation = { id: string; question: string; answer: string; createdAt: string; rating?: 1 | -1 | null; favorite?: boolean; sources?: AnswerSource[] | null }
export type Fragment = { id: string; text: string; source: string; sourceType: string; createdAt: string; topics?: string[]; state?: string | null; favorite?: boolean }
/** Dado carregado do servidor: o erro nunca é confundido com "vazio". */
export type Loaded<V> = { data: V | null; error: string | null }
