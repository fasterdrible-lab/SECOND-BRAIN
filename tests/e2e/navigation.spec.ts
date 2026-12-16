import { expect, test } from '@playwright/test'
import { ALICE, entrar, irPara, preencherLogin, semRolagemHorizontal, vigiarErros, type Modulo } from './helpers'

const MODULOS: Modulo[] = ['Perguntar', 'Aprender', 'Memória', 'Grafo', 'Histórico', 'Configurações']
const ROTAS = ['/', '/aprender', '/memoria', '/grafo', '/historico', '/configuracoes']

test.describe('navegação e sessão', () => {
  test('sem sessão, a página principal redireciona para o login', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByPlaceholder('E-mail')).toBeVisible()
  })

  test('sem sessão, nenhuma tela interna abre', async ({ page }) => {
    for (const rota of ROTAS) {
      await page.goto(rota)
      await expect(page, rota).toHaveURL(/\/login(\?|$)/)
    }
  })

  test('senha errada mostra erro e permanece no login', async ({ page }) => {
    await page.goto('/login')
    await preencherLogin(page, ALICE, 'senha-errada')
    await expect(page.getByText('E-mail ou senha incorretos')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('usuário pendente vê o motivo do bloqueio', async ({ page }) => {
    await page.goto('/login')
    await preencherLogin(page, 'pendente.sintetico@example.test')
    await expect(page.getByText(/aguardando liberacao/i)).toBeVisible()
  })

  // Corrige o B11: no celular, as abas Grafo e Config ficavam fora da tela.
  test('nenhuma tela passa da largura do aparelho', async ({ page, isMobile }) => {
    await entrar(page, ALICE)
    for (const largura of isMobile ? [360, 390, 430] : [768, 1024, 1440]) {
      await page.setViewportSize({ width: largura, height: 800 })
      for (const rota of ROTAS) {
        await page.goto(rota)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await page.waitForLoadState('networkidle')
        await semRolagemHorizontal(page)
      }
    }
  })

  test('login, todos os módulos, recarregar, rota direta e sair', async ({ page }) => {
    const erros = vigiarErros(page)
    await entrar(page, ALICE)
    for (const m of MODULOS) {
      await irPara(page, m)
      await expect(page.getByRole('heading', { level: 1 })).toContainText(m === 'Perguntar' ? 'Olá' : m)
    }

    // Memória mostra os fragmentos da Alice, nunca os do Bob
    await irPara(page, 'Memória')
    await expect(page.getByText(/pão de fermentação natural/).first()).toBeVisible()
    await expect(page.getByText(/PRIVADO do Bob/)).toHaveCount(0)

    // Recarregar mantém a sessão E a tela
    await page.reload()
    await expect(page).toHaveURL(/\/memoria$/)
    await expect(page.getByRole('heading', { name: 'Memória', level: 1 })).toBeVisible()
    await page.goto('/historico')
    await expect(page.getByText('O que eu aprendi sobre reconhecimento de voz?')).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/memoria$/)

    await page.getByRole('button', { name: 'Minha conta' }).click()
    await page.getByRole('menuitem', { name: 'Sair' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/)
    expect(erros, `erros na página: ${erros.join(' | ')}`).toEqual([])
  })

  test('o rascunho em Aprender não se perde ao trocar de tela', async ({ page }) => {
    await entrar(page, ALICE)
    await irPara(page, 'Aprender')
    await page.getByLabel('O que você quer ensinar?').fill('rascunho que não pode sumir')
    await irPara(page, 'Memória')
    await irPara(page, 'Aprender')
    await expect(page.getByLabel('O que você quer ensinar?')).toHaveValue('rascunho que não pode sumir')
  })

  test('menu recolhe, continua utilizável e lembra a escolha', async ({ page, isMobile }) => {
    test.skip(isMobile, 'menu lateral só existe no computador')
    await entrar(page, ALICE)
    await page.getByRole('button', { name: 'Recolher menu' }).click()
    await expect(page.locator('aside').first()).toHaveCSS('width', '70px')
    await irPara(page, 'Grafo') // pelo nome acessível, com o texto escondido
    await page.reload()
    await expect(page.getByRole('button', { name: 'Expandir menu' })).toBeVisible()
    await page.getByRole('button', { name: 'Expandir menu' }).click()
    await expect(page.locator('aside').first()).toHaveCSS('width', '236px')
  })

  test('teclado: pular para o conteúdo, foco visível e Esc fecha menu e janela', async ({ page, isMobile }) => {
    test.skip(isMobile, 'teclado físico: computador')
    await entrar(page, ALICE)
    await page.goto('/memoria')
    await page.keyboard.press('Tab')
    const pular = page.getByRole('link', { name: 'Ir para o conteúdo' })
    await expect(pular).toBeFocused()
    expect(await pular.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid')
    await page.keyboard.press('Enter')
    await expect(page.locator('#conteudo')).toBeFocused()

    const conta = page.getByRole('button', { name: 'Minha conta' })
    await conta.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: 'Configurações' })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('menuitem', { name: 'Sair' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(conta).toBeFocused()

    await page.getByRole('button', { name: 'Mais opções' }).click()
    await page.getByRole('menuitem', { name: 'Limpar tudo' }).click()
    await expect(page.getByRole('dialog', { name: 'Apagar toda a memória?' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByText(/pão de fermentação natural/).first()).toBeVisible() // nada foi apagado
  })
})
