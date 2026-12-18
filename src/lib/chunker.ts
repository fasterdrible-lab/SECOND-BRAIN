const CHUNK_SIZE = 1500 // ~375 tokens, seguro para embeddings
const CHUNK_OVERLAP = 200

/**
 * Divide o texto em pedaços de até CHUNK_SIZE caracteres. Corta de preferência em fim de parágrafo,
 * depois em fim de frase, depois entre palavras: nunca no meio de uma palavra (salvo uma "palavra"
 * maior que o pedaço inteiro). Cada pedaço repete cerca de CHUNK_OVERLAP caracteres do anterior,
 * começando sempre no início de uma frase ou de uma palavra.
 */
export function chunkText(text: string): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()

  if (cleaned.length <= CHUNK_SIZE) {
    return cleaned.length > 50 ? [cleaned] : []
  }

  const chunks: string[] = []
  let start = 0

  while (start < cleaned.length) {
    let end = Math.min(start + CHUNK_SIZE, cleaned.length)

    if (end < cleaned.length) {
      const half = start + CHUNK_SIZE / 2
      // Busca até end - 1 para o caractere do corte (". " ou "\n\n") caber no pedaço.
      const lastPara = cleaned.lastIndexOf('\n\n', end - 2)
      const lastPeriod = lastSentenceEnd(cleaned, start, end)
      const lastSpace = lastWhitespace(cleaned, start, end)

      if (lastPara > half) end = lastPara + 2
      else if (lastPeriod > half) end = lastPeriod + 1
      else if (lastSpace > start) end = lastSpace // palavra gigante sem espaço: corta no limite mesmo
    }

    const chunk = cleaned.slice(start, end).trim()
    if (chunk.length > 50) chunks.push(chunk)
    if (end >= cleaned.length) break

    start = overlapStart(cleaned, start, end)
  }

  return chunks
}

/** Posição do último ".", "!" ou "?" seguido de espaço (ou fim) antes de `end`. -1 se não houver. */
function lastSentenceEnd(s: string, start: number, end: number): number {
  for (let i = end - 1; i > start; i--) {
    if ('.!?'.includes(s[i]) && (i + 1 >= s.length || /\s/.test(s[i + 1]))) return i
  }
  return -1
}

/** Posição do último espaço/quebra antes de `end`. -1 se não houver. */
function lastWhitespace(s: string, start: number, end: number): number {
  for (let i = end; i > start; i--) if (/\s/.test(s[i])) return i
  return -1
}

/**
 * Onde começa o próximo pedaço: dentro dos últimos CHUNK_OVERLAP caracteres do atual, no primeiro
 * início de frase; se não houver, no primeiro início de palavra. Sem nenhum, começa onde o atual acabou.
 */
function overlapStart(s: string, start: number, end: number): number {
  const from = Math.max(start + 1, end - CHUNK_OVERLAP)
  const region = s.slice(from, end)
  const sentence = region.search(/(?<=[.!?])\s+\S/)
  if (sentence >= 0) return from + sentence + region.slice(sentence).search(/\S/)
  // Se `from` já cai no começo de uma palavra (antes dele há espaço), serve.
  if (/\s/.test(s[from - 1] ?? ' ') && /\S/.test(s[from] ?? '')) return from
  const word = region.search(/\s\S/)
  if (word >= 0) return from + word + 1
  return end
}
