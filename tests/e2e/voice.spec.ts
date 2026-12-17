import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { abrirConfig, ADMIN, ALICE, entrar, irPara, preencherLogin, simularIA } from './helpers'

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

  test('atalho sem login: entra e já abre escutando', async ({ page }) => {
    await simularIA(page)
    await prepararVoz(page)
    await page.goto('/?voz=1')
    await expect(page).toHaveURL(/\/login\?next=%2F%3Fvoz%3D1$/)
    await preencherLogin(page, ALICE)
    await expect(dialogo(page).getByText('Ouvindo…', { exact: true })).toBeVisible()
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
    await semReconhecimento(page)
    await entrar(page, ALICE)
    await page.getByRole('button', { name: 'Falar com o SB' }).click()
    await expect(page.getByText('A conversa por voz precisa da chave da Groq (ou da OpenAI).')).toBeVisible({ timeout: 15_000 })
    await expect(dialogo(page)).toBeHidden()
    expect(await page.evaluate(() => (window as unknown as { consultas: unknown[] }).consultas.length)).toBe(0)
  })

  test('transcrição sem limite: escuta de novo pelo navegador, e depois vai direto por ele', async ({ page }) => {
    await simularIA(page)
    const envios = await prepararVoz(page, { status: 429, json: { error: 'Limite de uso da Groq atingido. Tente de novo em instantes.' } })
    await reconhecimentoSimulado(page, 'Esbi, o que eu já estudei sobre voz?')
    await entrar(page, ALICE)
    await page.getByRole('button', { name: 'Falar com o SB' }).click()
    await expect(dialogo(page).getByText('Estou ouvindo pelo navegador', { exact: false })).toBeVisible({ timeout: 15_000 })
    await expect(dialogo(page).getByText('“SB, o que eu já estudei sobre voz?”')).toBeVisible({ timeout: 10_000 })
    expect(envios).toHaveLength(1)
    await dialogo(page).getByRole('button', { name: 'Buscar agora' }).click()
    await expect(dialogo(page)).toBeHidden({ timeout: 15_000 })
    // Na próxima, nem tenta o servidor.
    await page.getByRole('button', { name: 'Falar com o SB' }).click()
    await expect(dialogo(page).getByText('Estou ouvindo pelo navegador', { exact: false })).toBeVisible()
    await expect(dialogo(page).getByText('“SB, o que eu já estudei sobre voz?”')).toBeVisible({ timeout: 10_000 })
    expect(envios).toHaveLength(1)
  })

  test('sem o reconhecimento do navegador, o erro do servidor aparece', async ({ page }) => {
    await simularIA(page)
    await prepararVoz(page, { status: 429, json: { error: 'Limite de uso da Groq atingido. Tente de novo em instantes.' } })
    await semReconhecimento(page)
    await entrar(page, ALICE)
    await page.getByRole('button', { name: 'Falar com o SB' }).click()
    await expect(page.getByText('Limite de uso da Groq atingido. Tente de novo em instantes.')).toBeVisible({ timeout: 15_000 })
    await expect(dialogo(page)).toBeHidden()
  })
})

/** Navegador sem reconhecimento de voz (ex.: Safari antigo). */
const semReconhecimento = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as Record<string, unknown>
  delete w.SpeechRecognition; delete w.webkitSpeechRecognition
})

/** Reconhecimento do navegador SIMULADO: "ouve" a frase dada 1 s depois de começar. */
const reconhecimentoSimulado = (page: Page, frase: string) => page.addInitScript((f) => {
  class Falso {
    lang = ''; continuous = false; interimResults = false
    onresult: ((e: unknown) => void) | null = null; onerror: ((e: unknown) => void) | null = null; onend: (() => void) | null = null
    private t?: ReturnType<typeof setTimeout>
    start() { this.t = setTimeout(() => { this.onresult?.({ results: [Object.assign([{ transcript: f }], { isFinal: true })] }); this.onend?.() }, 1000) }
    stop() {}
    abort() { clearTimeout(this.t); this.onerror?.({ error: 'aborted' }); this.onend?.() }
  }
  Object.assign(window, { SpeechRecognition: Falso, webkitSpeechRecognition: Falso })
}, frase)

