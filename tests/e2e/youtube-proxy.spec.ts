import { expect, test } from '@playwright/test'
import { abrirConfig, ADMIN, ALICE, entrar, irPara } from './helpers'

// Login do proxy Webshare no painel do admin. Grava no banco de testes; o "Testar" não é clicado (iria à internet).
test.describe('proxy do YouTube no painel', () => {
  test('admin cadastra e remove o login; a senha não volta para a tela', async ({ page }) => {
    await entrar(page, ADMIN)
    await irPara(page, 'Configurações')
    await abrirConfig(page, 'Inteligência artificial')
    const painel = page.getByRole('region', { name: 'Proxy do YouTube (Webshare)' })
    await painel.scrollIntoViewIfNeeded()
    const salvar = painel.getByRole('button', { name: 'Salvar login' })
    await expect(salvar).toBeDisabled()

    await painel.getByLabel(/usuário/i).fill('sintetico-usuario-ab12-rotate')
    await expect(painel.getByRole('alert')).toHaveText('Preencha o usuário e a senha.')
    await expect(salvar).toBeDisabled()
    await painel.getByLabel('Senha do Webshare').fill('senha-sintetica-proxy-9z8y')
    await salvar.click()

    await expect(painel.getByText('Login do Webshare salvo.')).toBeVisible()
    await expect(painel.getByText('Salvo pelo admin')).toBeVisible()
    await expect(painel.getByText('usuário ••••ab12')).toBeVisible()
    await expect(painel.getByLabel('Senha do Webshare')).toHaveValue('')
    await expect(page.getByText('senha-sintetica-proxy-9z8y')).toHaveCount(0)

    await painel.getByRole('button', { name: 'Remover login' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remover' }).click()
    await expect(painel.getByText('Login removido.')).toBeVisible()
    await expect(painel.getByRole('button', { name: 'Remover login' })).toHaveCount(0)
  })

  test('usuário comum não vê o painel', async ({ page }) => {
    await entrar(page, ALICE)
    await irPara(page, 'Configurações')
    await expect(page.getByRole('region', { name: 'Proxy do YouTube (Webshare)' })).toHaveCount(0)
    await expect(page.getByText('Inteligência artificial')).toHaveCount(0)
  })
})
