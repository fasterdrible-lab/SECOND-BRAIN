import { expect, test } from '@playwright/test'
import { ALICE, entrar, irPara } from './helpers'

// Grafo: filtros (período, só ligações fortes, ver ligações de um tema) e compartilhar como imagem.
// O desenho é canvas: confere os controles, o pedido ao servidor e a imagem baixada.
test.describe('grafo: filtros e compartilhar', () => {
  test('filtra por tema, por ligações fortes e por período; baixa a imagem', async ({ page }, info) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: undefined }) })
    await entrar(page, ALICE)
    await irPara(page, 'Grafo')
    const filtros = page.getByRole('button', { name: /^Filtros/ })
    await expect(filtros).toBeVisible()

    // Ver ligações de um tema
    await filtros.click()
    await page.getByRole('menuitemradio', { name: 'reconhecimento de voz' }).click()
    await expect(page.getByText('Tema:')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Filtros (1 ativo)' })).toBeVisible()
    await page.waitForTimeout(3000) // o desenho assenta e enquadra
    await page.screenshot({ path: info.outputPath('grafo-tema.png'), fullPage: true })

    // Compartilhar sem a folha do sistema: baixa a imagem PNG
    const baixou = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Compartilhar imagem do grafo' }).click()
    const arquivo = await baixou
    expect(arquivo.suggestedFilename()).toBe('grafo-second-brain.png')
    const bytes = await (await arquivo.createReadStream()).toArray()
    expect(Buffer.concat(bytes).subarray(1, 4).toString()).toBe('PNG')
    await expect(page.getByText('Imagem do grafo baixada.')).toBeVisible()

    // Tirar o foco pelo botão do selo
    await page.getByRole('button', { name: 'Mostrar todos os temas' }).click()
    await expect(page.getByText('Tema:')).toHaveCount(0)

    // Só ligações fortes: nos dados sintéticos da Alice nenhum par aparece junto 2 vezes
    await filtros.click()
    await page.getByRole('menuitemcheckbox', { name: 'Só ligações fortes' }).click()
    await expect(page.getByText('Nenhum tópico com esses filtros.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Compartilhar imagem do grafo' })).toBeDisabled()
    await page.getByRole('button', { name: 'Limpar filtros' }).click()
    await expect(page.getByText('Nenhum tópico com esses filtros.')).toHaveCount(0)

    // Período: pede ao servidor só o que foi guardado no período
    const pedido = page.waitForRequest((r) => r.url().includes('/api/vault/graph?period=week'))
    await page.getByRole('button', { name: 'Filtros' }).click()
    await page.getByRole('menuitemradio', { name: 'Últimos 7 dias' }).click()
    await pedido
    await expect(page.getByRole('button', { name: 'Filtros (1 ativo)' })).toBeVisible()
  })

  test('conta com conhecimentos mas sem temas: explica em vez de dizer que não há nada', async ({ page }) => {
    await page.route('**/api/vault/graph', (r) => r.fulfill({ json: { nodes: [], links: [] } }))
    await entrar(page, ALICE)
    await irPara(page, 'Grafo')
    // Depende de duas respostas (grafo e memória); com a máquina carregada a segunda pode passar de 5 s.
    await expect(page.getByText('Seus conhecimentos ainda não têm temas')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(/Você tem \d+ conhecimentos guardados, mas a IA não criou temas/)).toBeVisible()
  })
})
