// Texto para a voz do SB (Tarefa 12.3): a resposta vem em Markdown, com citações [fonte: …].
// Lido em voz alta, isso vira "asterisco asterisco…"; aqui sobra só o que se fala.

/** O nome do assistente se fala "éss bí" (decisão do proprietário); sem isto a voz diz "esse bê". Só na fala, nunca na tela. */
export const sayNames = (text: string) => text.replace(/(?<![\p{L}\p{N}-])SB(?![\p{L}\p{N}]|-[\p{L}\p{N}])/gu, 'éss bí')

/** Markdown → texto corrido para síntese de voz. */
export function toSpeech(markdown: string): string {
  return sayNames(markdown
    .replace(/```[\s\S]*?```/g, ' ')                 // blocos de código não se leem
    .replace(/\[(?:fontes?|source)\s*:[^\]]*\]/gi, ' ') // citações [fonte: X]
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')            // imagens
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')          // links: fica o texto
    .replace(/https?:\/\/\S+/g, ' ')                  // endereços soltos
    .replace(/^\s{0,3}#{1,6}\s+(.*)$/gm, '$1.')       // títulos viram frase
    .replace(/^\s*[-*+]\s+(.*)$/gm, '$1;')            // itens de lista: pausa curta
    .replace(/^\s*\d+[.)]\s+(.*)$/gm, '$1;')
    .replace(/^\s*>\s?/gm, '')
    .replace(/(\*\*|__|\*|_|~~|`)/g, '')
    .replace(/\|/g, ', ')
    .replace(/([.;!?:])\s*[.;]/g, '$1')
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .trim())
}

/**
 * Divide em trechos curtos, cortando em fim de frase (ou vírgula, ou espaço, se a frase for longa).
 * O Chrome interrompe falas longas (~15 s) sem aviso. `first` limita o primeiro trecho: quanto
 * menor, mais cedo a voz começa. Ponto dentro de número ("1.500") não termina frase.
 */
export function speechChunks(text: string, max = 220, first = max): string[] {
  const sentences = text.match(/.+?(?:[.!?;]+(?=\s|$)|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? []
  const out: string[] = []
  for (let s of sentences) {
    const last = out.at(-1)
    if (last !== undefined && last.length + s.length + 1 <= (out.length === 1 ? first : max)) { out[out.length - 1] = `${last} ${s}`; continue }
    for (let limit = out.length ? max : first; s.length > limit; limit = max) {
      const window = s.slice(0, limit)
      const comma = window.lastIndexOf(', ') + 1, space = window.lastIndexOf(' ')
      const cut = comma > limit * 0.4 ? comma : space > 0 ? space : limit
      out.push(s.slice(0, cut).trim()); s = s.slice(cut).trim()
    }
    if (s) out.push(s)
  }
  return out
}
