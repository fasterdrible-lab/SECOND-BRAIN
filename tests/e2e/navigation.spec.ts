import { expect, test, type Page } from '@playwright/test'

const SENHA = 'Senha-Teste-123'

async function entrar(page: Page, email: string, senha = SENHA) {
  await page.goto('/login')
  await page.getByPlaceholder('seu@email.com').fill(email)
  await page.getByPlaceholder('••••••••').fill(senha)
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click()
}

test.describe('navegação e sessão', () => {
  test('sem sessão, a página principal redireciona para o login', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByPlaceholder('seu@email.com')).toBeVisible()
  })

  test('senha errada mostra erro e permanece no login', async ({ page }) => {
    await entrar(page, 'alice.sintetica@example.test', 'senha-errada')
    await expect(page.getByText('E-mail ou senha incorretos')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('usuário pendente vê o motivo do bloqueio', async ({ page }) => {
    await entrar(page, 'pendente.sintetico@example.test')
    await expect(page.getByText(/aguardando liberacao/i)).toBeVisible()
  })

  // BUG B11: no celular (412 px) a página tem 637 px de largura; as abas Grafo e Config ficam
  // fora da tela e não recebem o toque. Correção prevista nas Tarefas 2.4/12.1.
  // Quando corrigido, estes testes passam a "falhar o test.fail" — então remova as marcações.
  test('sem rolagem horizontal na página principal', async ({ page, isMobile }) => {
    test.fail(isMobile, 'B11: layout mais largo que a tela no celular')
    await entrar(page, 'alice.sintetica@example.test')
    await expect(page).toHaveURL(/\/$/)
    const [scroll, largura] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
    expect(scroll).toBeLessThanOrEqual(largura)
  })

  test('login, navegação entre abas, recarregar e sair', async ({ page, isMobile }) => {
    test.fail(isMobile, 'B11: abas Grafo/Config fora da tela no celular')
    if (isMobile) page.setDefaultTimeout(4_000) // falha pelo clique, não pelo limite do teste
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))

    await entrar(page, 'alice.sintetica@example.test')
    await expect(page).toHaveURL(/\/$/)

    for (const aba of ['Aprender', 'Perguntar', 'Histórico', 'Memória', 'Grafo', 'Config']) {
      await page.getByRole('button', { name: aba, exact: true }).click()
    }

    // Memória mostra os fragmentos da Alice, nunca os do Bob
    await page.getByRole('button', { name: 'Memória', exact: true }).click()
    await expect(page.getByText(/pão de fermentação natural/).first()).toBeVisible()
    await expect(page.getByText(/PRIVADO do Bob/)).toHaveCount(0)

    // Sessão sobrevive a recarregar a página
    await page.reload()
    await expect(page).toHaveURL(/\/$/)

    await page.getByRole('button', { name: 'Sair' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/)

    expect(erros, `erros de JavaScript na página: ${erros.join(' | ')}`).toEqual([])
  })
})
