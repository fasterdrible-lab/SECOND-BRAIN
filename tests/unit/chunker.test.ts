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

  // BUG B10 (achado pela Tarefa 0.3): quando o ponto final caía exatamente na posição 1500,
  // o corte incluía o ponto e o pedaço ficava com 1501 caracteres. Corrigido junto com o corte de palavras.
  it('B10: nenhum pedaço passa de 1500 caracteres', () => {
    for (const c of chunkText(frases.join(' '))) expect(c.length).toBeLessThanOrEqual(1500)
  })

  it('prefere cortar em fim de parágrafo', () => {
    const p1 = 'a'.repeat(1000) + '.'
    const p2 = 'b'.repeat(1000) + '.'
    const chunks = chunkText(`${p1}\n\n${p2}`)
    expect(chunks[0]).toBe(p1)
  })

  // Defeito visto pelo dono na Memória (2026-12-18): pedaço começando em "ogador adversário…".
  // A repetição entre pedaços começava 200 caracteres antes do corte, no meio de uma palavra.
  const dicas = Array.from({ length: 60 }, (_, i) => `${i + 1}. Jogador adversário sozinho na lateral tem que encurralar sempre`).join(' ')
  const palavras = new Set(dicas.split(/\s+/))

  it('nenhum pedaço começa ou termina no meio de uma palavra', () => {
    const chunks = chunkText(dicas)
    expect(chunks.length).toBeGreaterThan(1)
    for (const c of chunks) {
      const ws = c.split(/\s+/)
      expect(palavras.has(ws[0])).toBe(true)
      expect(palavras.has(ws.at(-1)!)).toBe(true)
    }
  })

  it('a repetição entre pedaços começa numa frase quando há uma por perto', () => {
    for (const c of chunkText(frases.join(' ')).slice(1)) expect(c).toMatch(/^Frase \d+ /)
  })

  it('sem ponto final nem espaço por perto, corta entre palavras', () => {
    const semPonto = Array.from({ length: 400 }, (_, i) => `palavra${i}`).join(' ')
    const chunks = chunkText(semPonto)
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(1500)
      for (const w of c.split(' ')) expect(w).toMatch(/^palavra\d+$/)
    }
    expect(chunks.at(-1)!.endsWith('palavra399')).toBe(true)
  })

  it('não cria um pedaço extra só com o final repetido', () => {
    for (const texto of [frases.join(' '), Array.from({ length: 300 }, (_, i) => `Item ${i} curto.`).join(' ')]) {
      const chunks = chunkText(texto)
      expect(chunks.slice(0, -1).some((c) => c.includes(chunks.at(-1)!))).toBe(false)
    }
  })

  it('uma "palavra" maior que o pedaço inteiro ainda é dividida, sem travar', () => {
    const chunks = chunkText('x'.repeat(4000))
    expect(chunks.join('').replace(/x/g, '').length).toBe(0)
    expect(chunks.every((c) => c.length <= 1500)).toBe(true)
  })
})
