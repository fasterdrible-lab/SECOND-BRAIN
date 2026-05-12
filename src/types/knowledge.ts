export interface Fragment {
  id: string
  text: string
  source: string
  sourceType: 'text' | 'voice' | 'file' | 'url'
  embedding: number[]
  createdAt: string
  topics: string[]
  similarity?: number
}

export interface KnowledgeBase {
  fragments: Fragment[]
  lastUpdated: string
}

export type FragmentWithoutEmbedding = Omit<Fragment, 'embedding'>
