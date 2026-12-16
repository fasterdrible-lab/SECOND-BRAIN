import { expect, test, type Browser } from '@playwright/test'
import { abrirConfig, BOB, entrar, irPara } from './helpers'

// Dois "aparelhos" = dois contextos de navegador independentes (cookies separados).
async function aparelho(browser: Browser) {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await entrar(page, BOB)
  return { ctx, page }
}

test.describe('sessões', () => {
  test('encerrar outras sessões derruba o outro aparelho; sair invalida o cookie', async ({ browser }) => {
    const a = await aparelho(browser)
    const b = await aparelho(browser)

    await irPara(a.page, 'Configurações')
    await abrirConfig(a.page, 'Privacidade e segurança')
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
