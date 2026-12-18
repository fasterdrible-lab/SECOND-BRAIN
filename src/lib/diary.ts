// Diário de Aprendizado: o que a pessoa guardou num período, calculado só do que existe na memória.
import { recentActivity, type Activity, type FragmentLite, type TopicCount } from './memorySummary'

export type DiaryPeriod = 'day' | 'week' | 'month'
export const PERIOD_DAYS: Record<DiaryPeriod, number> = { day: 1, week: 7, month: 30 }

export type DiaryCounts = { knowledge: number; text: number; file: number; video: number; link: number; voice: number; connections: number }
export type Diary = { since: string; counts: DiaryCounts; topics: TopicCount[]; items: (Activity & { video: boolean })[] }

const key = (s: string) => s.trim().toLocaleLowerCase('pt-BR')
export const isVideo = (source: string) => /(^|\/\/|\.)(youtube\.com\/watch|youtu\.be\/)/i.test(source)

/** Início do período no fuso do aparelho: hoje = desde a meia-noite; semana e mês = os últimos 7 ou 30 dias, contando hoje. */
export function periodStart(period: DiaryPeriod, now = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  d.setDate(d.getDate() - (PERIOD_DAYS[period] - 1))
  return d
}

export function buildDiary(fragments: FragmentLite[], period: DiaryPeriod, now = new Date()): Diary {
  const since = periodStart(period, now)
  const inside = fragments.filter((f) => Date.parse(f.createdAt) >= since.getTime() && Date.parse(f.createdAt) <= now.getTime())

  // Uma importação (arquivo, vídeo, página) vira vários fragmentos: conta uma vez só.
  const items = recentActivity(inside, [], Number.MAX_SAFE_INTEGER)
    .filter((a) => a.kind !== 'question')
    .map((a) => ({ ...a, video: a.kind === 'url' && isVideo(a.title) }))

  const counts: DiaryCounts = { knowledge: items.length, text: 0, file: 0, video: 0, link: 0, voice: 0, connections: 0 }
  for (const a of items) {
    if (a.video) counts.video++
    else if (a.kind === 'url') counts.link++
    else if (a.kind === 'file' || a.kind === 'voice' || a.kind === 'text') counts[a.kind]++
  }

  const topicMap = new Map<string, TopicCount>()
  const pairs = new Set<string>()
  for (const f of inside) {
    const ts = [...new Set((f.topics ?? []).map(key).filter(Boolean))].sort()
    for (const t of ts) { const c = topicMap.get(t); if (c) c.count++; else topicMap.set(t, { name: t, count: 1 }) }
    // Conexão = dois temas que apareceram juntos num conhecimento do período (as linhas do Grafo).
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) pairs.add(`${ts[i]}\u0000${ts[j]}`)
  }
  counts.connections = pairs.size
  const topics = [...topicMap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR')).slice(0, 8)

  return { since: since.toISOString(), counts, topics, items }
}
