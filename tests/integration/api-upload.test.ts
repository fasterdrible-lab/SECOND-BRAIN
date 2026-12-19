// POST /api/upload (Tarefa 1.5): os 7 casos obrigatórios pela rota real, com banco de teste.
// Sem chaves de IA no ambiente de teste: embeddings e tópicos ficam vazios, nada sai para a rede.
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/upload/route'
import { deleteFragment, readKnowledgeLight } from '@/lib/knowledge'
import { makePdf } from '../helpers/makePdf'
import { USERS } from './helpers'

const TEXTO = 'O segundo cérebro guarda ideias, reuniões e decisões para consulta futura. '

function upload(bytes: Uint8Array | string, name: string, headers: Record<string, string> = {}) {
  const form = new FormData()
  form.set('file', new File([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], name))
  const h = new Headers({ 'x-user-id': USERS.bob.id, ...headers })
  return POST(new NextRequest('http://localhost/api/upload', { method: 'POST', headers: h, body: form }))
}

const fragmentos = async () => (await readKnowledgeLight(USERS.bob.id)).fragments

async function limpar(source: string) {
  for (const f of await fragmentos()) if (f.source === source) await deleteFragment(f.id, USERS.bob.id)
}

afterEach(() => vi.unstubAllEnvs())

describe('upload aceito', () => {
  it.each([
    ['PDF válido', () => makePdf(['Ata da reuniao de planejamento', 'Metas do trimestre e responsaveis']), 'ata.pdf', 'Metas do trimestre'],
    ['TXT válido', () => TEXTO.repeat(3), 'notas.txt', 'segundo cérebro'],
    ['Markdown válido', () => '# Projeto\n\n- prazo em março\n\n' + TEXTO, 'projeto.md', '# Projeto'],
    ['Word (.docx) feito no Word', () => new Uint8Array(readFileSync('tests/fixtures/sintetico.docx')), 'sintetico.docx', 'ação, coração e informação'],
    ['LibreOffice (.odt)', () => new Uint8Array(readFileSync('tests/fixtures/sintetico.odt')), 'sintetico.odt', 'Célula B2'],
  ])('%s → 200 e fragmentos salvos com o nome do arquivo', async (_, make, name, trecho) => {
    const res = await upload(make(), name)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ fileName: name })
    expect(body.saved).toBeGreaterThan(0)
    const salvos = (await fragmentos()).filter(f => f.source === name)
    expect(salvos).toHaveLength(body.saved)
    expect(salvos.map(f => f.text).join(' ')).toContain(trecho)
    expect(salvos[0]).toMatchObject({ sourceType: 'file' })
    await limpar(name)
  })

  it('nome com caminho vira só o nome-base', async () => {
    const res = await upload(TEXTO.repeat(2), '../../etc/segredo.txt')
    expect(res.status).toBe(200)
    expect((await res.json()).fileName).toBe('segredo.txt')
    await limpar('segredo.txt')
  })
})

describe('upload recusado: status certo, mensagem clara e NADA salvo', () => {
  const pdfQuebrado = () => Buffer.concat([makePdf(['x']).subarray(0, 9), Buffer.alloc(300, 0x41)])
  it.each([
    ['arquivo corrompido', pdfQuebrado, 'quebrado.pdf', 422, /corrompido/],
    ['PDF protegido por senha', () => makePdf(['x'], { encrypt: true }), 'senha.pdf', 422, /senha/],
    ['formato não suportado', () => TEXTO, 'planilha.xlsx', 415, /Formato não suportado/],
    ['extensão .txt com conteúdo PDF', () => makePdf(['x']), 'disfarce.txt', 415, /PDF/],
    ['extensão .pdf com conteúdo de texto', () => TEXTO, 'falso.pdf', 415, /não é um PDF/],
    ['extensão .md com conteúdo binário (PNG)', () => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), 'imagem.md', 415, /não é texto/],
    ['arquivo vazio', () => '', 'vazio.txt', 400, /vazio/],
  ])('%s → %i', async (_, make, name, status, msg) => {
    const antes = (await fragmentos()).length
    const res = await upload(make(), name)
    expect(res.status).toBe(status)
    const { error } = await res.json()
    expect(error).toMatch(msg)
    expect(error).not.toMatch(/Exception|at |stack|pdf\.js/i)
    expect((await fragmentos()).length).toBe(antes)
  })

  it('arquivo acima do limite → 413 (pelo tamanho do arquivo)', async () => {
    vi.stubEnv('UPLOAD_MAX_BYTES', '1000')
    const antes = (await fragmentos()).length
    const res = await upload(TEXTO.repeat(30), 'grande.txt')
    expect(res.status).toBe(413)
    expect((await res.json()).error).toMatch(/limite/)
    expect((await fragmentos()).length).toBe(antes)
  })

  it('arquivo acima do limite → 413 já pelo Content-Length, sem ler o corpo', async () => {
    vi.stubEnv('UPLOAD_MAX_BYTES', '1000')
    const req = new NextRequest('http://localhost/api/upload', {
      method: 'POST',
      headers: { 'x-user-id': USERS.bob.id, 'content-length': String(5 * 1024 * 1024), 'content-type': 'multipart/form-data; boundary=x' },
      body: 'nao deve ser lido',
    })
    const spy = vi.spyOn(req, 'formData')
    const res = await POST(req)
    expect(res.status).toBe(413)
    expect(spy).not.toHaveBeenCalled()
  })

  it('PDF acima do limite de páginas → 413', async () => {
    vi.stubEnv('UPLOAD_MAX_PAGES', '3')
    const res = await upload(makePdf(['a', 'b', 'c', 'd']), 'longo.pdf')
    expect(res.status).toBe(413)
    expect((await res.json()).error).toMatch(/4 páginas/)
  })

  it('corpo que não é multipart → 400 sem exceção', async () => {
    const req = new NextRequest('http://localhost/api/upload', {
      method: 'POST', headers: { 'x-user-id': USERS.bob.id, 'content-type': 'application/json' }, body: '{}',
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })
})
