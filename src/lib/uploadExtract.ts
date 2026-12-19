// Extração segura de texto de arquivos enviados (Tarefa 1.5).
// Tudo acontece em memória: nenhum arquivo temporário é gravado em disco, então não há o que limpar.
import { chunkText } from '@/lib/chunker'
import { logWarn } from '@/lib/safeLog'
import { extractOfficeText, OfficeError } from '@/lib/officeExtract'
import { DOCUMENT_KINDS, type UploadKind } from '@/lib/uploadFormats'

export interface UploadLimits {
  maxBytes: number
  maxPages: number
  maxChars: number
  maxFragments: number
  pdfTimeoutMs: number
}

// O proxy do Next guarda no máximo proxyClientMaxBodySize (20 MB em next.config.ts, igual ao nginx)
// e corta o resto SEM erro. O teto configurável fica abaixo disso; o padrão é 8 MB.
export const DEFAULT_UPLOAD_LIMITS: UploadLimits = {
  maxBytes: 8 * 1024 * 1024,
  maxPages: 200,
  maxChars: 500_000,
  maxFragments: 400,
  pdfTimeoutMs: 30_000,
}
const HARD_MAX_BYTES = 19.5 * 1024 * 1024

function positiveInt(raw: string | undefined, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback
}

export function getUploadLimits(env: NodeJS.ProcessEnv = process.env): UploadLimits {
  const d = DEFAULT_UPLOAD_LIMITS
  return {
    maxBytes: positiveInt(env.UPLOAD_MAX_BYTES, d.maxBytes, HARD_MAX_BYTES),
    maxPages: positiveInt(env.UPLOAD_MAX_PAGES, d.maxPages),
    maxChars: positiveInt(env.UPLOAD_MAX_CHARS, d.maxChars),
    maxFragments: positiveInt(env.UPLOAD_MAX_FRAGMENTS, d.maxFragments),
    pdfTimeoutMs: positiveInt(env.UPLOAD_PDF_TIMEOUT_MS, d.pdfTimeoutMs),
  }
}

export type UploadErrorCode =
  | 'TOO_LARGE' | 'UNSUPPORTED' | 'MISMATCH' | 'CORRUPTED' | 'ENCRYPTED'
  | 'TOO_MANY_PAGES' | 'TOO_MUCH_TEXT' | 'TOO_MANY_FRAGMENTS' | 'EMPTY' | 'TIMEOUT'

export const UPLOAD_ERROR_STATUS: Record<UploadErrorCode, number> = {
  TOO_LARGE: 413,
  TOO_MANY_PAGES: 413,
  TOO_MUCH_TEXT: 413,
  TOO_MANY_FRAGMENTS: 413,
  UNSUPPORTED: 415,
  MISMATCH: 415,
  CORRUPTED: 422,
  ENCRYPTED: 422,
  TIMEOUT: 422,
  EMPTY: 400,
}

export class UploadError extends Error {
  readonly code: UploadErrorCode
  constructor(code: UploadErrorCode, message: string) {
    super(message)
    this.name = 'UploadError'
    this.code = code
  }
}

export type { UploadKind } from '@/lib/uploadFormats'
const EXTENSIONS: Record<string, UploadKind> = DOCUMENT_KINDS
const SUPPORTED_MSG = 'Formato não suportado. Use .pdf, .docx (Word), .odt, .txt, .md, .csv ou .html'

export function kindFromName(name: string): UploadKind | null {
  const m = /\.([a-z0-9]+)$/i.exec(name)
  return m ? EXTENSIONS[m[1].toLowerCase()] ?? null : null
}

