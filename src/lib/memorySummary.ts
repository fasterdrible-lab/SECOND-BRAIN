// Resumo da memória, atividade recente e sugestões da tela Perguntar (Tarefa 2.5).
// Tudo é calculado a partir do que o usuário realmente guardou; sem dados, sem número.

export type FragmentLite = { id: string; text: string; source: string; sourceType: string; createdAt: string; topics?: string[] }
export type ConversationLite = { id: string; question: string; createdAt: string }

export type TopicCount = { name: string; count: number }
export type MemorySummary = { fragments: number; sources: number; topics: TopicCount[] }

const key = (s: string) => s.trim().toLocaleLowerCase('pt-BR')

export function summarizeMemory(fragments: FragmentLite[]): MemorySummary {
  const sources = new Set<string>()
  const topics = new Map<string, TopicCount>()
  for (const f of fragments) {
    if (f.source.trim()) sources.add(key(f.source))
    for (const t of new Set((f.topics ?? []).map(key).filter(Boolean))) {
      const cur = topics.get(t)
      if (cur) cur.count++
      else topics.set(t, { name: t, count: 1 })
    }
  }
  return {
    fragments: fragments.length,
    sources: sources.size,
    topics: [...topics.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR')),
  }
}

/** Conexões de um fragmento = quantos outros têm ao menos um tópico em comum com ele. */
export function connectionCounts(fragments: FragmentLite[]): Map<string, number> {
  const byTopic = new Map<string, string[]>()
  const topicsOf = fragments.map((f) => [...new Set((f.topics ?? []).map(key).filter(Boolean))])
  fragments.forEach((f, i) => topicsOf[i].forEach((t) => { const l = byTopic.get(t); if (l) l.push(f.id); else byTopic.set(t, [f.id]) }))
  return new Map(fragments.map((f, i) => {
    const others = new Set(topicsOf[i].flatMap((t) => byTopic.get(t)!))
    others.delete(f.id)
    return [f.id, others.size]
  }))
}

export type Activity = { id: string; kind: 'text' | 'file' | 'url' | 'voice' | 'question'; title: string; at: string; fragments: number }

/** Um arquivo vira vários fragmentos gravados juntos: aparece uma vez só. */
const SAME_IMPORT_MS = 5 * 60_000

export function recentActivity(fragments: FragmentLite[], conversations: ConversationLite[], max = 4): Activity[] {
  const imports: (Activity & { first: number })[] = []
  const newest = [...fragments].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  for (const f of newest) {
    const at = Date.parse(f.createdAt)
    const same = imports.find((i) => i.kind === f.sourceType && i.title === (f.source || 'sem fonte') && i.first - at <= SAME_IMPORT_MS)
    if (same) { same.fragments++; same.first = at; continue }
    const kind = f.sourceType === 'file' || f.sourceType === 'url' || f.sourceType === 'voice' ? f.sourceType : 'text'
    imports.push({ id: `f-${f.id}`, kind, title: f.source || 'sem fonte', at: f.createdAt, fragments: 1, first: at })
  }
  const questions: Activity[] = conversations.map((c) => ({ id: `c-${c.id}`, kind: 'question', title: c.question, at: c.createdAt, fragments: 0 }))
  return [...imports.map(({ first: _first, ...a }) => a), ...questions]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, max)
}

/** 'send' = pergunta completa; 'fill' = a pessoa ainda precisa dizer o assunto. */
export type Suggestion = { text: string; mode: 'send' | 'fill' }

export function suggestions(fragments: FragmentLite[], now = new Date()): Suggestion[] {
  const experiences: Suggestion = { text: 'Quais experiências eu já registrei?', mode: 'send' }
  const { topics } = summarizeMemory(fragments)
  if (topics.length < 2) {
    return [
      { text: 'O que eu aprendi hoje?', mode: 'send' },
      { text: 'O que eu já estudei sobre este assunto?', mode: 'fill' },
      { text: 'Quais conhecimentos estão relacionados?', mode: 'fill' },
      experiences,
      { text: 'Onde encontrei essa informação?', mode: 'fill' },
    ]
  }
  const today = fragments.some((f) => new Date(f.createdAt).toDateString() === now.toDateString())
  const list: Suggestion[] = [
    { text: `O que eu já estudei sobre ${topics[0].name}?`, mode: 'send' },
    { text: `Quais conhecimentos estão relacionados a ${topics[1].name}?`, mode: 'send' },
    experiences,
    { text: `Onde encontrei informações sobre ${(topics[2] ?? topics[0]).name}?`, mode: 'send' },
  ]
  return today ? [{ text: 'O que eu aprendi hoje?', mode: 'send' }, ...list] : list
}

export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.floor((now - Date.parse(iso)) / 60_000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.floor(h / 24)
  if (d === 1) return 'ontem'
  if (d < 30) return `há ${d} dias`
  return new Date(iso).toLocaleDateString('pt-BR')
}

export type ChatFailure = { text: string; provider: boolean }

/**
 * Traduz o erro do useChat. `provider: true` = falha da IA (faz sentido trocar de provedor);
 * false = base vazia, nada encontrado, cota ou conexão (trocar de IA não resolveria).
 */
export function parseChatError(message: string): ChatFailure {
  try {
    const p = JSON.parse(message) as { error?: unknown; provider?: unknown }
    if (typeof p.error === 'string') return { text: p.error, provider: 'provider' in p }
  } catch { /* não é JSON: erro do streaming ou da rede */ }
  if (/failed to fetch|networkerror|load failed|network error/i.test(message)) {
    return { text: 'Sem conexão com o servidor. Verifique sua internet e tente de novo.', provider: false }
  }
  return { text: message.startsWith('Falha ao gerar') ? message : 'A IA não conseguiu responder agora.', provider: true }
}
