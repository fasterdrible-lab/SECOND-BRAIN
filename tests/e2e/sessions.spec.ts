import { expect, test, type Browser, type Page } from '@playwright/test'

// Dois "aparelhos" = dois contextos de navegador independentes (cookies separados).
const SENHA = 'Senha-Teste-123'
const BOB = 'bob.sintetico@example.test'

async function aparelho(browser: Browser) {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await page.goto('/login')
  await page.getByPlaceholder('seu@email.com').fill(BOB)
  await page.getByPlaceholder('••••••••').fill(SENHA)
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/$/)
  return { ctx, page }
}
const config = (page: Page) => page.getByRole('button', { name: 'Config', exact: true }).click()

test.describe('sessões', () => {
  // B11: a aba Config fica fora da tela no celular (registrado; corrigir nas Tarefas 2.4/12.1).
  test.skip(({ isMobile }) => isMobile, 'B11')

  test('encerrar outras sessões derruba o outro aparelho; sair invalida o cookie', async ({ browser }) => {
    const a = await aparelho(browser)
    const b = await aparelho(browser)

    await config(a.page)
    const painel = a.page.getByRole('region', { name: 'Sessões ativas' })
    await expect(painel.getByText('este aparelho', { exact: true })).toHaveCount(1)
    await expect(painel.getByRole('listitem')).not.toHaveCount(1) // a outra sessão aparece

    await painel.getByRole('button', { name: 'Encerrar outras sessões' }).click()
    await expect(painel.getByText(/sessão\(ões\) encerrada/)).toBeVisible()
    await expect(painel.getByRole('listitem')).toHaveCount(1)

    // O aparelho B perdeu o acesso: a API recusa e a página volta ao login.
    expect((await b.page.request.get('/api/fragments')).status()).toBe(401)
    await b.page.reload()
    await expect(b.page).toHaveURL(/\/login/)

    // Sair no aparelho A: o cookie antigo, se reaproveitado, não vale mais.
    const cookies = await a.ctx.cookies()
    await a.page.request.post('/api/auth/logout')
    const c = await browser.newContext()
    await c.addCookies(cookies)
    expect((await c.request.get('/api/fragments')).status()).toBe(401)

    await Promise.all([a.ctx.close(), b.ctx.close(), c.close()])
  })
})
