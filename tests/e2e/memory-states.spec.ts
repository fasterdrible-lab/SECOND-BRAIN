import { expect, test } from '@playwright/test'
import { ALICE, entrar, irPara, semRolagemHorizontal } from './helpers'

// Memória: estados, favoritos e filtros. Guarda um texto de verdade (banco de testes) e apaga no fim pela tela.
test.describe('memória: estados e favoritos', () => {
  test('marca estado e favorito, filtra por eles e mantém depois de recarregar', async ({ page }, info) => {
    await entrar(page, ALICE)
    const marca = `memoria-e2e-${Date.now()}-${info.project.name}`
    const salvo = await page.evaluate(async (m) => (await fetch('/api/ingest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: `Teste sintético ${m} sobre estados da memória.`, source: m }) })).status, marca)
    expect(salvo).toBe(200)

    await irPara(page, 'Memória')
    await page.getByLabel('Buscar na memória').fill(marca)
    const card = page.getByRole('listitem').filter({ hasText: marca })
    await expect(card).toHaveCount(1)
    const estrela = card.getByRole('button', { name: `Favorito: ${marca}` })
    await expect(estrela).toHaveAttribute('aria-pressed', 'false')

    // Estado pelo menu ⋮
    await card.getByRole('button', { name: `Opções: ${marca}` }).click()
    await page.getByRole('menuitemradio', { name: 'Validado' }).click()
    await expect(card.getByText('Validado', { exact: true })).toBeVisible()
    await estrela.click()
    await expect(estrela).toHaveAttribute('aria-pressed', 'true')

    // Filtro por estado
    const estados = page.getByRole('group', { name: 'Estado' })
    await estados.getByRole('button', { name: 'Testado' }).click()
    await expect(card).toHaveCount(0)
    await estados.getByRole('button', { name: 'Validado' }).click()
    await expect(card).toHaveCount(1)
    await page.screenshot({ path: info.outputPath('memoria-estados.png'), fullPage: true })
    await semRolagemHorizontal(page)

    // Fica gravado: recarrega e confere
    await page.reload()
    await page.getByLabel('Buscar na memória').fill(marca)
    await expect(card.getByText('Validado', { exact: true })).toBeVisible()
    await expect(estrela).toHaveAttribute('aria-pressed', 'true')

    // Filtro "Só favoritos": desmarcar tira da lista
    await page.getByRole('button', { name: 'Mais filtros' }).click()
    await page.getByRole('menuitemcheckbox', { name: 'Só favoritos' }).click()
    await expect(page.getByRole('button', { name: 'Mais filtros (1 ativo)' })).toBeVisible()
    await expect(card).toHaveCount(1)
    await estrela.click()
    await expect(card).toHaveCount(0)
    await page.getByRole('button', { name: 'Limpar filtros' }).click()

    // Tirar estado e apagar o que o teste criou
    await page.getByLabel('Buscar na memória').fill(marca)
    await card.getByRole('button', { name: `Opções: ${marca}` }).click()
    await page.getByRole('menuitem', { name: 'Tirar estado' }).click()
    await expect(card.getByText('Validado', { exact: true })).toHaveCount(0)
    await card.getByRole('button', { name: `Opções: ${marca}` }).click()
    await page.getByRole('menuitem', { name: 'Apagar' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Apagar' }).click()
    await expect(page.getByText('Nada encontrado')).toBeVisible()
  })
})
