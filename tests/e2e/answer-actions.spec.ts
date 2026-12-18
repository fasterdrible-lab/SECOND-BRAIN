import { expect, test } from '@playwright/test'
import { ALICE, entrar, simularIA } from './helpers'

// Resposta do SB: "Ver fontes", 👍 / 👎 e compartilhar (mockup mobile_06). IA SIMULADA; a avaliação real
// (banco, dono da conversa) é testada em api-query.test.ts. Aqui a gravação da nota é interceptada.
const FONTES = [
  { id: 'syn-frag-a1', source: 'Artigo sintético: reconhecimento de voz', sourceType: 'url', createdAt: '2026-12-10T12:00:00.000Z', excerpt: 'Whisper transcreve áudio em vários idiomas.' },
  { id: 'syn-frag-a2', source: 'Anotação sintética', sourceType: 'text', createdAt: '2026-12-11T12:00:00.000Z', excerpt: 'Vosk funciona offline no Android.' },
]

test.describe('ações da resposta', () => {
  test('mostra as fontes usadas, avalia e compartilha', async ({ page, context }, info) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
    await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined }) })
    await simularIA(page, { partes: ['Na sua memória, ', 'o Whisper transcreve áudio [1].'], anotacao: { conversationId: 'conversa-e2e', sources: FONTES } })
    const notas: unknown[] = []
    await page.route('**/api/history/conversa-e2e', async (r) => {
      const corpo = r.request().postDataJSON() as { rating: number | null }
      notas.push(corpo)
      await r.fulfill({ json: { ok: true, rating: corpo.rating } })
    })
    await entrar(page, ALICE)
    await page.getByLabel('Sua pergunta').fill('o que aprendi sobre whisper?')
    await page.getByRole('button', { name: 'Enviar pergunta' }).click()
    await expect(page.getByText('o Whisper transcreve áudio [1].')).toBeVisible()

    // Fontes
    const ver = page.getByRole('button', { name: 'Ver fontes (2)' })
    await ver.click()
    const lista = page.getByRole('list', { name: 'Fontes da resposta' })
    await expect(lista.getByRole('listitem')).toHaveCount(2)
    await expect(lista.getByText('Artigo sintético: reconhecimento de voz')).toBeVisible()
    await expect(lista.getByText('Vosk funciona offline no Android.')).toBeVisible()
    await page.screenshot({ path: info.outputPath('resposta-fontes.png'), fullPage: true })
    await page.getByRole('button', { name: 'Ocultar fontes' }).click()
    await expect(lista).toHaveCount(0)

    // Avaliação: marca, troca e desmarca
    const util = page.getByRole('button', { name: 'Resposta útil' })
    const naoAjudou = page.getByRole('button', { name: 'Resposta não ajudou' })
    await util.click()
    await expect(util).toHaveAttribute('aria-pressed', 'true')
    await naoAjudou.click()
    await expect(naoAjudou).toHaveAttribute('aria-pressed', 'true')
    await expect(util).toHaveAttribute('aria-pressed', 'false')
    await naoAjudou.click()
    await expect(naoAjudou).toHaveAttribute('aria-pressed', 'false')
    expect(notas).toEqual([{ rating: 1 }, { rating: -1 }, { rating: null }])

    // Compartilhar sem a folha do sistema: copia
    await page.getByRole('button', { name: 'Compartilhar resposta' }).click()
    await expect(page.getByText('Resposta copiada. É só colar onde quiser.')).toBeVisible()
  })

  test('resposta sem número de conversa não mostra avaliação nem fontes (nada de botão que não grava)', async ({ page }) => {
    await simularIA(page)
    await entrar(page, ALICE)
    await page.getByLabel('Sua pergunta').fill('oi')
    await page.getByRole('button', { name: 'Enviar pergunta' }).click()
    await expect(page.getByText('Resposta simulada.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Compartilhar resposta' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Resposta útil' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Ver fontes/ })).toHaveCount(0)
  })
})
