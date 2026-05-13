import { generateText } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'

/**
 * Pede ao Claude para extrair 3-5 tópicos de um chunk de texto.
 * Retorna array de strings minúsculas.
 */
export async function generateTopics(text: string): Promise<string[]> {
  if (!text.trim()) return []
  try {
    const { text: raw } = await generateText({
      model: anthropic('claude-haiku-4-5'),
      prompt: `Extraia de 3 a 5 tópicos principais deste texto. Retorne SOMENTE uma lista JSON de strings em português, sem explicações, sem markdown, sem código. Exemplo: ["machine learning","redes neurais","gradiente"]\n\nTexto:\n${text.slice(0, 800)}`,
      maxTokens: 100,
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
