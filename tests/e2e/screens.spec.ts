import { test } from '@playwright/test'
import { ADMIN, ALICE, entrar, simularIA } from './helpers'

// Fotos das telas para aprovação visual (dados sintéticos). Só roda quando pedido:
//   FOTOS=pasta npx playwright test screens
const pasta = process.env.FOTOS
test.skip(!pasta, 'defina FOTOS=pasta para gerar as imagens')

test('fotos', async ({ page, isMobile }) => {
  test.setTimeout(120_000)
  const nome = (n: string) => `${pasta}/${isMobile ? 'celular' : 'computador'}-${n}.png`
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 860 })
  await page.goto('/login')
  await page.waitForTimeout(500)
  await page.screenshot({ path: nome('1-login') })
  await simularIA(page, { provedores: ['deepseek', 'groq'], partes: ['Você registrou duas ferramentas de **reconhecimento de voz**:\n\n', '- **Whisper**: transcreve vários idiomas, inclusive português.\n', '- **Vosk**: roda sem internet, com precisão menor nos seus testes.\n\n[fonte: Anotação sintética]'] })
  await entrar(page, ALICE)
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: nome('2-perguntar') })
  await page.getByLabel('Sua pergunta').fill('O que eu já estudei sobre reconhecimento de voz?')
  await page.getByLabel('Sua pergunta').press('Enter')
  await page.getByText('disponível').waitFor()
  await page.screenshot({ path: nome('3-conversa') })
  for (const [i, r] of ['aprender', 'memoria', 'grafo', 'historico'].entries()) {
    await page.goto(`/${r}`)
    await page.waitForLoadState('networkidle')
    if (r === 'grafo') await page.waitForTimeout(3500)
    await page.screenshot({ path: nome(`${i + 4}-${r}`) })
  }
  await page.context().clearCookies()
  await entrar(page, ADMIN)
  await page.goto('/configuracoes')
  await page.getByRole('button', { name: /Gerenciamento de usuários/ }).click()
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: nome('8-configuracoes'), fullPage: true })
})