// Voz natural: /api/voice/speak SIMULADA (devolve um WAV curto, tocado de verdade pelo navegador).
test.describe('voz natural', () => {
  const RESPOSTA = 'Você registrou o Whisper e o Vosk. ' + 'Esta é uma frase de apoio para a resposta ficar longa. '.repeat(5)
  const falas = (page: Page) => page.evaluate(() => (window as unknown as { falas: string[] }).falas)

  async function vozNatural(page: Page, falhaNo?: number) {
    const som = readFileSync(wavSintetico())
    const curto = Buffer.from(som.subarray(0, 44 + 16000)); curto.writeUInt32LE(36 + 16000, 4); curto.writeUInt32LE(16000, 40) // 0,5 s
    const pedidos: string[] = []
    await page.route('**/api/voice/speak', async (r) => {
      if (r.request().method() === 'GET') return r.fulfill({ json: { ready: true } })
      pedidos.push((r.request().postDataJSON() as { text: string }).text)
      return pedidos.length === falhaNo ? r.fulfill({ status: 429, json: { error: 'limite' } }) : r.fulfill({ contentType: 'audio/wav', body: curto })
    })
    return pedidos
  }
  const perguntar = async (page: Page) => {
    await page.getByLabel('Sua pergunta').fill('O que sei de voz?')
    await page.getByLabel('Sua pergunta').press('Enter')
    await page.getByRole('button', { name: 'Ouvir resposta' }).click()
  }

  test('lê a resposta inteira em trechos, em ordem, sem usar a voz do aparelho', async ({ page }) => {
    await simularIA(page, { partes: [RESPOSTA] })
    await prepararVoz(page)
    const pedidos = await vozNatural(page)
    await entrar(page, ALICE)
    await perguntar(page)
    await expect(page.getByText('SB está falando…')).toBeVisible()
    await expect(page.getByText(/SB está falando/)).toBeHidden({ timeout: 15_000 })
    expect(pedidos.length).toBeGreaterThan(1)
    expect(pedidos.join(' ')).toBe(RESPOSTA.trim())
    expect(await falas(page)).toEqual([])
  })

  test('se o limite acaba no meio, a voz do aparelho fala só o que falta e a tela avisa', async ({ page }) => {
    await simularIA(page, { partes: [RESPOSTA] })
    await prepararVoz(page)
    const pedidos = await vozNatural(page, 2)
    await entrar(page, ALICE)
    await page.evaluate(() => { const s = window.speechSynthesis as unknown as { speak: (u: SpeechSynthesisUtterance) => void }; const antes = s.speak; s.speak = (u) => { setTimeout(() => antes(u), 800) } })
    await perguntar(page)
    await expect(page.getByText('SB está falando com a voz do aparelho…')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText(/SB está falando/)).toBeHidden({ timeout: 10_000 })
    expect([pedidos[0], ...await falas(page)].join(' ')).toBe(RESPOSTA.trim())
  })

  test('Parar interrompe e não pede o resto', async ({ page }) => {
    await simularIA(page, { partes: [RESPOSTA.repeat(4)] })
    await prepararVoz(page)
    const pedidos = await vozNatural(page)
    await entrar(page, ALICE)
    await perguntar(page)
    await page.getByRole('button', { name: 'Parar', exact: true }).click()
    await expect(page.getByText(/SB está falando/)).toBeHidden()
    const n = pedidos.length
    await page.waitForTimeout(1500)
    expect(pedidos.length).toBe(n)
    expect(await falas(page)).toEqual([])
  })

  test('quem escolhe a voz do aparelho não manda nada ao Google, mesmo depois de recarregar', async ({ page }) => {
    await simularIA(page, { partes: ['Resposta curta.'] })
    await prepararVoz(page)
    const pedidos = await vozNatural(page)
    await entrar(page, ALICE)
    await irPara(page, 'Configurações')
    await abrirConfig(page, 'Meu assistente SB')
    await expect(page.getByRole('radio', { name: /Aoede/ })).toBeChecked()
    await foto(page, '5-configuracoes')
    await page.getByRole('radio', { name: /Voz do aparelho/ }).check()
    await page.goto('/')
    await perguntar(page)
    await expect.poll(() => falas(page)).toEqual(['Resposta curta.'])
    expect(pedidos).toEqual([])
  })

  test('a tela mostra "SB"; a voz do aparelho recebe "Ess bi"', async ({ page }) => {
    await simularIA(page, { partes: ['Eu sou SB. A peça SB-12 é outra coisa.'] })
    await prepararVoz(page)
    await page.addInitScript(() => localStorage.setItem('sb-voz', 'aparelho'))
    await entrar(page, ALICE)
    await perguntar(page)
    await expect.poll(() => falas(page)).toEqual(['Eu sou Ess bi. A peça SB-12 é outra coisa.'])
    await expect(page.getByText('Eu sou SB. A peça SB-12 é outra coisa.').first()).toBeVisible()
    await expect(page.getByText(/Ess ?bi/)).toHaveCount(0)
  })

  test('admin vê o campo da chave e o limite; usuário comum não', async ({ page }) => {
    await entrar(page, ADMIN)
    await irPara(page, 'Configurações')
    await abrirConfig(page, 'Inteligência artificial')
    const painel = page.getByRole('region', { name: 'Voz natural (Google)' })
    await expect(painel.getByText('Sem chave')).toBeVisible()
    await expect(painel.getByLabel('Limite de caracteres por mês')).toHaveValue('100000')
    await expect(painel.getByRole('button', { name: 'Salvar voz' })).toBeDisabled()
    await painel.getByLabel('Limite de caracteres por mês').fill('2000000')
    await expect(painel.getByRole('alert')).toContainText('1.000.000')
    await painel.scrollIntoViewIfNeeded()
    await foto(page, '6-chave')
  })
})
