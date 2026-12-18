import { expect, test } from '@playwright/test'
import { abrirConfig, ADMIN, entrar, irPara } from './helpers'

// Login com Google na tela. O botão não é clicado (levaria ao Google real); o fluxo completo é testado
// em api-google-login com o Google simulado. Grava um cliente SINTÉTICO no banco de testes e remove no fim.
test.describe('login com Google', () => {
  test('o botão só aparece quando o admin configura; os motivos de volta aparecem explicados', async ({ page, browser }, info) => {
    const visitante = await browser.newContext()
    const v = await visitante.newPage()
    await v.goto('/login')
    await expect(v.getByRole('button', { name: 'Entrar' })).toBeVisible()
    await expect(v.getByRole('link', { name: 'Continuar com Google' })).toHaveCount(0)

    await entrar(page, ADMIN)
    await irPara(page, 'Configurações')
    await abrirConfig(page, 'Usuários')
    const painel = page.getByRole('region', { name: 'Login com Google' })
    await painel.scrollIntoViewIfNeeded()
    await expect(painel.getByText('Login com Google desligado')).toBeVisible()
    await expect(painel.getByText(/\/api\/auth\/google\/callback$/)).toBeVisible()
    await painel.getByLabel('ID do cliente').fill('123456789-sintetico.apps.googleusercontent.com')
    await painel.getByLabel('Chave secreta do cliente').fill('GOCSPX-segredo-sintetico-e2e')
    await painel.getByRole('button', { name: 'Salvar login com Google' }).click()
    await expect(painel.getByText('Login com Google ativo')).toBeVisible()

    await v.goto('/login?next=%2Fmemoria')
    const botao = v.getByRole('link', { name: 'Continuar com Google' })
    await expect(botao).toBeVisible()
    await expect(botao).toHaveAttribute('href', '/api/auth/google?next=%2Fmemoria')
    await v.screenshot({ path: info.outputPath('login-google.png'), fullPage: true })
    await v.goto('/login?google=sem-conta')
    await expect(v.getByText('Não há conta no Second Brain com o e-mail dessa conta Google.', { exact: false })).toBeVisible()
    await visitante.close()

    await painel.getByRole('button', { name: 'Desligar' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Desligar' }).click()
    await expect(painel.getByText('Login com Google desligado.', { exact: true })).toBeVisible()
    await expect(painel.getByText('Login com Google desligado', { exact: true })).toBeVisible()
  })
})
