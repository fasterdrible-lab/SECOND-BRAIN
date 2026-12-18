import { expect, test } from '@playwright/test'
import { ALICE, entrar, irPara } from './helpers'

// Diário de Aprendizado. Guarda um texto de verdade (banco de testes); o resumo da IA é SIMULADO.
test.describe('diário de aprendizado', () => {
  test('mostra o que foi guardado hoje, troca de período e gera o resumo', async ({ page }, info) => {
    await entrar(page, ALICE)
    const marca = `diario-e2e-${Date.now()}`
    const salvo = await page.evaluate(async (m) => (await fetch('/api/ingest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: `Hoje estudei ${m} sobre memória de longo prazo.`, source: m }) })).status, marca)
    expect(salvo).toBe(200)

    let pedido: { since?: string } | null = null
    await page.route('**/api/diary/summary', async (r) => {
      pedido = r.request().postDataJSON() as { since?: string }
      await r.fulfill({ json: { summary: '- **Memória:** você estudou memória de longo prazo.', fragments: 1, provider: 'DeepSeek' } })
    })

    await irPara(page, 'Diário')
    await expect(page.getByRole('heading', { name: 'Diário de Aprendizado' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Hoje', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: 'Meu aprendizado hoje' })).toBeVisible()
    await expect(page.getByText(marca)).toBeVisible()
    await page.screenshot({ path: info.outputPath('diario-hoje.png'), fullPage: true })

    await page.getByRole('button', { name: 'Ver resumo do dia' }).click()
    await expect(page.getByText('você estudou memória de longo prazo.')).toBeVisible()
    await expect(page.getByText('Feito por DeepSeek com 1 trecho da sua memória.')).toBeVisible()
    const since = new Date(pedido!.since!)
    expect(since.getHours()).toBe(0)
    expect(since.toDateString()).toBe(new Date().toDateString())

    await page.getByRole('button', { name: 'Semana', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Meu aprendizado nos últimos 7 dias' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ver resumo da semana' })).toBeVisible() // o resumo do dia não vale para a semana
    await page.screenshot({ path: info.outputPath('diario-semana.png'), fullPage: true })
  })

  test('erro do resumo aparece explicado', async ({ page }) => {
    await entrar(page, ALICE)
    await page.evaluate(async () => fetch('/api/ingest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'Texto para o diário com erro.', source: 'diario-erro' }) }))
    await page.route('**/api/diary/summary', (r) => r.fulfill({ status: 502, json: { error: 'Não foi possível gerar o resumo com DeepSeek. Tente de novo ou troque de IA.' } }))
    await page.goto('/diario')
    await page.getByRole('button', { name: 'Ver resumo do dia' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível gerar o resumo com DeepSeek' })).toBeVisible()
  })
})
