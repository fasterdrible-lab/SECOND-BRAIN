export interface Fragment {
  id: string
  text: string
  source: string
  sourceType: 'text' | 'voice' | 'file' | 'url'
  embedding: number[]
  /** Modelo que gerou `embedding` (ex.: "ollama:embeddinggemma"). Ausente = legado OpenAI. */
  embeddingModel?: string
  createdAt: string
  topics: string[]
  similarity?: number
}

export interface KnowledgeBase {
  fragments: Fragment[]
  lastUpdated: string
}

export type FragmentWithoutEmbedding = Omit<Fragment, 'embedding'>
