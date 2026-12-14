import { describe, expect, it } from 'vitest'
import { chunkText } from '@/lib/chunker'

describe('chunkText', () => {
  it('descarta texto com 50 caracteres ou menos', () => {
    expect(chunkText('curto demais')).toEqual([])
    expect(chunkText('x'.repeat(50))).toEqual([])
  })

  it('mantém texto curto inteiro, preservando acentos', () => {
    const t = 'Ação, coração e informação: acentuação em português deve ser preservada intacta.'
    expect(chunkText(t)).toEqual([t])
  })

  it('normaliza quebras de linha (CRLF e 3+ linhas em branco)', () => {
    const [c] = chunkText('Primeiro parágrafo com texto suficiente.\r\n\r\n\r\n\r\nSegundo parágrafo também.')
    expect(c).toBe('Primeiro parágrafo com texto suficiente.\n\nSegundo parágrafo também.')
  })

  const frases = Array.from({ length: 80 }, (_, i) => `Frase ${i} sobre um assunto qualquer.`)

  it('divide texto longo em vários pedaços sem perder conteúdo', () => {
    const chunks = chunkText(frases.join(' '))
    expect(chunks.length).toBeGreaterThan(1)
    for (const f of frases) expect(chunks.some((c) => c.includes(f))).toBe(true)
  })

  // BUG B10 (achado pela Tarefa 0.3): quando o ponto final cai exatamente na posição 1500,
  // o corte inclui o ponto e o pedaço fica com 1501 caracteres. Correção na Tarefa 4.2.
  it.fails('B10: nenhum pedaço passa de 1500 caracteres', () => {
    for (const c of chunkText(frases.join(' '))) expect(c.length).toBeLessThanOrEqual(1500)
  })

  it('prefere cortar em fim de parágrafo', () => {
    const p1 = 'a'.repeat(1000) + '.'
    const p2 = 'b'.repeat(1000) + '.'
    const chunks = chunkText(`${p1}\n\n${p2}`)
    expect(chunks[0]).toBe(p1)
  })
})
