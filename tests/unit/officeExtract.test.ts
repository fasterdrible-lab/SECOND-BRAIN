// Word (.docx), LibreOffice (.odt) e HTML no envio de documentos.
// sintetico*.docx/.odt foram gerados pelo Microsoft Word 16 (texto inventado), não montados à mão.
import { readFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { docxXmlToText, readZipEntry } from '@/lib/officeExtract'
import { DEFAULT_UPLOAD_LIMITS, prepareUpload, UploadError, type UploadErrorCode } from '@/lib/uploadExtract'

const fixture = (n: string) => new Uint8Array(readFileSync(`tests/fixtures/${n}`))
const enc = (s: string) => new TextEncoder().encode(s)
async function codeOf(p: Promise<unknown>): Promise<UploadErrorCode | 'OK'> {
  try { await p; return 'OK' } catch (e) { if (e instanceof UploadError) return e.code; throw e }
}

/** ZIP mínimo (uma entrada, deflate) para casos que o Word não gera: bomba, cifrado, sem texto. */
function zip(name: string, content: Buffer, op: { flags?: number; declaredSize?: number } = {}): Uint8Array {
  const data = deflateRawSync(content)
  const n = Buffer.from(name)
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(op.flags ?? 0, 6); local.writeUInt16LE(8, 8)
  local.writeUInt32LE(data.length, 18); local.writeUInt32LE(op.declaredSize ?? content.length, 22); local.writeUInt16LE(n.length, 26)
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(op.flags ?? 0, 8); central.writeUInt16LE(8, 10)
  central.writeUInt32LE(data.length, 20); central.writeUInt32LE(op.declaredSize ?? content.length, 24); central.writeUInt16LE(n.length, 28); central.writeUInt32LE(0, 42)
  const cdStart = 30 + n.length + data.length
  const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10)
  eocd.writeUInt32LE(46 + n.length, 12); eocd.writeUInt32LE(cdStart, 16)
  return new Uint8Array(Buffer.concat([local, n, data, central, n, eocd]))
}

describe('Word e LibreOffice (arquivos reais do Word)', () => {
  it('.docx: parágrafos, acentos, tabulação, quebra de linha e tabela', async () => {
    const r = await prepareUpload(fixture('sintetico.docx'), 'Relatório.docx', DEFAULT_UPLOAD_LIMITS)
    expect(r.kind).toBe('docx')
    expect(r.text).toContain('Documento sintético de teste: ação, coração e informação.')
    expect(r.text).toContain('tabulação:\taqui e quebra\nde linha.')
    for (const c of ['Célula A1', 'Célula B2', 'Último parágrafo sintético, depois da tabela.']) expect(r.text).toContain(c)
    expect(r.text).not.toMatch(/<w:|&amp;/)
  })

  it('.odt: mesmo documento salvo pelo Word como ODT', async () => {
    const r = await prepareUpload(fixture('sintetico.odt'), 'notas.odt', DEFAULT_UPLOAD_LIMITS)
    expect(r.kind).toBe('odt')
    expect(r.text).toContain('Documento sintético de teste: ação, coração e informação.')
    expect(r.text).toContain('Célula B2')
    expect(r.text).not.toMatch(/<text:/)
  })

  it('.docx protegido por senha → explica como resolver', async () => {
    await expect(prepareUpload(fixture('sintetico-senha.docx'), 'x.docx', DEFAULT_UPLOAD_LIMITS)).rejects.toMatchObject({ code: 'ENCRYPTED', message: expect.stringMatching(/senha/) })
  })

  it('.doc antigo → pede para salvar como .docx', async () => {
    await expect(prepareUpload(enc('x'), 'antigo.doc', DEFAULT_UPLOAD_LIMITS)).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/salve como \.docx/) })
  })

  it('extensão .docx com conteúdo que não é documento', async () => {
    expect(await codeOf(prepareUpload(enc('texto qualquer longo o bastante para virar fragmento.'), 'falso.docx', DEFAULT_UPLOAD_LIMITS))).toBe('MISMATCH')
    expect(await codeOf(prepareUpload(fixture('sintetico.docx'), 'trocado.odt', DEFAULT_UPLOAD_LIMITS))).toBe('CORRUPTED') // ZIP sem content.xml
  })

  it('ZIP corrompido ou truncado → CORRUPTED, sem travar', async () => {
    const doc = fixture('sintetico.docx')
    expect(await codeOf(prepareUpload(doc.subarray(0, 4000), 'cortado.docx', DEFAULT_UPLOAD_LIMITS))).toBe('CORRUPTED')
  })

  it('"zip bomb": texto descompactado acima do teto é recusado sem descompactar tudo', async () => {
    const enorme = Buffer.alloc(5_000_000, 'a')
    const bomba = zip('word/document.xml', enorme, { declaredSize: 100 }) // mente o tamanho no cabeçalho
    expect(await codeOf(prepareUpload(bomba, 'bomba.docx', { ...DEFAULT_UPLOAD_LIMITS, maxChars: 100_000 }))).toBe('TOO_MUCH_TEXT')
  })

  it('ZIP cifrado (flag do ZIP) → ENCRYPTED', () => {
    expect(() => readZipEntry(zip('word/document.xml', Buffer.from('<w:p/>'), { flags: 1 }), 'word/document.xml', 1000)).toThrow(/cifrado/)
  })

  it('texto apagado com "controlar alterações" não entra; entidades são decodificadas', () => {
    expect(docxXmlToText('<w:p><w:r><w:t>Fica &amp; vale &#233;</w:t></w:r><w:r><w:delText>apagado</w:delText></w:r></w:p>')).toBe('Fica & vale é')
  })
})

describe('HTML', () => {
  it('página salva: só o texto visível, sem scripts, estilos e menus', async () => {
    const html = `<!doctype html><html><head><style>p{color:red}</style><script>alert('x')</script></head><body>
      <nav>Início | Contato</nav><h1>Título sintético</h1><p>Primeiro parágrafo com <b>negrito</b> &amp; acento: ção.</p><p>Segundo parágrafo.</p></body></html>`
    const r = await prepareUpload(enc(html), 'pagina.html', DEFAULT_UPLOAD_LIMITS)
    expect(r.text).toBe('Título sintético\nPrimeiro parágrafo com negrito & acento: ção.\nSegundo parágrafo.')
  }, 30_000) // a primeira carga do jsdom leva alguns segundos
})

describe('CSV', () => {
  it('é lido como texto', async () => {
    const r = await prepareUpload(enc('nome;nota\nAlice sintética;10\nBob sintético;9\nlinha extra para passar de cinquenta caracteres'), 'notas.csv', DEFAULT_UPLOAD_LIMITS)
    expect(r.text).toContain('Alice sintética;10')
  })
})
