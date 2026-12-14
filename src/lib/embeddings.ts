import { embed, embedMany } from 'ai'
import { createOpenAI } from '@ai-sdk/openai'
import { getAiEnv } from './aiSettings'

const EMBEDDING_MODEL_ID = 'text-embedding-3-small'

// A chave vem da configuração efetiva (admin > env), lida a cada chamada (com cache curto).
async function embeddingModel() {
  const { OPENAI_API_KEY } = await getAiEnv()
  return createOpenAI({ apiKey: OPENAI_API_KEY, compatibility: 'strict' }).embedding(EMBEDDING_MODEL_ID)
}

export async function embedText(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: await embeddingModel(),
    value: text,
  })
  return embedding
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return []
  const { embeddings } = await embedMany({
    model: await embeddingModel(),
    values: texts,
  })
  return embeddings
}

export async function embedTextOrNull(text: string): Promise<number[] | null> {
  try {
    return await embedText(text)
  } catch {
    return null
  }
}

export async function embedTextsOrEmpty(texts: string[]): Promise<number[][]> {
  try {
    return await embedTexts(texts)
  } catch {
    return texts.map(() => [])
  }
}
