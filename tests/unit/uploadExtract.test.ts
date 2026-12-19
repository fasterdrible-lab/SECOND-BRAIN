// Extração segura de upload (Tarefa 1.5): limites, extensão x conteúdo, PDF corrompido/protegido.
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_UPLOAD_LIMITS, getUploadLimits, kindFromName, prepareUpload, sanitizeFileName, UploadError,
  type UploadErrorCode, type UploadLimits,
} from '@/lib/uploadExtract'
import { makePdf } from '../helpers/makePdf'

const enc = (s: string) => new TextEncoder().encode(s)
const L = (over: Partial<UploadLimits> = {}): UploadLimits => ({ ...DEFAULT_UPLOAD_LIMITS, ...over })
const TEXTO = 'O segundo cérebro guarda ideias, reuniões e decisões para consulta futura. '

async function codeOf(p: Promise<unknown>): Promise<UploadErrorCode | 'OK'> {
  try { await p; return 'OK' } catch (e) {
    if (e instanceof UploadError) return e.code
    throw e
  }
}

describe('limites configuráveis', () => {
  it('usa os padrões sem variáveis', () => {
    expect(getUploadLimits({} as NodeJS.ProcessEnv)).toEqual(DEFAULT_UPLOAD_LIMITS)
  })
  it('lê as variáveis e ignora valores inválidos', () => {
    const l = getUploadLimits({ UPLOAD_MAX_BYTES: '1000', UPLOAD_MAX_PAGES: '3', UPLOAD_MAX_CHARS: 'abc', UPLOAD_MAX_FRAGMENTS: '-5' } as unknown as NodeJS.ProcessEnv)
    expect(l).toMatchObject({ maxBytes: 1000, maxPages: 3, maxChars: DEFAULT_UPLOAD_LIMITS.maxChars, maxFragments: DEFAULT_UPLOAD_LIMITS.maxFragments })
  })
  it('não deixa o limite de bytes passar do que o proxy do Next e o nginx entregam inteiro (20 MB)', () => {
    const l = getUploadLimits({ UPLOAD_MAX_BYTES: String(50 * 1024 * 1024) } as unknown as NodeJS.ProcessEnv)
    expect(l.maxBytes).toBeLessThan(20 * 1024 * 1024)
  })
})

describe('nome e extensão', () => {
  it.each([
    ['notas.txt', 'text'], ['LEIA.MD', 'text'], ['a.markdown', 'text'], ['livro.PDF', 'pdf'],
    ['foto.png', null], ['semextensao', null], ['x.pdf.exe', null], ['planilha.xlsx', null],
  ])('%s → %s', (name, kind) => expect(kindFromName(name)).toBe(kind))

  it('limpa caminho, controles e tamanho', () => {
    expect(sanitizeFileName('C:\\Users\\x\\..\\segredo.txt')).toBe('segredo.txt')
    expect(sanitizeFileName('../../etc/passwd.md')).toBe('passwd.md')
    expect(sanitizeFileName('a\u0000b\nc\u202Etxt.md')).toBe('abctxt.md')
    expect(sanitizeFileName('x'.repeat(500) + '.txt')).toHaveLength(200)
    expect(sanitizeFileName('')).toBe('arquivo')
  })
})

