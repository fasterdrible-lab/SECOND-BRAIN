import { describe, expect, it } from 'vitest'
import { connectionCounts, parseChatError, recentActivity, suggestions, summarizeMemory, timeAgo, type FragmentLite } from '@/lib/memorySummary'
import { safeNextPath } from '@/lib/nextPath'

const f = (id: string, source: string, createdAt: string, topics: string[] = [], sourceType = 'text'): FragmentLite => ({ id, text: 't', source, sourceType, createdAt, topics })

describe('summarizeMemory', () => {
  it('vazia → zeros', () => expect(summarizeMemory([])).toEqual({ fragments: 0, sources: 0, topics: [] }))
  it('conta fontes e tópicos distintos, sem diferenciar maiúsculas nem repetir no mesmo fragmento', () => {
    const s = summarizeMemory([f('1', 'Livro', '2026-01-01', ['IA', 'ia', 'voz']), f('2', 'livro ', '2026-01-02', ['Voz']), f('3', '', '2026-01-03')])
    expect(s).toEqual({ fragments: 3, sources: 1, topics: [{ name: 'voz', count: 2 }, { name: 'ia', count: 1 }] })
  })
})

describe('connectionCounts', () => {
  it('conta os outros fragmentos com tópico em comum, uma vez cada', () => {
    const c = connectionCounts([f('1', 's', '', ['IA', 'voz']), f('2', 's', '', ['ia', 'Voz']), f('3', 's', '', ['voz']), f('4', 's', '', ['pão']), f('5', 's', '')])
    expect(Object.fromEntries(c)).toEqual({ 1: 2, 2: 2, 3: 2, 4: 0, 5: 0 })
  })
})

describe('recentActivity', () => {
  it('junta os fragmentos da mesma importação e mistura perguntas por data', () => {
    const a = recentActivity([
      f('1', 'a.pdf', '2026-01-02T10:00:00.000Z', [], 'file'), f('2', 'a.pdf', '2026-01-02T10:00:05.000Z', [], 'file'),
      f('3', 'a.pdf', '2026-01-01T10:00:00.000Z', [], 'file'),
    ], [{ id: 'c', question: 'Pergunta?', createdAt: '2026-01-01T12:00:00.000Z' }])
    expect(a.map((x) => [x.kind, x.title, x.fragments])).toEqual([['file', 'a.pdf', 2], ['question', 'Pergunta?', 0], ['file', 'a.pdf', 1]])
  })
  it('sem dados → nada (não inventa)', () => expect(recentActivity([], [])).toEqual([]))
  it('respeita o máximo', () => expect(recentActivity(['1', '2', '3'].map((i) => f(i, i, `2026-01-0${i}T00:00:00.000Z`)), [], 2).map((x) => x.title)).toEqual(['3', '2']))
})

describe('suggestions', () => {
  const now = new Date('2026-02-10T12:00:00')
  it('poucos dados → as cinco fixas do projeto', () => {
    expect(suggestions([], now).map((s) => s.text)).toEqual([
      'O que eu aprendi hoje?', 'O que eu já estudei sobre este assunto?', 'Quais conhecimentos estão relacionados?',
      'Quais experiências eu já registrei?', 'Onde encontrei essa informação?',
    ])
  })
  it('com tópicos → usa os reais; "hoje" só aparece se algo entrou hoje', () => {
    const velhos = [f('1', 's', '2026-01-01T12:00:00', ['voz', 'ia']), f('2', 's', '2026-01-01T12:00:00', ['voz'])]
    const textos = suggestions(velhos, now).map((s) => s.text)
    expect(textos).toContain('O que eu já estudei sobre voz?')
    expect(textos).toContain('Quais conhecimentos estão relacionados a ia?')
    expect(textos).not.toContain('O que eu aprendi hoje?')
    expect(suggestions([...velhos, f('3', 's', '2026-02-10T09:00:00')], now)[0].text).toBe('O que eu aprendi hoje?')
  })
})

describe('timeAgo', () => {
  const now = Date.parse('2026-02-10T12:00:00Z')
  it.each([['2026-02-10T11:59:40Z', 'agora'], ['2026-02-10T11:15:00Z', 'há 45 min'], ['2026-02-10T09:00:00Z', 'há 3 h'], ['2026-02-09T10:00:00Z', 'ontem'], ['2026-02-05T10:00:00Z', 'há 5 dias']])('%s → %s', (iso, t) => expect(timeAgo(iso, now)).toBe(t))
})

describe('parseChatError', () => {
  it('erro com provider = falha da IA; sem provider = base, cota…', () => {
    expect(parseChatError('{"error":"Sem chave","provider":"groq"}')).toEqual({ text: 'Sem chave', provider: true })
    expect(parseChatError('{"error":"Base vazia"}')).toEqual({ text: 'Base vazia', provider: false })
  })
  it('rede e streaming', () => {
    expect(parseChatError('Failed to fetch').provider).toBe(false)
    expect(parseChatError('Falha ao gerar resposta com Groq. Tente trocar de API.')).toEqual({ text: 'Falha ao gerar resposta com Groq. Tente trocar de API.', provider: true })
    expect(parseChatError('<html>502</html>').text).toBe('A IA não conseguiu responder agora.')
  })
})

describe('safeNextPath (volta após o login)', () => {
  it.each(['/memoria', '/historico?q=voz'])('aceita %s', (p) => expect(safeNextPath(p)).toBe(p))
  it.each([null, '', 'memoria', 'https://mal.example', '//mal.example', '/\\mal.example', '/.//mal.example', '/%2e//mal.example', '/\t/mal.example', 'javascript:alert(1)', '/login?next=/x', '/api/auth/logout'])('recusa %s', (p) => expect(safeNextPath(p)).toBe('/'))
})