/** Nome exibido como fonte: só o nome-base, sem caracteres de controle, no máximo 200 caracteres. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, '').trim()
  if (!clean) return 'arquivo'
  return clean.length > 200 ? clean.slice(0, 200) : clean
}

// Assinaturas de formatos binários comuns: um .txt/.md que começa assim não é texto.
const BINARY_SIGNATURES: number[][] = [
  [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  [0x50, 0x4b, 0x03, 0x04],       // ZIP / DOCX / XLSX
  [0x89, 0x50, 0x4e, 0x47],       // PNG
  [0x47, 0x49, 0x46, 0x38],       // GIF
  [0xff, 0xd8, 0xff],             // JPEG
  [0x4d, 0x5a],                   // EXE (MZ)
  [0x7f, 0x45, 0x4c, 0x46],       // ELF
  [0x1f, 0x8b],                   // GZIP
  [0x52, 0x61, 0x72, 0x21],       // RAR
  [0x37, 0x7a, 0xbc, 0xaf],       // 7z
  [0xd0, 0xcf, 0x11, 0xe0],       // DOC/XLS antigos (OLE)
]

function startsWith(bytes: Uint8Array, sig: number[]): boolean {
  return bytes.length >= sig.length && sig.every((b, i) => bytes[i] === b)
}

function looksLikePdf(bytes: Uint8Array): boolean {
  // A especificação tolera lixo antes do cabeçalho; os leitores procuram %PDF- no primeiro 1 KB.
  const head = Buffer.from(bytes.subarray(0, 1024)).toString('latin1')
  return head.includes('%PDF-')
}

// Caracteres de controle que não aparecem em texto (fora TAB, LF, VT, FF, CR e ESC).
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000e-\u001a\u001c-\u001f]/

export function decodeText(bytes: Uint8Array): string {
  if (BINARY_SIGNATURES.some(sig => startsWith(bytes, sig))) {
    throw new UploadError('MISMATCH', 'O conteúdo do arquivo não é texto. Verifique a extensão.')
  }
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // Arquivos antigos do Windows (ANSI/Latin-1) ainda são texto legível.
    text = new TextDecoder('windows-1252').decode(bytes)
  }
  if (CONTROL_CHARS.test(text)) {
    throw new UploadError('MISMATCH', 'O conteúdo do arquivo não é texto. Verifique a extensão.')
  }
  return text.replace(/^﻿/, '')
}

function isPdfError(err: unknown, name: string): boolean {
  return typeof err === 'object' && err !== null && (err as { name?: unknown }).name === name
}

export async function extractPdfText(bytes: Uint8Array, limits: UploadLimits): Promise<{ text: string; pages: number }> {
  if (!looksLikePdf(bytes)) {
    throw new UploadError('MISMATCH', 'O conteúdo do arquivo não é um PDF. Verifique a extensão.')
  }
  const { PDFParse } = await import('pdf-parse')
  // Cópia: o pdf.js transfere (e esvazia) o buffer recebido.
  const parser = new PDFParse({ data: new Uint8Array(bytes), isEvalSupported: false })
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new UploadError('TIMEOUT', 'O PDF demorou demais para ser lido.')), limits.pdfTimeoutMs)
    })
    // Lê só até o limite de páginas; "total" informa quantas o documento tem.
    const result = await Promise.race([parser.getText({ first: limits.maxPages }), timeout])
    if (result.total > limits.maxPages) {
      throw new UploadError('TOO_MANY_PAGES', `O PDF tem ${result.total} páginas. O limite é ${limits.maxPages}.`)
    }
    // Junta as páginas sem os marcadores "-- N of M --" que a biblioteca insere.
    const text = result.pages.map(p => p.text.trim()).filter(Boolean).join('\n\n')
    return { text, pages: result.total }
  } catch (err) {
    if (err instanceof UploadError) throw err
    if (isPdfError(err, 'PasswordException')) {
      throw new UploadError('ENCRYPTED', 'PDF protegido por senha. Remova a proteção e envie de novo.')
    }
    // Só o tipo e a mensagem (sem conteúdo do arquivo): distingue PDF ruim de falha do leitor.
    logWarn('upload', err, 'PDF ilegível:')
    throw new UploadError('CORRUPTED', 'Não foi possível ler o PDF: o arquivo parece corrompido.')
  } finally {
    if (timer) clearTimeout(timer)
    await parser.destroy().catch(() => {})
  }
}

export interface PreparedUpload {
  fileName: string
  kind: UploadKind
  text: string
  chunks: string[]
  pages?: number
}

/** Valida e extrai o texto de um arquivo enviado. Lança UploadError com mensagem para o usuário. */
export async function prepareUpload(bytes: Uint8Array, originalName: string, limits: UploadLimits = getUploadLimits()): Promise<PreparedUpload> {
  const fileName = sanitizeFileName(originalName)
  const kind = kindFromName(fileName)
  if (!kind) {
    const old = /\.(doc|rtf|pages)$/i.test(fileName)
    throw new UploadError('UNSUPPORTED', old ? 'Formato antigo não suportado. Abra no Word ou no LibreOffice e salve como .docx ou .pdf.' : SUPPORTED_MSG)
  }
  if (bytes.byteLength > limits.maxBytes) throw tooLarge(limits)
  if (bytes.byteLength === 0) throw new UploadError('EMPTY', 'Arquivo vazio ou sem texto legível')

  let text: string
  let pages: number | undefined
  if (kind === 'pdf') {
    ({ text, pages } = await extractPdfText(bytes, limits))
  } else if (kind === 'docx' || kind === 'odt') {
    text = extractOffice(bytes, kind, limits)
  } else if (kind === 'html') {
    text = await htmlToText(decodeText(bytes))
  } else {
    if (looksLikePdf(bytes.subarray(0, 8))) throw new UploadError('MISMATCH', 'O conteúdo do arquivo é um PDF. Envie com a extensão .pdf')
    text = decodeText(bytes)
  }

  if (!text.trim()) {
    const extra = kind === 'pdf' ? ' (PDFs escaneados como imagem não têm texto)' : ''
    throw new UploadError('EMPTY', `Arquivo vazio ou sem texto legível${extra}`)
  }
  if (text.length > limits.maxChars) {
    throw new UploadError('TOO_MUCH_TEXT', `O arquivo tem ${text.length.toLocaleString('pt-BR')} caracteres. O limite é ${limits.maxChars.toLocaleString('pt-BR')}.`)
  }
  const chunks = chunkText(text)
  if (chunks.length === 0) throw new UploadError('EMPTY', 'Arquivo sem conteúdo suficiente')
  if (chunks.length > limits.maxFragments) {
    throw new UploadError('TOO_MANY_FRAGMENTS', `O arquivo geraria ${chunks.length} fragmentos. O limite é ${limits.maxFragments}.`)
  }
  return { fileName, kind, text, chunks, pages }
}

