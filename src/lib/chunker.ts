const CHUNK_SIZE = 1500 // ~375 tokens, seguro para embeddings
const CHUNK_OVERLAP = 200

export function chunkText(text: string): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()

  if (cleaned.length <= CHUNK_SIZE) {
    return cleaned.length > 50 ? [cleaned] : []
  }

  const chunks: string[] = []
  let start = 0

  while (start < cleaned.length) {
    let end = start + CHUNK_SIZE

    if (end < cleaned.length) {
      // Prefere quebrar em fim de parágrafo ou sentença
      const lastPara = cleaned.lastIndexOf('\n\n', end)
      const lastPeriod = cleaned.lastIndexOf('.', end)

      if (lastPara > start + CHUNK_SIZE / 2) {
        end = lastPara + 2
      } else if (lastPeriod > start + CHUNK_SIZE / 2) {
        end = lastPeriod + 1
      }
    }

    const chunk = cleaned.slice(start, end).trim()
    if (chunk.length > 50) chunks.push(chunk)

    start = end - CHUNK_OVERLAP
  }

  return chunks
}
