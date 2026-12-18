import { expect, test, type Browser, type Page } from '@playwright/test'
import { ADMIN, ALICE, entrar, preencherLogin, SENHA } from './helpers'

// Primeiro acesso com uma conta NOVA (cadastro no banco de testes, aprovada pelo admin). Nada de IA real:
// o texto guardado vai sem tópicos (a chave da IA de tópicos está vazia no ambiente de teste).
async function contaNova(page: Page, browser: Browser, tag: string) {
  const email = `nova-${tag}-${Date.now()}@example.test`
  await page.goto('/register')
  await page.getByLabel('Nome').fill('Pessoa Nova Sintética')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(SENHA)
  await page.getByLabel('Confirmar senha').fill(SENHA)
  await page.locator('form').getByRole('button', { name: /Criar conta/ }).click()
  // No banco de testes o cadastro fica pendente: o admin aprova pela API do painel.
  await expect(page.getByText(/Aguarde um administrador/)).toBeVisible()
  const ctx = await browser.newContext()
  const adm = await ctx.newPage()
  await entrar(adm, ADMIN)
  const aprovado = await adm.evaluate(async (e) => {
    const { users } = await (await fetch('/api/admin/users')).json() as { users: { id: string; email: string }[] }
    const u = users.find((x) => x.email === e)
    return u ? (await fetch(`/api/admin/users/${u.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'active' }) })).status : 0
  }, email)
  expect(aprovado).toBe(200)
  await ctx.close()
  await page.goto('/login')
  await preencherLogin(page, email)
  return email
}

test.describe('primeiro acesso', () => {
  test('conta nova: boas-vindas, 3 passos, guarda o primeiro conhecimento e não volta mais', async ({ page, browser }, info) => {
    const email = await contaNova(page, browser, info.project.name)
    await expect(page).toHaveURL(/\/bem-vindo$/)
    await expect(page.getByRole('heading', { name: /Bem-vindo ao SECOND BRAIN/ })).toBeVisible()
    await page.screenshot({ path: info.outputPath('bem-vindo.png'), fullPage: true })

    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByRole('heading', { name: 'Personalize seu assistente SB' })).toBeVisible()
    await expect(page.getByRole('radio', { name: /Aoede/ })).toBeVisible()
    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect(page.getByRole('heading', { name: 'Escolha como deseja aprender' })).toBeVisible()
    await expect(page.getByText('YouTube', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Continuar' }).click()

    await expect(page.getByRole('heading', { name: 'Guarde seu primeiro conhecimento' })).toBeVisible()
    await page.getByLabel('Seu primeiro conhecimento').fill('A reunião de planejamento sintética é toda segunda às 9h.')
    await page.getByRole('button', { name: 'Guardar na memória' }).click()
    await expect(page.getByText('Guardado na sua memória.')).toBeVisible()
    await page.screenshot({ path: info.outputPath('bem-vindo-passo3.png'), fullPage: true })
    await page.getByRole('button', { name: 'Concluir' }).click()

    await expect(page).toHaveURL((u) => u.pathname === '/')
    await page.goto('/memoria')
    await expect(page.getByText('primeiro conhecimento').first()).toBeVisible()

    // Sair e entrar de novo: as boas-vindas não aparecem mais.
    await page.context().clearCookies()
    await page.goto('/login')
    await preencherLogin(page, email)
    await expect(page).toHaveURL((u) => u.pathname === '/')
    await page.waitForTimeout(1500)
    await expect(page).toHaveURL((u) => u.pathname === '/')
  })

  test('pular configuração leva ao app e não volta, mesmo com a memória vazia', async ({ page, browser }, info) => {
    await contaNova(page, browser, `pular-${info.project.name}`)
    await expect(page).toHaveURL(/\/bem-vindo$/)
    await page.getByRole('button', { name: 'Pular configuração' }).click()
    await expect(page).toHaveURL((u) => u.pathname === '/')
    await page.reload()
    await page.waitForTimeout(1500)
    await expect(page).toHaveURL((u) => u.pathname === '/')
  })

  test('quem já usa o app não vê as boas-vindas', async ({ page }) => {
    await entrar(page, ALICE)
    await page.waitForTimeout(1500)
    await expect(page).toHaveURL((u) => u.pathname === '/')
  })
})