export function tooLarge(limits: UploadLimits): UploadError {
  const mb = (limits.maxBytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  return new UploadError('TOO_LARGE', `Arquivo acima do limite de ${mb} MB.`)
}

const OLE = [0xd0, 0xcf, 0x11, 0xe0]
const ZIP = [0x50, 0x4b, 0x03, 0x04]

function extractOffice(bytes: Uint8Array, kind: 'docx' | 'odt', limits: UploadLimits): string {
  const label = kind === 'docx' ? 'Word (.docx)' : '.odt'
  // Documento do Word protegido por senha é gravado no formato antigo (OLE), não em ZIP.
  if (startsWith(bytes, OLE)) throw new UploadError('ENCRYPTED', 'Documento protegido por senha ou no formato antigo (.doc). Remova a senha ou salve como .docx e envie de novo.')
  if (!startsWith(bytes, ZIP)) throw new UploadError('MISMATCH', `O conteúdo do arquivo não é um documento ${label}. Verifique a extensão.`)
  try {
    // O XML tem marcação além do texto: até 8x o teto de caracteres, para não recusar documento normal.
    return extractOfficeText(bytes, kind, limits.maxChars * 8)
  } catch (err) {
    if (err instanceof OfficeError) {
      if (err.code === 'ENCRYPTED') throw new UploadError('ENCRYPTED', 'Documento protegido por senha. Remova a proteção e envie de novo.')
      if (err.code === 'TOO_LARGE') throw new UploadError('TOO_MUCH_TEXT', `O documento tem texto demais. O limite é ${limits.maxChars.toLocaleString('pt-BR')} caracteres.`)
    }
    logWarn('upload', err, `${label} ilegível:`)
    throw new UploadError('CORRUPTED', `Não foi possível ler o documento ${label}: o arquivo parece corrompido.`)
  }
}

/** Texto visível de uma página HTML salva (sem scripts, estilos e menus de navegação). */
async function htmlToText(html: string): Promise<string> {
  const { JSDOM } = await import('jsdom')
  const doc = new JSDOM(html).window.document
  doc.querySelectorAll('script, style, noscript, template, nav, svg').forEach((e) => e.remove())
  doc.querySelectorAll('br').forEach((e) => e.replaceWith('\n'))
  doc.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6, tr, section, article').forEach((e) => e.append('\n'))
  return (doc.body?.textContent ?? '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}
