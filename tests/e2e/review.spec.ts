import { expect, test } from '@playwright/test'
import { ALICE, entrar, irPara } from './helpers'

// Revisão. Os temas vêm da memória sintética da Alice (banco de testes); as perguntas da IA são SIMULADAS.
// O resultado ("lembrei") é gravado de verdade no banco de testes.
test.describe('revisão de conhecimentos', () => {
  test('revisa um tema: perguntas, resposta, "lembrei" e o tema sai de "para revisar"', async ({ page }, info) => {
    await entrar(page, ALICE)
    await page.route('**/api/review/questions', (r) => r.fulfill({ json: { topic: 'x', provider: 'DeepSeek', questions: [
      { question: 'Primeira pergunta simulada?', answer: 'Primeira resposta simulada.' },
      { question: 'Segunda pergunta simulada?', answer: 'Segunda resposta simulada.' },
    ] } }))

    await irPara(page, 'Revisão')
    await expect(page.getByRole('heading', { name: 'Revisão de Conhecimentos' })).toBeVisible()
    const paraRevisar = page.getByRole('button', { name: /^Para revisar \(\d+\)$/ })
    await expect(paraRevisar).toHaveAttribute('aria-pressed', 'true')
    const antes = Number((await paraRevisar.textContent())!.match(/\d+/)![0])
    expect(antes).toBeGreaterThan(0)
    await page.screenshot({ path: info.outputPath('revisao-lista.png'), fullPage: true })

    const primeiro = page.getByRole('listitem').first()
    const nome = (await primeiro.locator('span.font-medium').textContent())!.trim()
    await page.getByRole('button', { name: 'Revisar agora' }).click()

    await expect(page.getByRole('heading', { name: nome, level: 2 })).toBeVisible()
    await expect(page.getByText('Pergunta 1 de 2')).toBeVisible()
    await expect(page.getByText('Primeira pergunta simulada?')).toBeVisible()
    await expect(page.getByText('Primeira resposta simulada.')).toHaveCount(0)
    await page.getByRole('button', { name: 'Mostrar resposta' }).click()
    await expect(page.getByText('Primeira resposta simulada.')).toBeVisible()
    await page.getByRole('button', { name: 'Próxima pergunta' }).click()
    await page.getByRole('button', { name: 'Mostrar resposta' }).click()
    await page.screenshot({ path: info.outputPath('revisao-sessao.png'), fullPage: true })
    await page.getByRole('button', { name: 'Lembrei', exact: true }).click()

    await expect(page.getByText(`Próxima revisão de "${nome}" amanhã.`)).toBeVisible()
    await expect(page.getByRole('button', { name: `Para revisar (${antes - 1})` })).toBeVisible()
    await page.getByRole('button', { name: /^Em estudo/ }).click()
    await expect(page.getByRole('listitem').filter({ hasText: nome })).toContainText('próxima amanhã')
  })

  test('erro ao criar as perguntas aparece explicado e dá para tentar de novo', async ({ page }) => {
    await entrar(page, ALICE)
    let vez = 0
    await page.route('**/api/review/questions', (r) => ++vez === 1
      ? r.fulfill({ status: 502, json: { error: 'Não foi possível criar as perguntas com DeepSeek. Tente de novo ou troque de IA.' } })
      : r.fulfill({ json: { topic: 'x', provider: 'DeepSeek', questions: [{ question: 'Pergunta depois do erro?', answer: 'R' }] } }))
    await page.goto('/revisao')
    await page.getByRole('button', { name: 'Revisar agora' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível criar as perguntas' })).toBeVisible()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByText('Pergunta depois do erro?')).toBeVisible()
    await page.getByRole('button', { name: 'Sair' }).click()
    await expect(page.getByText('Pergunta depois do erro?')).toHaveCount(0)
  })
})