describe('arquivos válidos', () => {
  it('TXT válido (UTF-8 com BOM)', async () => {
    const r = await prepareUpload(enc('\uFEFF' + TEXTO), 'notas.txt', L())
    expect(r.kind).toBe('text')
    expect(r.text.startsWith('O segundo')).toBe(true)
    expect(r.chunks.length).toBe(1)
  })
  it('Markdown válido', async () => {
    const r = await prepareUpload(enc('# Título\n\n- item **um**\n- item dois\n\n' + TEXTO), 'leia.md', L())
    expect(r.text).toContain('# Título')
  })
  it('TXT em Latin-1 (Windows antigo) continua legível', async () => {
    const frase = 'Reunião de decisões: ação já aprovada pela coordenação, com prazos e responsáveis definidos.'
    const r = await prepareUpload(Buffer.from(frase, 'latin1'), 'antigo.txt', L())
    expect(r.text).toBe(frase)
  })
  it('PDF válido: texto de todas as páginas, sem marcadores da biblioteca', async () => {
    const r = await prepareUpload(makePdf(['Primeira pagina sobre projetos', 'Segunda pagina sobre metas']), 'doc.pdf', L())
    expect(r.kind).toBe('pdf')
    expect(r.pages).toBe(2)
    expect(r.text).toContain('Primeira pagina sobre projetos')
    expect(r.text).toContain('Segunda pagina sobre metas')
    expect(r.text).not.toMatch(/-- \d+ of \d+ --/)
  })
})

describe('arquivos recusados', () => {
  it('formato não suportado', async () => {
    expect(await codeOf(prepareUpload(enc(TEXTO), 'foto.png', L()))).toBe('UNSUPPORTED')
  })
  it('acima do limite de tamanho', async () => {
    expect(await codeOf(prepareUpload(enc(TEXTO), 'a.txt', L({ maxBytes: 10 })))).toBe('TOO_LARGE')
  })
  it('vazio ou só espaços', async () => {
    expect(await codeOf(prepareUpload(new Uint8Array(), 'a.txt', L()))).toBe('EMPTY')
    expect(await codeOf(prepareUpload(enc('   \n\t '), 'a.md', L()))).toBe('EMPTY')
  })
  it('PDF corrompido', async () => {
    const pdf = makePdf(['texto'])
    const quebrado = Buffer.concat([pdf.subarray(0, 9), Buffer.alloc(200, 0x41)])
    expect(await codeOf(prepareUpload(quebrado, 'a.pdf', L()))).toBe('CORRUPTED')
  })
  it('PDF protegido por senha', async () => {
    expect(await codeOf(prepareUpload(makePdf(['segredo'], { encrypt: true }), 'a.pdf', L()))).toBe('ENCRYPTED')
  })
  it('PDF acima do limite de páginas', async () => {
    const pdf = makePdf(Array.from({ length: 6 }, (_, i) => `pagina ${i + 1}`))
    expect(await codeOf(prepareUpload(pdf, 'a.pdf', L({ maxPages: 5 })))).toBe('TOO_MANY_PAGES')
    expect(await codeOf(prepareUpload(pdf, 'a.pdf', L({ maxPages: 6 })))).toBe('OK')
  })
  it('texto extraído acima do limite', async () => {
    expect(await codeOf(prepareUpload(enc(TEXTO.repeat(20)), 'a.txt', L({ maxChars: 1000 })))).toBe('TOO_MUCH_TEXT')
  })
  it('fragmentos acima do limite', async () => {
    expect(await codeOf(prepareUpload(enc(TEXTO.repeat(200)), 'a.txt', L({ maxFragments: 3 })))).toBe('TOO_MANY_FRAGMENTS')
  })

  describe('extensão incompatível com o conteúdo', () => {
    it.each([
      ['PDF renomeado para .txt', makePdf(['x']), 'a.txt'],
      ['PNG renomeado para .md', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), 'a.md'],
      ['DOCX/ZIP renomeado para .txt', Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from(TEXTO)]), 'a.txt'],
      ['EXE renomeado para .txt', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64, 0x90)]), 'a.txt'],
      ['binário qualquer com bytes nulos', Buffer.concat([Buffer.from('abc'), Buffer.alloc(16, 0), Buffer.from('def')]), 'a.txt'],
      ['texto renomeado para .pdf', enc(TEXTO), 'a.pdf'],
      ['PNG renomeado para .pdf', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'a.pdf'],
    ])('%s', async (_, bytes, name) => {
      expect(await codeOf(prepareUpload(bytes, name, L()))).toBe('MISMATCH')
    })
  })
})
