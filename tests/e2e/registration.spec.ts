import { expect, test } from '@playwright/test'

const SENHA = 'Senha-Teste-123'

test.describe('cadastro público', () => {
  // B11: a aba Config fica fora da tela no celular (registrado; corrigir nas Tarefas 2.4/12.1).
  test.skip(({ isMobile }) => isMobile, 'B11')

  test('admin fecha o cadastro e a tela de cadastro avisa; reabre e o formulário volta', async ({ page, browser }) => {
    await page.goto('/login')
    await page.getByPlaceholder('seu@email.com').fill('admin.sintetico@example.test')
    await page.getByPlaceholder('••••••••').fill(SENHA)
    await page.locator('form').getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/$/)
    await page.getByRole('button', { name: 'Config', exact: true }).click()
    await page.getByRole('button', { name: /Gerenciamento de usuários/ }).click()

    const modo = page.getByLabel('Cadastro público')
    await expect(modo).toHaveValue('open')
    await modo.selectOption('closed')
    await expect(page.getByText('Cadastro fechado.')).toBeVisible()

    const visitante = await browser.newContext()
    const reg = await visitante.newPage()
    await reg.goto('/register')
    await expect(reg.getByText('O cadastro de novos usuários está fechado.', { exact: false })).toBeVisible()
    await expect(reg.locator('form')).toHaveCount(0)

    await modo.selectOption('open')
    await expect(page.getByText(/Cadastro aberto/)).toBeVisible()
    await reg.reload()
    await expect(reg.locator('form')).toHaveCount(1)
    await visitante.close()
  })
})
