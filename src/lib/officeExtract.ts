// Texto de documentos de escritório (.docx do Word, .odt do LibreOffice), sem dependência nova.
// Os dois são um ZIP com o texto num XML: lê o diretório central do ZIP, descompacta só o XML do
// texto (zlib do Node, com teto de tamanho contra "zip bomb") e transforma parágrafos em linhas.
import { inflateRawSync } from 'node:zlib'

export class OfficeError extends Error {
  constructor(readonly code: 'CORRUPTED' | 'ENCRYPTED' | 'TOO_LARGE', message: string) { super(message); this.name = 'OfficeError' }
}

const EOCD = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50

/** Conteúdo de um arquivo dentro do ZIP, ou null se não existir. `maxBytes` limita o tamanho descompactado. */
export function readZipEntry(zip: Uint8Array, name: string, maxBytes: number): Buffer | null {
  const buf = Buffer.from(zip.buffer, zip.byteOffset, zip.byteLength)
  // Fim do diretório central: nos últimos 22 + 65535 bytes (comentário do ZIP).
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65_535); i--) {
    if (buf.readUInt32LE(i) === EOCD) { eocd = i; break }
  }
  if (eocd < 0) throw new OfficeError('CORRUPTED', 'não é um ZIP')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== CENTRAL) throw new OfficeError('CORRUPTED', 'diretório do ZIP inválido')
    const flags = buf.readUInt16LE(p + 8)
    const method = buf.readUInt16LE(p + 10)
    const compSize = buf.readUInt32LE(p + 20)
    const size = buf.readUInt32LE(p + 24)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    const entry = buf.toString('utf8', p + 46, p + 46 + nameLen)
    p += 46 + nameLen + extraLen + commentLen
    if (entry !== name) continue
    if (flags & 1) throw new OfficeError('ENCRYPTED', 'ZIP cifrado')
    if (size > maxBytes) throw new OfficeError('TOO_LARGE', 'texto grande demais')
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== LOCAL) throw new OfficeError('CORRUPTED', 'entrada do ZIP inválida')
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const data = buf.subarray(start, start + compSize)
    if (data.length !== compSize) throw new OfficeError('CORRUPTED', 'ZIP truncado')
    if (method === 0) return Buffer.from(data)
    if (method !== 8) throw new OfficeError('CORRUPTED', `compressão ${method} não suportada`)
    try { return inflateRawSync(data, { maxOutputLength: maxBytes }) }
    catch (e) {
      if ((e as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE') throw new OfficeError('TOO_LARGE', 'texto grande demais')
      throw new OfficeError('CORRUPTED', 'falha ao descompactar')
    }
  }
  return null
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decodeEntities = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] === '#') {
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
  }
  return ENTITIES[e.toLowerCase()] ?? m
})

/** XML do Word → texto: um parágrafo por linha; tabulação e quebra de linha preservadas. */
export function docxXmlToText(xml: string): string {
  return decodeEntities(xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:(br|cr)\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:delText\b[^>]*>[\s\S]*?<\/w:delText>/g, '') // texto apagado com "controlar alterações"
    .replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** XML do LibreOffice (.odt) → texto. */
export function odtXmlToText(xml: string): string {
  return decodeEntities(xml
    .replace(/<text:tab\/>/g, '\t')
    .replace(/<text:line-break\/>/g, '\n')
    .replace(/<text:s(?: text:c="(\d+)")?\/>/g, (_, n?: string) => ' '.repeat(Math.min(Number(n ?? 1), 50)))
    .replace(/<\/text:(p|h)>/g, '\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** Texto do documento. `maxXmlBytes` limita o XML descompactado. */
export function extractOfficeText(bytes: Uint8Array, kind: 'docx' | 'odt', maxXmlBytes: number): string {
  const xml = readZipEntry(bytes, kind === 'docx' ? 'word/document.xml' : 'content.xml', maxXmlBytes)
  if (!xml) throw new OfficeError('CORRUPTED', 'documento sem o texto principal')
  return (kind === 'docx' ? docxXmlToText : odtXmlToText)(xml.toString('utf8'))
}
