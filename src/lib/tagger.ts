import { generateText } from 'ai'
import { AI_PROVIDERS, getDefaultProviderId, type AiProviderId } from '@/lib/aiProviders'
import { getAiEnv } from '@/lib/aiSettings'
import { logError } from '@/lib/safeLog'

/**
 * Extrai de 3 a 5 tópicos de um trecho (usados no Grafo, no Diário e na Revisão).
 * Tenta a IA principal e, se ela falhar, as outras configuradas. Tópicos são opcionais: sem nenhuma
 * resposta, a importação segue sem eles, mas cada falha fica registrada no log (antes sumia calada).
 */
function topicsTimeoutMs(): number {
  const n = Number(process.env.TOPICS_TIMEOUT_MS)
  return Number.isInteger(n) && n > 0 ? n : 15_000
}

// Modelos que "pensam" antes de responder (ex.: deepseek-v4-flash) gastam parte do limite no raciocínio:
// com 100 a resposta vinha vazia (defeito visto em produção, 2026-12-19). 800 cabe raciocínio e lista.
const MAX_TOKENS = 800

/** Lê a lista JSON da resposta. null se não houver lista válida. */
export function parseTopics(raw: string): string[] | null {
  const match = raw.match(/\[[\s\S]*?\]/)
  if (!match) return null
  try {
    const parsed = JSON.parse(match[0]) as unknown
    if (!Array.isArray(parsed)) return null
    const topics = [...new Set(parsed
      .filter((t): t is string => typeof t === 'string')
      .map((t) => t.toLowerCase().trim())
      .filter(Boolean))].slice(0, 5)
    return topics.length ? topics : null
  } catch { return null }
}

export async function generateTopics(text: string): Promise<string[]> {
  if (!text.trim()) return []
  const env = await getAiEnv()
  const first = getDefaultProviderId(env)
  const order = [first, ...AI_PROVIDERS.map((p) => p.id).filter((id) => id !== first)] as AiProviderId[]
  const providers = order.map((id) => AI_PROVIDERS.find((p) => p.id === id)!).filter((p) => env[p.envKey])

  for (const p of providers) {
    try {
      const { text: raw, finishReason } = await generateText({
        model: p.createModel(env[p.modelEnvKey] || p.defaultModel, env[p.envKey]),
        prompt: `Extraia de 3 a 5 topicos principais deste texto. Retorne SOMENTE uma lista JSON de strings em portugues, sem explicacoes, sem markdown, sem codigo. Exemplo: ["machine learning","redes neurais","gradiente"]\n\nTexto:\n${text.slice(0, 800)}`,
        maxTokens: MAX_TOKENS,
        abortSignal: AbortSignal.timeout(topicsTimeoutMs()),
        maxRetries: 1,
      })
      const topics = parseTopics(raw)
      if (topics) return topics
      logError('tagger', new Error(`${p.label} respondeu sem lista de tópicos (fim: ${finishReason}, ${raw.length} caracteres)`))
    } catch (err) {
      logError('tagger', err, `${p.label}:`)
    }
  }
  return []
}
