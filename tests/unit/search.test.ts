import { describe, expect, it } from 'vitest'
import { cosineSimilarity, lexicalSearch, rankRelevantFragments, semanticSearch } from '@/lib/search'
import type { Fragment } from '@/types/knowledge'

const frag = (id: string, text: string, embedding: number[] = [], topics: string[] = []): Fragment => ({
  id, text, source: 'teste', sourceType: 'text', embedding, createdAt: '2026-12-01T00:00:00.000Z', topics,
})

describe('cosineSimilarity', () => {
  it('vale 1 para vetores iguais e 0 para ortogonais', () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1)
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0)
  })
  it('vale 0 quando algum vetor está vazio (fragmento sem embedding)', () => {
    expect(cosineSimilarity([], [1, 2])).toBe(0)
    expect(cosineSimilarity([1, 2], [])).toBe(0)
  })
  it('vale 0 para vetores de tamanhos diferentes (modelos diferentes não se comparam)', () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2])).toBe(0)
  })
})

describe('semanticSearch', () => {
  const kb = [frag('perto', 'a', [1, 0.1]), frag('longe', 'b', [0, 1]), frag('vazio', 'c', [])]
  it('ordena por similaridade e descarta abaixo do mínimo', () => {
    const r = semanticSearch([1, 0], kb, 6, 0.3)
    expect(r.map((f) => f.id)).toEqual(['perto'])
  })
})

describe('lexicalSearch', () => {
  const kb = [
    frag('voz', 'O Whisper transcreve áudio em português'),
    frag('bolo', 'Receita de bolo de cenoura'),
  ]
  it('encontra por palavra, ignorando acento e caixa', () => {
    const r = lexicalSearch('AUDIO whisper', kb)
    expect(r[0].id).toBe('voz')
    expect(r[0].similarity).toBe(1)
  })

  // BUG B4 (docs/audit/BASELINE-AUDIT.md): sem nenhuma correspondência, a busca devolve os
  // últimos fragmentos com nota 0, que são enviados à IA como "relevantes".
  // Quando o bug for corrigido este teste passa a passar — então remova o `.fails`.
  it.fails('B4: não deve devolver nada para pergunta sem relação', () => {
    expect(lexicalSearch('capital da mongólia', kb)).toEqual([])
  })
  it.fails('B4: rankRelevantFragments sem embedding não deve devolver irrelevantes', () => {
    expect(rankRelevantFragments('capital da mongólia', null, kb)).toEqual([])
  })
})
