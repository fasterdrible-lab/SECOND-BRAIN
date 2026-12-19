import { describe, expect, it } from 'vitest'
import { buildTopicGraph, filterTopicGraph, isGraphPeriod } from '@/lib/topicGraph'

const rows = [
  { topics: JSON.stringify(['rag', 'llm', 'embeddings']) },
  { topics: JSON.stringify(['rag', 'llm']) },
  { topics: JSON.stringify(['rag', 'vosk']) },
  { topics: JSON.stringify(['culinária', 'pão']) },
  { topics: 'json quebrado' },
  { topics: JSON.stringify(['rag', 'rag', '']) }, // repetido e vazio não viram ligação consigo mesmo
]
const g = buildTopicGraph(rows)
const link = (a: string, b: string) => g.links.find((l) => [l.source, l.target].sort().join() === [a, b].sort().join())

describe('grafo de tópicos', () => {
  it('conta tópicos e ligações; ignora JSON quebrado, vazios e repetidos', () => {
    expect(g.nodes.find((n) => n.id === 'rag')?.count).toBe(4)
    expect(link('rag', 'llm')?.value).toBe(2)
    expect(link('rag', 'vosk')?.value).toBe(1)
    expect(g.links.some((l) => l.source === l.target)).toBe(false)
    expect(g.nodes.some((n) => n.id === '')).toBe(false)
  })

  it('foco: só o tema e os temas ligados a ele', () => {
    const f = filterTopicGraph(g, { focus: 'vosk' })
    expect(f.nodes.map((n) => n.id).sort()).toEqual(['rag', 'vosk'])
    expect(f.links).toHaveLength(1)
  })

  it('só ligações fortes: tira as fracas e os tópicos que ficam soltos', () => {
    const f = filterTopicGraph(g, { strong: true })
    expect(f.links.map((l) => [l.source, l.target].sort().join())).toEqual(['llm,rag'])
    expect(f.nodes.map((n) => n.id).sort()).toEqual(['llm', 'rag'])
  })

  it('foco + fortes juntos; tema em foco sem ligação forte continua na tela', () => {
    expect(filterTopicGraph(g, { focus: 'vosk', strong: true }).nodes.map((n) => n.id)).toEqual(['vosk'])
  })

  it('aceita ligações já transformadas em objetos pelo desenho do grafo', () => {
    const desenhado = { nodes: g.nodes, links: g.links.map((l) => ({ ...l, source: { id: l.source }, target: { id: l.target } })) }
    expect(filterTopicGraph(desenhado as never, { focus: 'vosk' }).nodes).toHaveLength(2)
  })

  it('sem filtro devolve o mesmo grafo', () => {
    expect(filterTopicGraph(g, {})).toBe(g)
  })

  it('período válido só all, month e week', () => {
    for (const ok of ['all', 'month', 'week']) expect(isGraphPeriod(ok)).toBe(true)
    for (const ruim of ['toString', 'ano', '', null]) expect(isGraphPeriod(ruim)).toBe(false)
  })
})
