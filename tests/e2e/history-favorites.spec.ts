import { expect, test } from '@playwright/test'
import { ALICE, BOB, entrar, irPara, semRolagemHorizontal } from './helpers'

// Histórico: conversas favoritas (mockups desktop_08 / mobile_12). Usa conversas sintéticas do seed;
// desktop e mobile rodam juntos, então cada um usa a conversa de uma conta diferente. Desmarca no fim.
test.describe('histórico: favoritas', () => {
  test('marca a estrela, filtra em Favoritas e mantém depois de recarregar', async ({ page }, info) => {
    const [conta, pergunta] = info.project.name === 'mobile' ? [BOB, 'Como faço café no V60?'] : [ALICE, 'Qual delas eu já testei?']
    await entrar(page, conta)
    await irPara(page, 'Histórico')
    const filtros = page.getByRole('group', { name: 'Filtrar conversas' })
    await expect(filtros.getByRole('button', { name: 'Favoritas (0)' })).toBeVisible()

    const estrela = page.getByRole('button', { name: `Favorita: ${pergunta}` })
    await expect(estrela).toHaveAttribute('aria-pressed', 'false')
    await estrela.click()
    await expect(estrela).toHaveAttribute('aria-pressed', 'true')
    await filtros.getByRole('button', { name: 'Favoritas (1)' }).click()
    await expect(page.getByRole('listitem')).toHaveCount(1)
    await expect(page.getByText(pergunta)).toBeVisible()
    await page.screenshot({ path: info.outputPath('historico-favoritas.png'), fullPage: true })
    await semRolagemHorizontal(page)

    await page.reload()
    await filtros.getByRole('button', { name: 'Favoritas (1)' }).click()
    await expect(estrela).toHaveAttribute('aria-pressed', 'true')

    // Desmarcar tira da lista de favoritas e mostra como marcar
    await estrela.click()
    await expect(page.getByText('Toque na estrela de uma conversa para ela aparecer aqui.')).toBeVisible()
    await expect(filtros.getByRole('button', { name: 'Favoritas (0)' })).toBeVisible()

    // Apagar ficou no menu ⋮ (só abre o menu e confere; não apaga a conversa do seed)
    await filtros.getByRole('button', { name: /^Todas/ }).click()
    await page.getByRole('button', { name: `Opções: ${pergunta}` }).click()
    await expect(page.getByRole('menuitem', { name: 'Apagar conversa' })).toBeVisible()
  })
})
