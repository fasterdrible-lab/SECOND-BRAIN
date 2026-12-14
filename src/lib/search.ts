import type { Fragment } from '@/types/knowledge'

export function cosineSimilarity(a: number[], b: number[]): number {
  // Vetores de tamanhos diferentes vêm de modelos diferentes: não são comparáveis.
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0

  let dot = 0
  let magA = 0
  let magB = 0

  const length = Math.min(a.length, b.length)
  for (let i = 0; i < length; i++) {
    dot += a[i] * b[i]
    magA += a[i] * a[i]
    magB += b[i] * b[i]
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB)
  return denom === 0 ? 0 : dot / denom
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function tokenize(value: string): string[] {
  return normalizeText(value).match(/[a-z0-9]+/g) ?? []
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

export function lexicalSearch(
  query: string,
  fragments: Fragment[],
  topK = 6,
): (Fragment & { similarity: number })[] {
  const queryTokens = new Set(tokenize(query).filter((token) => token.length > 1))

  if (queryTokens.size === 0) {
    return fragments
      .slice(-topK)
      .map((fragment) => ({ ...fragment, similarity: 0 }))
  }

  const ranked = fragments
    .map((fragment) => {
      const fragmentTokens = new Set(
        tokenize([fragment.source, fragment.text, ...(fragment.topics ?? [])].join(' ')),
      )

      let overlap = 0
      for (const token of queryTokens) {
        if (fragmentTokens.has(token)) overlap++
      }

      return {
        ...fragment,
        similarity: overlap / queryTokens.size,
      }
    })
    .filter((fragment) => fragment.similarity > 0)
    .sort((a, b) => b.similarity - a.similarity)

  if (ranked.length > 0) {
    return ranked.slice(0, topK)
  }

  return fragments
    .slice(-topK)
    .map((fragment) => ({ ...fragment, similarity: 0 }))
}

export function rankRelevantFragments(
  query: string,
  queryEmbedding: number[] | null,
  fragments: Fragment[],
  topK = 6,
): (Fragment & { similarity: number })[] {
  if (!queryEmbedding || queryEmbedding.length === 0) {
    return lexicalSearch(query, fragments, topK)
  }

  const ranked = new Map<string, Fragment & { similarity: number }>()

  for (const fragment of semanticSearch(queryEmbedding, fragments, topK)) {
    ranked.set(fragment.id, fragment)
  }

  for (const fragment of lexicalSearch(query, fragments, topK)) {
    const existing = ranked.get(fragment.id)
    if (!existing || fragment.similarity > existing.similarity) {
      ranked.set(fragment.id, fragment)
    }
  }

  return [...ranked.values()]
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK)
}
