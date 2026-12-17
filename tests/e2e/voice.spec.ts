import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ALICE, entrar, simularIA } from './helpers'

// Tarefa 12.3 — conversa por voz. Microfone FALSO do Chromium: toca um WAV sintético (som e depois
// silêncio), então gravação e detecção de silêncio são reais. A transcrição (Groq) e a IA são
// SIMULADAS; a voz do SB é registrada em vez de tocada. Não verifica um microfone nem uma voz reais.

/** WAV 16 kHz mono: 0,5 s de silêncio, 1,2 s de som, 4 s de silêncio. */
function wavSintetico(): string {
  const rate = 16000, total = Math.round(rate * 5.7)
  const data = Buffer.alloc(total * 2)
  for (let i = 0; i < total; i++) {
    const t = i / rate
    const v = t >= 0.5 && t < 1.7 ? Math.sin(2 * Math.PI * 440 * t) * 0.45 : 0
    data.writeInt16LE(Math.round(v * 32767), i * 2)
  }
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40)
  const dir = join(tmpdir(), 'sb-e2e-voz'); mkdirSync(dir, { recursive: true })
  const file = join(dir, 'fala.wav'); writeFileSync(file, Buffer.concat([h, data]))
  return file
}

test.use({
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavSintetico()}%noloop`] },
})

const PERGUNTA = 'O que eu já estudei sobre reconhecimento de voz?'

/** Registra o que o SB "falaria" (síntese de voz substituída) e simula a transcrição. */
async function prepararVoz(page: Page, transcricao: { status: number; json: unknown } = { status: 200, json: { text: PERGUNTA } }) {
  await page.addInitScript(() => {
    const w = window as unknown as { falas: string[] }
    w.falas = []
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [], cancel: () => {},
        speak: (u: SpeechSynthesisUtterance) => { w.falas.push(u.text); setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 50) },
      },
    })
  })
  const envios: number[] = []
  await page.route('**/api/voice/transcribe', async (r) => {
    envios.push(r.request().postDataBuffer()?.length ?? 0)
    await r.fulfill({ status: transcricao.status, json: transcricao.json })
  })
  return envios
}

/** Fotos para revisão visual, só com FOTOS=pasta (como screens.spec.ts). */
const foto = async (page: Page, nome: string) => { if (process.env.FOTOS) await page.screenshot({ path: join(process.env.FOTOS, `${test.info().project.name === 'mobile' ? 'celular' : 'computador'}-voz-${nome}.png`) }) }

const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Conversa por voz com o SB' })

test.describe('conversa por voz', () => {
  test('fala → para no silêncio → transcreve → busca sozinha em 3 s → lê a resposta em voz alta', async ({ page }) => {
    await simularIA(page, { partes: ['Você registrou ', '**Whisper** e Vosk. [fonte: Anotação sintética]'], intervalo: 900 })
    const envios = await prepararVoz(page)
    await entrar(page, ALICE)
    await page.getByRole('button', { name: 'Falar com o SB' }).click()

    await expect(dialogo(page)).toBeVisible()
    await expect(dialogo(page).getByText('Pode falar, Alice!')).toBeVisible()
    await foto(page, '1-ouvindo')
    // Para sozinho depois do som e envia um áudio de verdade.
    await expect(dialogo(page).getByText('Você perguntou:')).toBeVisible({ timeout: 15_000 })
    expect(envios.length).toBe(1)
    expect(envios[0]).toBeGreaterThan(1000)
    await expect(dialogo(page).getByText(`“${PERGUNTA}”`)).toBeVisible()
    await expect(dialogo(page).getByText(/Buscando em \d s/)).toBeVisible()
    await foto(page, '2-entendi')

    // Sem tocar em nada, pergunta e mostra as etapas reais.
    await expect(dialogo(page).getByText('Consultando sua memória…')).toBeVisible({ timeout: 5_000 })
    await foto(page, '3-processando')
    await expect(dialogo(page)).toBeHidden({ timeout: 10_000 })
    await expect(page.locator('.sb-bubble')).toHaveText(PERGUNTA)
    await expect(page.getByText('Você registrou Whisper e Vosk.')).toBeVisible()
    const consultas = await page.evaluate(() => (window as unknown as { consultas: { messages: { content: string }[] }[] }).consultas)
    expect(consultas.at(-1)!.messages.at(-1)!.content).toBe(PERGUNTA)

    // Leu a resposta sem a marcação e sem a citação.
    await expect.poll(() => page.evaluate(() => (window as unknown as { falas: string[] }).falas.join(' '))).toBe('Você registrou Whisper e Vosk.')
    await foto(page, '4-resposta')

    // E dá para ouvir de novo pelo botão da resposta.
    await page.getByRole('button', { name: 'Ouvir resposta' }).click()
    await expect.poll(() => page.evaluate(() => (window as unknown as { falas: string[] }).falas.length)).toBe(2)
  })

  test('Corrigir: a pessoa edita o que foi entendido antes de buscar', async ({ page }) => {
    await simularIA(page, { partes: ['Resposta simulada.'] })
    await prepararVoz(page, { status: 200, json: { text: 'O que eu já estudei sobre o vós?' } })
    await entrar(page, ALICE)
    await page.getByRole('button', { name: 'Falar com o SB' }).click()
    await dialogo(page).getByRole('button', { name: 'Corrigir' }).click({ timeout: 15_000 })
    const campo = dialogo(page).getByLabel('Corrija o que eu entendi:')
    await expect(campo).toBeFocused()
    await page.waitForTimeout(3500) // a contagem parou: nada foi enviado sozinho
    expect(await page.evaluate(() => (window as unknown as { consultas: unknown[] }).consultas.length)).toBe(0)
    await campo.fill('O que eu já estudei sobre o Vosk?')
    await dialogo(page).getByRole('button', { name: 'Buscar' }).click()
    await expect(page.locator('.sb-bubble')).toHaveText('O que eu já estudei sobre o Vosk?')
  })

  test('atalho /?voz=1 já abre escutando e limpa o endereço', async ({ page }) => {
    await simularIA(page)
    await prepararVoz(page)
    await entrar(page, ALICE)
    await page.goto('/?voz=1')
    await expect(dialogo(page).getByText('Ouvindo…', { exact: true })).toBeVisible()
    await expect(page).toHaveURL(/\/$/)
  })

  test('fechar durante a escuta não envia nada', async ({ page }) => {
    await simularIA(page)
    const envios = await prepararVoz(page)
    await entrar(page, ALICE)
    await page.getByRole('button', { name: 'Falar com o SB' }).click()
    await expect(dialogo(page).getByText('Ouvindo…', { exact: true })).toBeVisible()
    await dialogo(page).getByRole('button', { name: 'Fechar conversa por voz' }).click()
    await expect(dialogo(page)).toBeHidden()
    await page.waitForTimeout(4000)
    expect(envios).toEqual([])
    expect(await page.evaluate(() => (window as unknown as { consultas: unknown[] }).consultas.length)).toBe(0)
  })

  test('falha na transcrição aparece como erro, sem pergunta vazia', async ({ page }) => {
    await simularIA(page)
    await prepararVoz(page, { status: 503, json: { error: 'A conversa por voz precisa da chave da Groq (ou da OpenAI).' } })
    await entrar(page, ALICE)
    await page.getByRole('button', { name: 'Falar com o SB' }).click()
    await expect(page.getByText('A conversa por voz precisa da chave da Groq (ou da OpenAI).')).toBeVisible({ timeout: 15_000 })
    await expect(dialogo(page)).toBeHidden()
    expect(await page.evaluate(() => (window as unknown as { consultas: unknown[] }).consultas.length)).toBe(0)
  })
})
