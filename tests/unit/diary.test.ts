import { describe, expect, it } from 'vitest'
import { buildDiary, isVideo, periodStart } from '@/lib/diary'
import type { FragmentLite } from '@/lib/memorySummary'

const NOW = new Date(2026, 11, 18, 15, 0) // 18/12/2026 15:00 no fuso local
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString()
let n = 0
const frag = (createdAt: string, sourceType: string, source: string, topics: string[] = []): FragmentLite =>
  ({ id: `f${++n}`, text: 't', source, sourceType, createdAt, topics })

describe('buildDiary', () => {
  const base = [
    // Um PDF em 3 fragmentos gravados juntos conta como 1 documento.
    frag(at(18, 9, 0), 'file', 'apostila.pdf', ['rag', 'embeddings']),
    frag(at(18, 9, 0), 'file', 'apostila.pdf', ['rag']),
    frag(at(18, 9, 1), 'file', 'apostila.pdf', ['embeddings', 'busca']),
    frag(at(18, 10), 'url', 'youtube.com/watch?v=abc123def45', ['voz', 'rag']),
    frag(at(18, 11), 'url', 'https://exemplo.com/artigo', ['rag']),
    frag(at(18, 12), 'voice', 'gravação de voz', []),
    frag(at(18, 13), 'text', 'anotação manual', ['RAG ']),
    frag(at(17, 20), 'text', 'anotação manual', ['ontem']),
    frag(at(2, 8), 'url', 'youtu.be/xyz', ['antigo']),
  ]

  it('hoje: conta cada importação uma vez, separa vídeo de link e soma as conexões entre temas', () => {
    const d = buildDiary(base, 'day', NOW)
    expect(d.counts).toEqual({ knowledge: 5, text: 1, file: 1, video: 1, link: 1, voice: 1, connections: 3 })
    expect(d.topics[0]).toEqual({ name: 'rag', count: 5 }) // "RAG " normalizado
    expect(d.topics.map((t) => t.name)).not.toContain('ontem')
    expect(d.items[0].title).toBe('anotação manual') // mais recente primeiro
    expect(d.items.find((i) => i.title === 'apostila.pdf')?.fragments).toBe(3)
  })

  it('semana e mês incluem os dias anteriores', () => {
    expect(buildDiary(base, 'week', NOW).counts.knowledge).toBe(6)
    expect(buildDiary(base, 'month', NOW).counts).toMatchObject({ knowledge: 7, video: 2 })
  })

  it('sem nada no período: tudo zero, sem temas nem itens', () => {
    const d = buildDiary([frag(at(1, 8), 'text', 'velho')], 'day', NOW)
    expect(d.counts).toEqual({ knowledge: 0, text: 0, file: 0, video: 0, link: 0, voice: 0, connections: 0 })
    expect(d.topics).toEqual([])
    expect(d.items).toEqual([])
  })

  it('o início do período é meia-noite local', () => {
    expect(periodStart('day', NOW)).toEqual(new Date(2026, 11, 18))
    expect(periodStart('week', NOW)).toEqual(new Date(2026, 11, 12))
    expect(periodStart('month', NOW)).toEqual(new Date(2026, 10, 19))
  })

  it('reconhece links do YouTube', () => {
    expect(isVideo('youtube.com/watch?v=abc')).toBe(true)
    expect(isVideo('https://www.youtube.com/watch?v=abc')).toBe(true)
    expect(isVideo('youtu.be/abc')).toBe(true)
    expect(isVideo('https://exemplo.com/youtube')).toBe(false)
  })
})
