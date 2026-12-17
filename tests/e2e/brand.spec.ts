import { expect, test, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'

// Logotipo: o "S" dos mockups (decisão do proprietário em 2026-12-16), nas telas, no ícone do app e no favicon.
const SENHA = 'Senha-Teste-123'
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')

// Conteúdo dos arquivos oficiais, gerados por scripts/dev/gerar-logo.py. Se alguém trocar ou
// reverter um deles, o teste acusa; ao gerar de novo de propósito, atualize os valores aqui.
const OFICIAL = {
  '/logo.png': '7478d52cd937c38dea39ece413b0b13163de99adff4db7ff32acbb5f12c2208f',
  '/icons/icon-512x512.png': '744ad3e16c42e56e74535b342d6a9379c882a9d954fb5c6bf41d7e59857a35f8',
  '/icons/icon-192x192.png': 'cca913bd416523102c2414076da2b81dbc8c73fcc03bc3ec64ffb427673b5e54',
  '/favicon.ico': 'c04149e04a166510328f71b85b5e6eaba36baa2751fd435c0bf97a9fc5c4a077',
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
    // Os SVG usados nas telas (sem hash: o fim de linha muda entre Windows e servidor).
    for (const svg of ['/logo.svg', '/logo-s.svg']) {
      const res = await request.get(svg)
      expect(res.status(), svg).toBe(200)
      expect(res.headers()['content-type'], svg).toContain('image/svg+xml')
      expect(await res.text(), svg).toContain('<title>Second Brain</title>')
    }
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
