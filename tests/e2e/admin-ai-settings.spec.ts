import { expect, test, type Page } from '@playwright/test'

// Chave SINTÉTICA. O botão "Testar" não é clicado aqui: ele chamaria o provedor real
// a partir do servidor (coberto com fetch simulado nos testes de integração).
const CHAVE = 'fake-sintetica-e2e-0000000000000000000z9y8'
const SENHA = 'Senha-Teste-123'

async function entrar(page: Page, email: string) {
  await page.goto('/login')
  await page.getByPlaceholder('seu@email.com').fill(email)
  await page.getByPlaceholder('••••••••').fill(SENHA)
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('button', { name: 'Config', exact: true }).click()
}

test.describe('admin: chaves de API', () => {
  // B11: a aba Config fica fora da tela no celular (registrado; corrigir nas Tarefas 2.4/12.1).
  test.skip(({ isMobile }) => isMobile, 'B11')

  test('usuário comum não vê o painel', async ({ page }) => {
    await entrar(page, 'alice.sintetica@example.test')
    await expect(page.getByRole('button', { name: /Gerenciamento de usuários/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /Chaves de API/ })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Índice de busca semântica' })).toHaveCount(0)
  })

  test('admin vê o índice de busca (provedor legado: sem botão de indexar)', async ({ page }) => {
    await entrar(page, 'admin.sintetico@example.test')
    const indice = page.getByRole('region', { name: 'Índice de busca semântica' })
    await expect(indice.getByText('openai:text-embedding-3-small')).toBeVisible()
    await expect(indice.getByText(/EMBEDDING_PROVIDER=ollama/)).toBeVisible()
    await expect(indice.getByRole('button')).toHaveCount(0)
  })

  test('admin salva, vê só a máscara e remove a chave', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    page.on('dialog', (d) => d.accept())

    await entrar(page, 'admin.sintetico@example.test')
    await page.getByRole('button', { name: /Chaves de API/ }).click()

    const deepseek = page.getByRole('region', { name: 'Configuração DeepSeek' })
    const openai = page.getByRole('region', { name: 'Configuração OpenAI' })
    await expect(deepseek.getByText('Sem chave')).toBeVisible()
    await expect(openai.getByText('Sem chave')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Configuração Groq' }).getByText('Sem chave')).toBeVisible()
    await expect(page.getByLabel('Provedor principal').getByRole('option', { name: 'Groq', exact: true })).toHaveCount(1)

    const campo = deepseek.getByLabel('Chave de API', { exact: true })
    await campo.fill(CHAVE)
    await expect(campo).toHaveAttribute('type', 'password')
    await deepseek.getByRole('button', { name: 'Salvar', exact: true }).click()

    await expect(page.getByText('DeepSeek atualizado.')).toBeVisible()
    await expect(deepseek.getByText('Chave salva pelo admin')).toBeVisible()
    await expect(deepseek.getByText('••••z9y8')).toBeVisible()
    await expect(openai.getByText('Sem chave')).toBeVisible()
    // A chave inteira não aparece em lugar nenhum da página, e o campo foi limpo
    await expect(page.locator('body')).not.toContainText(CHAVE)
    await expect(deepseek.getByLabel(/Nova chave de API/)).toHaveValue('')

    // Persiste depois de recarregar
    await page.reload()
    await page.getByRole('button', { name: 'Config', exact: true }).click()
    await page.getByRole('button', { name: /Chaves de API/ }).click()
    await expect(deepseek.getByText('••••z9y8')).toBeVisible()

    await deepseek.getByRole('button', { name: 'Remover chave salva' }).click()
    await expect(page.getByText('Chave de DeepSeek removida.')).toBeVisible()
    await expect(deepseek.getByText('Sem chave')).toBeVisible()

    expect(erros, `erros de JavaScript: ${erros.join(' | ')}`).toEqual([])
  })
})
