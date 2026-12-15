import { expect, test, type Page } from '@playwright/test'
import { makePdf } from '../helpers/makePdf'

// Upload pelo build de produção (next start + proxy): confirma que o pdf.js funciona dentro do bundle
// e que os limites valem no servidor real, não só nos testes de rota.
const SENHA = 'Senha-Teste-123'
const BOB = 'bob.sintetico@example.test'

async function entrar(page: Page) {
  await page.goto('/login')
  await page.getByPlaceholder('seu@email.com').fill(BOB)
  await page.getByPlaceholder('••••••••').fill(SENHA)
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/$/)
}

const arquivo = (page: Page) => page.locator('input[type="file"][accept=".txt,.md,.pdf"]')

test.describe('upload de arquivos', () => {
  test('PDF válido é lido e vira fragmentos; PDF corrompido mostra erro claro', async ({ page }) => {
    await entrar(page)
    await page.getByRole('button', { name: 'Aprender', exact: true }).click()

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

  test('acima do limite → 413 no servidor real, inclusive acima dos 10 MB do proxy', async ({ page, isMobile }) => {
    test.skip(isMobile, 'só API: não depende da tela')
    await entrar(page)
    for (const mb of [9, 12]) {
      const res = await page.request.post('/api/upload', {
        multipart: { file: { name: `grande-${mb}.txt`, mimeType: 'text/plain', buffer: Buffer.alloc(mb * 1024 * 1024, 0x61) } },
      })
      expect(res.status(), `${mb} MB`).toBe(413)
      expect((await res.json()).error).toMatch(/limite de 8 MB/)
    }
  })
})
