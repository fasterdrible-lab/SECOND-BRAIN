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

  it('texto vazio → nenhum trecho', () => {
    expect(speechChunks('')).toEqual([])
  })
})
