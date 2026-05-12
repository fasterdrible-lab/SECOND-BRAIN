import type { Fragment } from '@/types/knowledge'

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0
  let magA = 0
  let magB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    magA += a[i] * a[i]
    magB += b[i] * b[i]
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB)
  return denom === 0 ? 0 : dot / denom
}

export function semanticSearch(
  queryEmbedding: number[],
  fragments: Fragment[],
  topK = 6,
  minScore = 0.3,
): (Fragment & { similarity: number })[] {
  return fragments
    .map((f) => ({ ...f, similarity: cosineSimilarity(queryEmbedding, f.embedding) }))
    .filter((f) => f.similarity >= minScore)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK)
}
