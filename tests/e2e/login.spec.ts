import { expect, test, type Page } from '@playwright/test'
import { ALICE, entrar, preencherLogin, semRolagemHorizontal, vigiarErros } from './helpers'

// Tarefa 2.3 — telas de acesso. (Senha errada, usuário pendente e cadastro fechado: navigation e registration.)
/** Espera a tela terminar de carregar: uma resposta 401 atrasada também levaria ao login. */
async function sair(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.request.post('/api/auth/logout')
}

test.describe('login', () => {
  test('visual: frase central, sem login do Google, cabe em 360 px, sem erros no console', async ({ page }) => {
    const erros = vigiarErros(page)
    for (const largura of [360, 390, 430, 768, 1280]) {
      await page.setViewportSize({ width: largura, height: 800 })
      await page.goto('/login')
      await expect(page.getByText('Eu não preciso lembrar onde guardei uma informação.', { exact: false }).filter({ visible: true })).toHaveCount(1)
      await semRolagemHorizontal(page)
      await page.goto('/register')
      await semRolagemHorizontal(page)
    }
    await page.goto('/login')
    await expect(page.getByText(/google/i)).toHaveCount(0)
    expect(erros, erros.join(' | ')).toEqual([])
  })

  test('campos vazios: aponta cada campo e não chama o servidor', async ({ page }) => {
    let chamadas = 0
    page.on('request', (r) => { if (r.url().endsWith('/api/auth/login')) chamadas++ })
    await page.goto('/login')
    await page.locator('form').getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByText('Informe seu e-mail.')).toBeVisible()
    await expect(page.getByText('Informe sua senha.')).toBeVisible()
    await expect(page.getByLabel('E-mail')).toHaveAttribute('aria-invalid', 'true')
    expect(chamadas).toBe(0)
  })

  test('mostrar e ocultar senha', async ({ page }) => {
    await page.goto('/login')
    const senha = page.getByPlaceholder('Senha', { exact: true })
    await senha.fill('abc')
    await page.getByRole('button', { name: 'Mostrar senha' }).click()
    await expect(senha).toHaveAttribute('type', 'text')
    await page.getByRole('button', { name: 'Ocultar senha' }).click()
    await expect(senha).toHaveAttribute('type', 'password')
  })

  test('manter conectado: marcado dura 30 dias; desmarcado acaba com o navegador', async ({ page, context }) => {
    const cookie = async () => (await context.cookies()).find((c) => c.name === 'sb_session')!
    await entrar(page, ALICE)
    expect(Math.round((((await cookie()).expires * 1000) - Date.now()) / 86_400_000)).toBe(30)
    await sair(page)

    await page.goto('/login')
    await page.getByLabel('Manter conectado').uncheck()
    await preencherLogin(page, ALICE)
    await expect(page).toHaveURL(/\/$/)
    expect((await cookie()).expires, 'cookie de sessão, sem data').toBe(-1)
    await page.reload()
    await expect(page.getByRole('heading', { name: /Olá, Alice/ })).toBeVisible()
  })

  test('depois do login volta à tela pedida; endereço de outro site é ignorado', async ({ page }) => {
    await page.goto('/memoria')
    await expect(page).toHaveURL(/\/login\?next=%2Fmemoria$/)
    await preencherLogin(page, ALICE)
    await expect(page).toHaveURL(/\/memoria$/)
    await sair(page)
    await page.goto('/login?next=//example.com')
    await preencherLogin(page, ALICE)
    await expect(page).toHaveURL(/localhost:\d+\/$/)
  })

  test('recuperação orienta a falar com o administrador (o sistema não envia e-mail)', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('link', { name: 'Esqueci minha senha' }).click()
    await expect(page.getByRole('heading', { name: 'Recuperar acesso' })).toBeVisible()
    await expect(page.getByText(/Fale com o administrador/)).toBeVisible()
    await expect(page.locator('form')).toHaveCount(0)
    await page.getByRole('link', { name: 'Voltar para o login' }).click()
    await expect(page.getByPlaceholder('Senha', { exact: true })).toBeVisible()
  })
})
