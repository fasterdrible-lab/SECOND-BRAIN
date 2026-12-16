import { expect, test } from '@playwright/test'
import { ADMIN, entrar, irPara } from './helpers'

test.describe('cadastro público', () => {
  test('admin fecha o cadastro e a tela de cadastro avisa; reabre e o formulário volta', async ({ page, browser }) => {
    await entrar(page, ADMIN)
    await irPara(page, 'Configurações')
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
    await reg.goto('/login') // o login também deixa de oferecer "Criar conta"
    await expect(reg.getByText('O cadastro de novas contas está fechado.')).toBeVisible()
    await expect(reg.getByRole('link', { name: 'Criar conta' })).toHaveCount(0)
    await reg.goto('/register')

    await modo.selectOption('open')
    await expect(page.getByText(/Cadastro aberto/)).toBeVisible()
    await reg.reload()
    await expect(reg.locator('form')).toHaveCount(1)
    await visitante.close()
  })
})
