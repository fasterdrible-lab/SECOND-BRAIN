import { embed, embedMany } from 'ai'
import { openai } from '@ai-sdk/openai'

const EMBEDDING_MODEL = openai.embedding('text-embedding-3-small')

export async function embedText(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: EMBEDDING_MODEL,
    value: text,
  })
  return embedding
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return []
  const { embeddings } = await embedMany({
    model: EMBEDDING_MODEL,
    values: texts,
  })
  return embeddings
}
