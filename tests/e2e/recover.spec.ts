import { expect, test } from '@playwright/test'
import { abrirConfig, ADMIN, entrar, irPara } from './helpers'

// Recuperação de senha. Nenhum e-mail real sai: com a chave falsa, o pedido usa um e-mail SEM conta
// (o servidor não envia nada), e o fluxo completo do link é testado em api-recover (Resend simulado).
test.describe('recuperar senha', () => {
  test('sem e-mail configurado, a tela orienta a falar com o administrador', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('link', { name: 'Esqueci minha senha' }).click()
    await expect(page.getByRole('heading', { name: 'Recuperar acesso' })).toBeVisible()
    await expect(page.getByText('Fale com o administrador do seu Second Brain')).toBeVisible()
  })

  test('admin configura o Resend; a tela vira formulário e responde sem revelar a conta', async ({ page, browser }, info) => {
    await entrar(page, ADMIN)
    await irPara(page, 'Configurações')
    await abrirConfig(page, 'Usuários')
    const painel = page.getByRole('region', { name: 'E-mail (Resend)' })
    await painel.scrollIntoViewIfNeeded()
    await expect(painel.getByText('Recuperação por e-mail desligada')).toBeVisible()
    await painel.getByLabel('Chave do Resend').fill('re_sintetica_e2e_0000000000wxyz')
    await painel.getByRole('button', { name: 'Salvar e-mail' }).click()
    await expect(painel.getByText('Recuperação por e-mail ativa')).toBeVisible()
    await expect(painel.getByText('••••wxyz')).toBeVisible()

    const visitante = await browser.newContext()
    const v = await visitante.newPage()
    await v.goto('/login?tab=recover')
    await expect(v.getByRole('heading', { name: 'Recuperar senha' })).toBeVisible()
    await v.getByRole('button', { name: /Enviar link de recuperação/ }).click()
    await expect(v.getByText('Informe seu e-mail.')).toBeVisible()
    await v.getByPlaceholder('E-mail').fill(`ninguem-${info.project.name}@example.test`)
    await v.getByRole('button', { name: /Enviar link de recuperação/ }).click()
    await expect(v.getByText(/Se houver uma conta com esse e-mail, enviamos um link/)).toBeVisible()
    await v.screenshot({ path: info.outputPath('recuperar.png'), fullPage: true })
    await visitante.close()

    await painel.getByRole('button', { name: 'Remover chave' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remover' }).click()
    await expect(painel.getByText('Recuperação por e-mail desligada')).toBeVisible()
  })

  test('link inválido ou incompleto: explica e oferece pedir outro', async ({ page }) => {
    await page.goto('/redefinir-senha')
    await expect(page.getByRole('heading', { name: 'Link incompleto' })).toBeVisible()
    await page.goto('/redefinir-senha?token=token-sintetico-invalido-000000000')
    await page.getByPlaceholder('Nova senha', { exact: true }).fill('Senha-Nova-123')
    await page.getByPlaceholder('Confirmar nova senha').fill('Senha-Diferente-123')
    await page.getByRole('button', { name: 'Salvar nova senha' }).click()
    await expect(page.getByText('As senhas não são iguais.')).toBeVisible()
    await page.getByPlaceholder('Confirmar nova senha').fill('Senha-Nova-123')
    await page.getByRole('button', { name: 'Salvar nova senha' }).click()
    await expect(page.getByText(/Link inválido ou vencido/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Pedir novo link' })).toBeVisible()
  })
})
