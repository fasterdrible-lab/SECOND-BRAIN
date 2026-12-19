import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { makePdf } from '../helpers/makePdf'
import { BOB, entrar, irPara } from './helpers'

// Upload pelo build de produção (next start + proxy): confirma que o pdf.js funciona dentro do bundle
// e que os limites valem no servidor real, não só nos testes de rota.
const arquivo = (page: Page) => page.getByLabel('Documento', { exact: true })

test.describe('upload de arquivos', () => {
  test('PDF válido é lido e vira fragmentos; PDF corrompido mostra erro claro', async ({ page }) => {
    await entrar(page, BOB)
    await irPara(page, 'Aprender')

    await arquivo(page).setInputFiles({
      name: 'ata-e2e.pdf', mimeType: 'application/pdf',
      buffer: makePdf(['Ata da reuniao de planejamento do segundo trimestre', 'Metas e responsaveis definidos']),
    })
    await expect(page.getByText(/"ata-e2e\.pdf" processado! \d+ fragmentos/)).toBeVisible({ timeout: 20_000 })

    await arquivo(page).setInputFiles({
      name: 'quebrado-e2e.pdf', mimeType: 'application/pdf',
      buffer: Buffer.concat([makePdf(['x']).subarray(0, 9), Buffer.alloc(300, 0x41)]),
    })
    await expect(page.getByText(/arquivo parece corrompido/)).toBeVisible({ timeout: 20_000 })
  })

  test('Word (.docx) feito no Word vira fragmento; .doc antigo explica como resolver', async ({ page }) => {
    await entrar(page, BOB)
    await irPara(page, 'Aprender')
    await expect(page.getByText('PDF, Word, ODT, TXT, MD, CSV ou HTML, até 8 MB')).toBeVisible()
    await expect(arquivo(page)).toHaveAttribute('accept', /\.docx/)
    const nome = `relatorio-e2e-${test.info().project.name}.docx`
    await arquivo(page).setInputFiles({ name: nome, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: readFileSync('tests/fixtures/sintetico.docx') })
    await expect(page.getByText(new RegExp(`"${nome.replace('.', '\\.')}" processado! \\d+ fragmento`))).toBeVisible({ timeout: 20_000 })
    await irPara(page, 'Memória')
    await page.getByLabel('Buscar na memória').fill(nome)
    await expect(page.getByText(/Documento sintético de teste: ação, coração e informação\./)).toBeVisible()

    await irPara(page, 'Aprender')
    await arquivo(page).setInputFiles({ name: 'antigo.doc', mimeType: 'application/msword', buffer: Buffer.from('conteúdo qualquer') })
    await expect(page.getByText(/salve como \.docx ou \.pdf/)).toBeVisible({ timeout: 20_000 })
  })

  test('acima do limite → 413 no servidor real, inclusive acima dos 10 MB do proxy', async ({ page, isMobile }) => {
    test.skip(isMobile, 'só API: não depende da tela')
    await entrar(page, BOB)
    for (const mb of [9, 12]) {
      const res = await page.request.post('/api/upload', {
        multipart: { file: { name: `grande-${mb}.txt`, mimeType: 'text/plain', buffer: Buffer.alloc(mb * 1024 * 1024, 0x61) } },
      })
      expect(res.status(), `${mb} MB`).toBe(413)
      expect((await res.json()).error).toMatch(/limite de 8 MB/)
    }
  })
})
