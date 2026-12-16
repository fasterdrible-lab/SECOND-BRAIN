import { expect, test, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// Tarefa 2.1 — logotipo oficial (docs/design/logo-oficial.png) nas telas, no ícone do app e no favicon.
const SENHA = 'Senha-Teste-123'
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')

// Conteúdo dos arquivos oficiais, gerados de docs/design/logo-oficial.png. Se alguém trocar ou
// reverter um deles, o teste acusa; ao gerar de novo de propósito, atualize os valores aqui.
const OFICIAL = {
  '/logo.png': '14ccf01d870f1c25dab4d1bc76ff7adda8fec6e6d1070891b81a1032137d1227',
  '/icons/icon-512x512.png': '288113adb4f9b5e31a4f155d16ba8330e5c0af168878923a77fdaf1cdc5dd298',
  '/icons/icon-192x192.png': 'f13c082d544b6e35cd1943a7acba934b36f70cfffa6d2fc5a24e46bfa1a9c44e',
  '/favicon.ico': '26087af32e8c9759c4f4be5d4332fe6459a557076ebe56e691ceea1798f385ae',
}

/** Dimensões de um PNG lidas do cabeçalho IHDR. */
function pngSize(b: Buffer) {
  expect(b.subarray(1, 4).toString('ascii')).toBe('PNG')
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }
}

async function logoCarregado(page: Page) {
  const logo = page.getByRole('img', { name: 'Second Brain' }).first()
  await expect(logo).toBeVisible()
  // A imagem baixou e decodificou (não é o ícone de imagem quebrada).
  expect(await logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0)
}

test.describe('logotipo oficial', () => {
  test('os arquivos servidos são os oficiais', async ({ request }) => {
    for (const [path, hash] of Object.entries(OFICIAL)) {
      const res = await request.get(path)
      expect(res.status(), path).toBe(200)
      expect(sha(await res.body()), path).toBe(hash)
    }
    expect(pngSize(await (await request.get('/logo.png')).body())).toEqual({ w: 256, h: 256 })
    expect(sha(readFileSync('docs/design/logo-oficial.png')), 'original guardado no repositório')
      .toBe('d5f6f6337596d0cebb3b7ed04f8adea50fd2532c3e1043284e4e126c974a2d81')
  })

  test('aparece no login, no cadastro e no app logado', async ({ page }) => {
    await page.goto('/login')
    await logoCarregado(page)
    await page.goto('/register')
    await logoCarregado(page)
    await page.goto('/login')
    await page.getByPlaceholder('E-mail').fill('alice.sintetica@example.test')
    await page.getByPlaceholder('Senha', { exact: true }).fill(SENHA)
    await page.locator('form').getByRole('button', { name: 'Entrar' }).click()
    await page.waitForURL('/')
    await logoCarregado(page)
  })

  test('manifesto: cores da marca e todos os ícones no tamanho declarado', async ({ request }) => {
    const manifest = await (await request.get('/manifest.json')).json() as {
      theme_color: string; background_color: string; icons: { src: string; sizes: string }[]
    }
    expect(manifest.theme_color).toBe('#D9A441')
    expect(manifest.background_color).toBe('#080612')
    expect(manifest.icons).toHaveLength(8)
    for (const icon of manifest.icons) {
      const res = await request.get(icon.src)
      expect(res.status(), icon.src).toBe(200)
      const [w, h] = icon.sizes.split('x').map(Number)
      expect(pngSize(await res.body()), icon.src).toEqual({ w, h })
    }
  })

})
