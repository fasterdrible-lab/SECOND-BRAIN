// Grafo de tópicos (tela Grafo). Funções puras: usadas pela rota /api/vault/graph e pela tela (filtros).
export type GraphNode = { id: string; label: string; count: number }
export type GraphLink = { source: string; target: string; value: number }
export type TopicGraphData = { nodes: GraphNode[]; links: GraphLink[] }

/** Conta tópicos e pares de tópicos que aparecem no mesmo fragmento. `topics` vem do banco (JSON). */
export function buildTopicGraph(rows: { topics: unknown }[]): TopicGraphData {
  const topicCount = new Map<string, number>()
  const coCount = new Map<string, number>()
  for (const row of rows) {
    let topics: string[] = []
    try { topics = typeof row.topics === 'string' ? JSON.parse(row.topics) : Array.isArray(row.topics) ? row.topics : [] } catch { continue }
    topics = [...new Set(topics.filter((t): t is string => typeof t === 'string' && !!t.trim()))]
    for (const t of topics) topicCount.set(t, (topicCount.get(t) ?? 0) + 1)
    for (let i = 0; i < topics.length; i++) {
      for (let j = i + 1; j < topics.length; j++) {
        const key = [topics[i], topics[j]].sort().join('|||')
        coCount.set(key, (coCount.get(key) ?? 0) + 1)
      }
    }
  }
  return {
    nodes: [...topicCount].map(([id, count]) => ({ id, label: id, count })),
    links: [...coCount].map(([key, value]) => { const [source, target] = key.split('|||'); return { source, target, value } }),
  }
}

/** Ligação "forte": os dois tópicos aparecem juntos em 2 ou mais fragmentos. */
export const STRONG_LINK = 2

/**
 * Filtros da tela: `focus` mostra só o tema e os temas ligados a ele; `strong` só ligações fortes.
 * Com `strong`, tópicos que ficam sem nenhuma ligação saem (exceto o tema em foco).
 */
export function filterTopicGraph(data: TopicGraphData, op: { focus?: string | null; strong?: boolean }): TopicGraphData {
  const id = (e: string | { id: string }) => typeof e === 'string' ? e : e.id
  let links = data.links
  if (op.strong) links = links.filter((l) => l.value >= STRONG_LINK)
  if (op.focus) links = links.filter((l) => id(l.source) === op.focus || id(l.target) === op.focus)
  if (!op.strong && !op.focus) return data
  const keep = new Set(links.flatMap((l) => [id(l.source), id(l.target)]))
  if (op.focus) keep.add(op.focus)
  return { nodes: data.nodes.filter((n) => keep.has(n.id)), links }
}

/** Períodos do filtro: dias para trás a partir de agora (null = tudo). */
export const GRAPH_PERIODS = { all: null, month: 30, week: 7 } as const
export type GraphPeriod = keyof typeof GRAPH_PERIODS
export const isGraphPeriod = (v: unknown): v is GraphPeriod => typeof v === 'string' && Object.hasOwn(GRAPH_PERIODS, v)
