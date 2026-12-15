import { generateText } from 'ai'
import { createDeepSeekModel } from '@/lib/aiProviders'
import { getAiEnv } from '@/lib/aiSettings'

/**
 * Pede ao DeepSeek para extrair 3-5 topicos de um chunk de texto.
 * Retorna array de strings minúsculas.
 */
function topicsTimeoutMs(): number {
  const n = Number(process.env.TOPICS_TIMEOUT_MS)
  return Number.isInteger(n) && n > 0 ? n : 15_000
}

export async function generateTopics(text: string): Promise<string[]> {
  if (!text.trim()) return []
  const env = await getAiEnv()
  if (!env.DEEPSEEK_API_KEY) return []
  try {
    const { text: raw } = await generateText({
      model: createDeepSeekModel(env.DEEPSEEK_MODEL || 'deepseek-v4-flash', env.DEEPSEEK_API_KEY),
      prompt: `Extraia de 3 a 5 topicos principais deste texto. Retorne SOMENTE uma lista JSON de strings em portugues, sem explicacoes, sem markdown, sem codigo. Exemplo: ["machine learning","redes neurais","gradiente"]\n\nTexto:\n${text.slice(0, 800)}`,
      maxTokens: 100,
      // Tópicos são opcionais: sem resposta rápida, a importação segue sem eles.
      abortSignal: AbortSignal.timeout(topicsTimeoutMs()),
      maxRetries: 1,
    })
    const match = raw.match(/\[[\s\S]*?\]/)
    if (!match) return []
    const parsed = JSON.parse(match[0]) as unknown
    if (!Array.isArray(parsed)) return []
    return (parsed as unknown[])
      .filter((t): t is string => typeof t === 'string')
      .map((t) => t.toLowerCase().trim())
      .slice(0, 5)
  } catch {
    return []
  }
}
