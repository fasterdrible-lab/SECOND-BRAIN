// Confere só o TEXTO enviado às vozes. Não prova o som: isso depende de ouvir (docs/SB-PRONUNCIATION.md).
import { describe, expect, it } from 'vitest'
import { forDeviceVoice, forGoogleVoice, normalizeHeardName, withoutCallingName } from '@/lib/assistantName'

describe('fala', () => {
  it.each([
    ['Olá! Eu sou SB.', 'Olá! Eu sou Ess bi.'],
    ['SB está pronto para ajudar.', 'Ess bi está pronto para ajudar.'],
    ['Pode contar comigo. Eu sou SB.', 'Pode contar comigo. Eu sou Ess bi.'],
    ['Você está conversando com SB.', 'Você está conversando com Ess bi.'],
    ['SB, seu segundo cérebro.', 'Ess bi, seu segundo cérebro.'],
    ['SB e SB, "SB" (SB)!', 'Ess bi e Ess bi, "Ess bi" (Ess bi)!'],
  ])('%s', (texto, falado) => {
    const original = texto
    expect(forDeviceVoice(texto)).toBe(falado)
    const g = forGoogleVoice(texto)
    expect(g.input.text).toBe(falado.replaceAll('Ess bi', 'Esss, Bii'))
    expect(g.input.customPronunciations?.pronunciations).toMatchObject([{ phrase: 'Esss', pronunciation: 'ˈɛss' }, { phrase: 'Bii', pronunciation: 'ˈbi' }])
    expect(g.names).toHaveLength(falado.split('Ess bi').length - 1)
    expect(texto).toBe(original)
  })

  it.each(['Cabo USB', 'Canal SBT', 'peça SB12', 'peça SB-12', 'norma SB 400', 'SB/RJ', 'NBR-SB', 'sb'])('outro contexto fica igual: %s', (t) => {
    expect(forDeviceVoice(t)).toBe(t)
    expect(forGoogleVoice(t)).toEqual({ input: { text: t }, names: [] })
  })
})

describe('escuta', () => {
  it.each([
    ['Olá, SB.', 'Olá, SB.'], ['Olá, Ess bi.', 'Olá, SB.'], ['Oi Esbi!', 'Oi SB!'], ['Olá, S.B.', 'Olá, SB.'], ['Esby?', 'SB?'],
    ['Ess bi, você está aí?', 'SB, você está aí?'], ['S.B., você está aí?', 'SB, você está aí?'], ['SB. Você está aí?', 'SB, Você está aí?'],
    ['Esbi, o que aprendi hoje?', 'SB, o que aprendi hoje?'], ['S.B. O que aprendi hoje?', 'SB, O que aprendi hoje?'], ['Esbi o que aprendi hoje?', 'SB, o que aprendi hoje?'],
    ['Ess-bi, guarde essa informação.', 'SB, guarde essa informação.'], ['Éssi bi, consulte minha memória.', 'SB, consulte minha memória.'],
    ['O que aprendi hoje, Esbi?', 'O que aprendi hoje, SB?'], ['Estou falando com o Esby agora?', 'Estou falando com o SB agora?'],
  ])('%s → %s', (ouvido, texto) => expect(normalizeHeardName(ouvido)).toBe(texto))

  it.each(['O que é ESB na arquitetura de software?', 'SBI, o que é?', 'Qual o preço do cabo USB?', 'Esse bife estava bom', 'Esse bebê chora muito', 'Quem é Ashby?', 'SB-12, o que é?', 'O livro do Esbi é bom?', ''])('não é chamado, fica igual: %s', (t) => {
    expect(normalizeHeardName(t)).toBe(t)
  })
})

describe('busca', () => {
  it.each([
    ['SB, o que aprendi sobre voz?', 'o que aprendi sobre voz?'], ['Olá, SB. O que aprendi?', 'O que aprendi?'], ['O que aprendi, SB?', 'O que aprendi?'],
    ['Olá, SB.', 'Olá.'], ['SB', 'SB'], ['O que é a peça SB-12?', 'O que é a peça SB-12?'], ['Quem é SB?', 'Quem é SB?'],
  ])('%s → %s', (q, r) => expect(withoutCallingName(q)).toBe(r))
})
