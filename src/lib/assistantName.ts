// O nome do assistente: escreve-se "SB", fala-se "Ess bi" (/ɛs bi/). Decisão do proprietário.
// Único lugar que trata disso, na fala e na escuta. Ver docs/SB-PRONUNCIATION.md.
// Nada daqui altera o que aparece na tela, o histórico ou a memória.

/** Apresentação escrita; a fala é preparada depois, na hora da síntese. */
export const PRESENTATION = 'Olá! Eu sou SB, seu segundo cérebro.'

// "SB" isolado. Ficam de fora USB, SBT, SB12, SB-12, SB/RJ e "SB 12" (código, não o assistente).
const NAME = /(?<![\p{L}\p{N}/-])SB(?![\p{L}\p{N}]|[-/][\p{L}\p{N}]|\s\d)/gu

/** Voz do aparelho: não aceita fonética, então vai a grafia mais próxima. O som depende da voz instalada. */
export const forDeviceVoice = (text: string) => text.replace(NAME, 'Ess bi')

// O Google recebe a fonética, com uma vírgula no meio: ela cria a pausa que namePause.ts encurta
// depois ("Ess·bi", escolha do proprietário). O S dobrado é proposital: com um só, a Aoede diz "ezbi";
// por escrito, "Ess bi" sai "éssi bi" e "éss bí" é soletrado. "Esss" e "Bii" não existem em
// português: servem só para receber a fonética, sem afetar outros "SB" da mesma frase.
const SPOKEN = 'Esss, Bii'
const ipa = (phrase: string, pronunciation: string) => ({ phrase, phoneticEncoding: 'PHONETIC_ENCODING_IPA', pronunciation })
const PRONUNCIATIONS = { pronunciations: [ipa('Esss', 'ˈɛss'), ipa('Bii', 'ˈbi')] }

export type GoogleSpeech = { input: { text: string; customPronunciations?: typeof PRONUNCIATIONS }; /** onde cada nome está no texto, de 0 a 1 */ names: number[] }

/** Campo `input` do Google Cloud Text-to-Speech e a posição de cada nome. */
export function forGoogleVoice(text: string): GoogleSpeech {
  const spoken = text.replace(NAME, SPOKEN)
  if (spoken === text) return { input: { text }, names: [] }
  const names = [...spoken.matchAll(/Esss, Bii/g)].map((m) => (m.index + 4) / spoken.length)
  return { input: { text: spoken, customPronunciations: PRONUNCIATIONS }, names }
}

// ─── Escuta ────────────────────────────────────────────────────────────────

// Como o Whisper escreve "Ess bi": SB, S.B., S B, Esbi, Esby, Sbi, Ess-bi, Esse bê…
const HEARD = String.raw`(?:s\.\s?b\.?|s\s?b|sb[iíy]|[eéè]s{1,2}[ei]?[\s-]?b[iíyeê])(?![\p{L}\p{N}]|-[\p{L}\p{N}])`
const GREETING = String.raw`(?:ol[áa]|oi|ei|al[ôo]|bom dia|boa tarde|boa noite)`
const REQUEST = String.raw`(?:o que|qual|quais|quando|onde|como|quem|por que|você|me|guarde|consulte|busque|procure|mostre|lembre|leia|explique|resuma)`
const START = new RegExp(String.raw`^(${GREETING}[,!]?\s+)?(${HEARD})(?:\s*[,.!:]\s+|\s+(?=${REQUEST}(?![\p{L}\p{N}])))`, 'iu')
const ALONE = new RegExp(String.raw`^(${GREETING}[,!]?\s+)?(${HEARD})([.!?]*)$`, 'iu')
const END = new RegExp(String.raw`(,\s*)(${HEARD})([.!?]*)$`, 'iu')
const TALKING_TO = new RegExp(String.raw`((?:fal(?:ar|o|ando)|convers(?:ar|o|ando)) com (?:o )?)(${HEARD})`, 'giu')

/** SBI em maiúsculas é sigla de verdade; só vale como nome depois de um cumprimento. */
const isAcronym = (heard: string, greeting?: string) => heard === 'SBI' && !greeting

/** Transcrição → "SB" onde a pessoa chama o assistente. Fora dessas posições, nada muda. */
export function normalizeHeardName(text: string): string {
  return text
    .replace(START, (all, greeting: string | undefined, heard: string) => isAcronym(heard, greeting) ? all : `${greeting ?? ''}SB, `)
    .replace(ALONE, (all, greeting: string | undefined, heard: string, end: string) => isAcronym(heard, greeting) ? all : `${greeting ?? ''}SB${end || (heard.endsWith('.') ? '.' : '')}`)
    .replace(END, (all, before: string, heard: string, end: string) => isAcronym(heard) ? all : `${before}SB${end || (heard.endsWith('.') ? '.' : '')}`)
    .replace(TALKING_TO, (all, before: string, heard: string) => isAcronym(heard) ? all : `${before}SB${heard.endsWith('.') ? '.' : ''}`)
}

/** Para a busca na memória: tira o chamado ("SB, …"), que não faz parte do assunto. */
export function withoutCallingName(question: string): string {
  const q = question.trim()
    .replace(new RegExp(String.raw`^(?:${GREETING}[,!]?\s+)?[Ss][Bb]\s*[,.!:]\s+`, 'iu'), '')
    .replace(/,\s*SB([.!?]*)$/iu, '$1')
  return /\p{L}/u.test(q) ? q : question
}
