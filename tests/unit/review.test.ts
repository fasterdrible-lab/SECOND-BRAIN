import { describe, expect, it } from 'vitest'
import { classify, parseQuestions, schedule, type ReviewRow } from '@/lib/review'

const NOW = new Date('2026-12-18T12:00:00Z')
const DAY = 86_400_000
const plus = (d: number) => new Date(NOW.getTime() + d * DAY)

describe('schedule', () => {
  it('"lembrei" sobe um passo: 1, 3, 7, 14, 30 dias, e para em 30', () => {
    let prev: { step: number } | null = null
    const got: number[] = []
    for (let i = 0; i < 6; i++) { const n = schedule(prev, true, NOW); got.push((n.dueAt.getTime() - NOW.getTime()) / DAY); prev = n }
    expect(got).toEqual([1, 3, 7, 14, 30, 30])
  })
  it('"não lembrei" volta para 1 dia', () => {
    expect(schedule({ step: 4 }, false, NOW)).toEqual({ step: 0, dueAt: plus(1) })
  })
})

describe('classify', () => {
  const row = (topic: string, step: number, due: number, last = -1): ReviewRow => ({ topic, step, dueAt: plus(due), lastReviewedAt: plus(last), reviews: 1, lapses: 0 })
  const counts = new Map([['rag', 5], ['voz', 2], ['culinária', 9], ['hábitos', 1], ['grafo', 3]])

  it('nunca revisado e vencido = para revisar; passo baixo = em estudo; passo alto = revisado', () => {
    const list = classify(counts, [row('voz', 0, 1), row('hábitos', 3, 10), row('grafo', 1, -2, -3), row('rag', 2, -1)], NOW)
    const state = Object.fromEntries(list.map((t) => [t.name, t.state]))
    expect(state).toEqual({ rag: 'due', voz: 'studying', culinária: 'due', hábitos: 'learned', grafo: 'due' })
    // Vencidos há mais tempo primeiro, depois os nunca revisados (mais conteúdo primeiro).
    expect(list.filter((t) => t.state === 'due').map((t) => t.name)).toEqual(['grafo', 'rag', 'culinária'])
  })

  it('tema que saiu da memória não aparece, mesmo com revisão gravada', () => {
    expect(classify(new Map([['rag', 1]]), [row('apagado', 2, 5)], NOW).map((t) => t.name)).toEqual(['rag'])
  })
})

describe('parseQuestions', () => {
  it('lê a lista JSON mesmo com texto em volta e descarta itens incompletos', () => {
    const raw = 'Aqui estão:\n```json\n[{"pergunta":"O que é RAG?","resposta":"Busca + geração."},{"pergunta":"Sem resposta"},{"pergunta":" ","resposta":"x"},{"pergunta":"Q3","resposta":"R3"},{"pergunta":"Q4","resposta":"R4"}]\n```'
    expect(parseQuestions(raw)).toEqual([
      { question: 'O que é RAG?', answer: 'Busca + geração.' },
      { question: 'Q3', answer: 'R3' },
      { question: 'Q4', answer: 'R4' },
    ])
  })
  it('sem JSON válido devolve vazio', () => {
    expect(parseQuestions('não sei')).toEqual([])
    expect(parseQuestions('[isto não é json]')).toEqual([])
  })
})
