import { describe, expect, it } from 'vitest'
import { speechChunks, toSpeech } from '@/lib/speechText'

describe('toSpeech', () => {
  it('tira a marcação e as citações, mantendo o conteúdo', () => {
    const md = 'Você registrou duas ferramentas de **reconhecimento de voz**:\n\n- **Whisper**: transcreve vários idiomas.\n- **Vosk**: roda sem internet.\n\n[fonte: Anotação sintética]'
    expect(toSpeech(md)).toBe('Você registrou duas ferramentas de reconhecimento de voz: Whisper: transcreve vários idiomas. Vosk: roda sem internet.')
  })

  it('links ficam só com o texto; endereços e código somem', () => {
    expect(toSpeech('Veja [o artigo](https://ex.com/a) e https://ex.com/b\n```js\nx()\n```\nfim')).toBe('Veja o artigo e fim')
  })

  it('títulos e listas numeradas viram frases', () => {
    expect(toSpeech('## Resumo\n1. Primeiro\n2. Segundo')).toBe('Resumo. Primeiro; Segundo;')
  })

  it('várias citações, inclusive "fontes:", são removidas', () => {
    expect(toSpeech('A [fonte: X] e B [Fontes: Y, Z].')).toBe('A e B.')
  })

  it('o nome SB é falado "éss bí"; outras siglas e códigos ficam como estão', () => {
    expect(toSpeech('Eu sou o **SB**, o SB.')).toBe('Eu sou o éss bí, o éss bí.')
    expect(toSpeech('USB, SBT, SB-12, SB12 e sb')).toBe('USB, SBT, SB-12, SB12 e sb')
  })
})

describe('speechChunks', () => {
  it('junta frases curtas até o limite e corta em fim de frase', () => {
    expect(speechChunks('Um. Dois. Três.', 9)).toEqual(['Um. Dois.', 'Três.'])
  })

  it('frase maior que o limite é quebrada, sem perder texto', () => {
    const longa = 'a'.repeat(500)
    const partes = speechChunks(longa, 220)
    expect(partes.every((p) => p.length <= 220)).toBe(true)
    expect(partes.join('')).toBe(longa)
  })

  it('não corta número com ponto nem palavra ao meio', () => {
    expect(speechChunks('Custou R$ 1.500 em 3.5 horas. Fim.')).toEqual(['Custou R$ 1.500 em 3.5 horas. Fim.'])
    const frase = 'palavra comprida '.repeat(30).trim()
    const partes = speechChunks(frase, 100)
    expect(partes.join(' ')).toBe(frase)
    expect(partes.every((p) => p.length <= 100)).toBe(true)
  })

  it('primeiro trecho mais curto, para a voz começar logo', () => {
    const partes = speechChunks('Uma frase de abertura. ' + 'Outra frase aqui no meio. '.repeat(12), 220, 40)
    expect(partes[0]).toBe('Uma frase de abertura.')
    expect(partes[1].length).toBeGreaterThan(100)
  })

  it('texto vazio → nenhum trecho', () => {
    expect(speechChunks('')).toEqual([])
  })
})
