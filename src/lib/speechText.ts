// Texto para a voz do SB (Tarefa 12.3): a resposta vem em Markdown, com citações [fonte: …].
// Lido em voz alta, isso vira "asterisco asterisco…"; aqui sobra só o que se fala.

/** Markdown → texto corrido para síntese de voz. */
export function toSpeech(markdown: string): string {
  return markdown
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
    .trim()
}

/**
 * Divide em trechos curtos, cortando em fim de frase. O Chrome interrompe falas longas
 * (~15 s) sem aviso; trechos de até ~220 caracteres evitam isso.
 */
export function speechChunks(text: string, max = 220): string[] {
  const sentences = text.match(/[^.!?;]+[.!?;]*/g)?.map((s) => s.trim()).filter(Boolean) ?? []
  const out: string[] = []
  for (const s of sentences) {
    const last = out.at(-1)
    if (last !== undefined && last.length + s.length + 1 <= max) out[out.length - 1] = `${last} ${s}`
    else if (s.length <= max) out.push(s)
    else for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max).trim())
  }
  return out
}
