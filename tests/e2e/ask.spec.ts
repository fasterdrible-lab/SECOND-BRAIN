import { expect, test } from '@playwright/test'
import { ALICE, entrar, irPara, semRolagemHorizontal, simularIA, vigiarErros } from './helpers'

const FRASE = 'Eu não preciso lembrar onde guardei uma informação. Preciso apenas perguntar ao meu segundo cérebro.'

// Tarefa 2.5 — tela Perguntar. A IA é SIMULADA (ver helpers.ts); memória e histórico são reais (banco de teste).
test.describe('tela Perguntar', () => {
  test('é a primeira tela, com saudação, frase obrigatória inteira e números reais', async ({ page }) => {
    const erros = vigiarErros(page)
    await simularIA(page)
    await entrar(page, ALICE)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Olá, Alice! Eu sou SB, seu segundo cérebro.')
    await expect(page.locator('main')).toContainText(FRASE)

    // Os contadores são os do banco, conferidos pela API.
    const { fragments } = await (await page.request.get('/api/fragments')).json() as { fragments: { source: string; topics: string[] }[] }
    expect(fragments.length).toBeGreaterThan(0)
    const resumo = page.getByRole('complementary', { name: 'Resumo' })
    await expect(resumo.getByRole('listitem').nth(0)).toHaveText(`${fragments.length}fragmentos`)
    await expect(resumo.getByRole('listitem').nth(1)).toHaveText(`${new Set(fragments.map((f) => f.source.trim().toLowerCase()).filter(Boolean)).size}fontes`)
    await expect(resumo.getByRole('listitem').nth(2)).toHaveText(`${new Set(fragments.flatMap((f) => f.topics.map((t) => t.toLowerCase()))).size}tópicos`)
    await expect(resumo.getByText('Atividade recente')).toBeVisible()
    await expect(resumo.getByText(/Bob/)).toHaveCount(0)
    await semRolagemHorizontal(page)
    expect(erros, erros.join(' | ')).toEqual([])
  })

  test('envia com Enter, mostra a resposta chegando e a conversa sobrevive à navegação', async ({ page }) => {
    await simularIA(page, { partes: ['Você estudou ', '**Whisper**', ' e Vosk.'], intervalo: 300 })
    await entrar(page, ALICE)
    const campo = page.getByLabel('Sua pergunta')
    await expect(page.getByRole('button', { name: 'Enviar pergunta' })).toBeDisabled()
    await campo.fill('O que sei de voz?')
    await campo.press('Enter')
    await expect(campo).toHaveValue('')
    await expect(page.getByText('Buscando na sua memória…')).toBeVisible()
    await expect(page.getByText('Você estudou', { exact: false })).toBeVisible() // já aparece antes de terminar
    await expect(page.getByRole('button', { name: 'Interromper resposta' })).toBeVisible()
    await expect(page.getByText('Você estudou Whisper e Vosk.')).toBeVisible()
    await expect(page.getByText('disponível')).toBeVisible()

    await irPara(page, 'Memória')
    await irPara(page, 'Perguntar')
    await expect(page.getByText('Você estudou Whisper e Vosk.')).toBeVisible()
    await semRolagemHorizontal(page)
    await page.getByRole('button', { name: 'Nova conversa' }).click()
    await expect(page.getByRole('heading', { name: /Olá, Alice/ })).toBeVisible()
  })

  test('interromper para a resposta e mantém o que já chegou', async ({ page }) => {
    await simularIA(page, { partes: ['Primeira parte. ', 'Segunda parte.', ' Terceira.'], intervalo: 900 })
    await entrar(page, ALICE)
    await page.getByLabel('Sua pergunta').fill('teste')
    await page.getByRole('button', { name: 'Enviar pergunta' }).click()
    await expect(page.getByText('Primeira parte.')).toBeVisible()
    await page.getByRole('button', { name: 'Interromper resposta' }).click()
    await expect(page.getByText('Resposta interrompida.')).toBeVisible()
    await page.waitForTimeout(2200)
    await expect(page.getByText('Segunda parte.')).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { abortadas: number }).abortadas)).toBe(1)
    await expect(page.getByLabel('Sua pergunta')).toBeEnabled()
  })

  test('sem conexão: avisa e "Tentar de novo" refaz a mesma pergunta', async ({ page }) => {
    await simularIA(page, { falhas: ['rede'], partes: ['Agora foi.'] })
    await entrar(page, ALICE)
    await page.getByLabel('Sua pergunta').fill('pergunta X')
    await page.getByLabel('Sua pergunta').press('Enter')
    await expect(page.getByText(/Sem conexão com o servidor/)).toBeVisible()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByText('Agora foi.')).toBeVisible()
    const consultas = await page.evaluate(() => (window as unknown as { consultas: { messages: { role: string; content: string }[] }[] }).consultas)
    expect(consultas.map((c) => c.messages.map((m) => m.content))).toEqual([['pergunta X'], ['pergunta X']])
  })

  test('falha da IA: oferece o outro provedor configurado e passa a usá-lo', async ({ page }) => {
    await simularIA(page, { provedores: ['deepseek', 'groq'], falhas: [{ status: 503, corpo: { error: 'DeepSeek indisponível.', provider: 'deepseek' } }], partes: ['Pelo Groq.'] })
    await entrar(page, ALICE)
    await expect(page.getByLabel('Provedor de IA')).toHaveValue('deepseek')
    await page.getByLabel('Sua pergunta').fill('oi')
    await page.getByLabel('Sua pergunta').press('Enter')
    await expect(page.getByText('DeepSeek indisponível.')).toBeVisible()
    await expect(page.getByText('falhou na última pergunta')).toBeVisible()
    await page.getByRole('button', { name: 'Tentar com Groq' }).click()
    await expect(page.getByText('Pelo Groq.')).toBeVisible()
    await expect(page.getByLabel('Provedor de IA')).toHaveValue('groq')
    const provedores = await page.evaluate(() => (window as unknown as { consultas: { provider: string }[] }).consultas.map((c) => c.provider))
    expect(provedores).toEqual(['deepseek', 'groq'])
  })

  test('sugestões usam os tópicos reais e enviam a pergunta', async ({ page }) => {
    await simularIA(page)
    await entrar(page, ALICE)
    await page.getByRole('button', { name: 'O que eu já estudei sobre reconhecimento de voz?' }).click()
    await expect(page.getByText('Resposta simulada.')).toBeVisible()
    await expect(page.locator('main').getByText('O que eu já estudei sobre reconhecimento de voz?')).toBeVisible()
  })

  test('memória vazia: zeros, convite para ensinar e nenhum dado inventado', async ({ page }) => {
    await simularIA(page)
    await page.route('**/api/fragments', (r) => r.fulfill({ json: { fragments: [], total: 0, limit: 100 } }))
    await page.route('**/api/history', (r) => r.fulfill({ json: { conversations: [], total: 0 } }))
    await entrar(page, ALICE)
    await expect(page.getByText('Sua memória ainda está vazia.', { exact: false })).toBeVisible()
    await expect(page.getByText('Nada por aqui ainda.', { exact: false })).toBeVisible()
    const itens = page.getByRole('complementary', { name: 'Resumo' }).getByRole('listitem')
    await expect(itens).toHaveText(['0fragmentos', '0fontes', '0tópicos'])
    await expect(page.getByText('Sugestões para você')).toHaveCount(0)
  })

  test('erro ao carregar a memória aparece como erro, não como zero', async ({ page }) => {
    await simularIA(page)
    await page.route('**/api/fragments', (r) => r.fulfill({ status: 500, json: { error: 'Erro ao carregar a memória' } }))
    await entrar(page, ALICE)
    await expect(page.getByText('Erro ao carregar a memória').first()).toBeVisible()
    await expect(page.getByText('fragmentos', { exact: true })).toHaveCount(0)
  })

  test('sem IA configurada (situação real do banco de teste): avisa e não deixa enviar', async ({ page }) => {
    await entrar(page, ALICE)
    await expect(page.getByText(/Nenhuma IA configurada/)).toBeVisible()
    await page.getByLabel('Sua pergunta').fill('oi')
    await expect(page.getByRole('button', { name: 'Enviar pergunta' })).toBeDisabled()
  })

  test('anexo vai de verdade para a memória', async ({ page }) => {
    await simularIA(page)
    await entrar(page, ALICE)
    await page.locator('input[type="file"]').setInputFiles({ name: 'anexo-perguntar.txt', mimeType: 'text/plain', buffer: Buffer.from('Anotação sintética enviada pela tela Perguntar, longa o bastante para virar um fragmento.') })
    await expect(page.getByText(/"anexo-perguntar\.txt" processado!/)).toBeVisible({ timeout: 20_000 })
    await irPara(page, 'Memória')
    await expect(page.getByText('anexo-perguntar.txt', { exact: true })).toBeVisible()
    // Limpa o que este teste criou, pela própria tela.
    await page.getByLabel('Buscar na memória').fill('anexo-perguntar')
    await page.getByRole('button', { name: 'Opções: anexo-perguntar.txt' }).click()
    await page.getByRole('menuitem', { name: 'Apagar' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Apagar' }).click()
    await expect(page.getByText('Nada encontrado')).toBeVisible()
  })

  // O microfone do Perguntar abre a conversa por voz (12.3, ver voice.spec.ts); o ditado ficou no Aprender.
  test('navegador sem ditado: o microfone do Aprender explica em vez de falhar calado', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, 'SpeechRecognition', { value: undefined }); Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined }) })
    await simularIA(page)
    await entrar(page, ALICE)
    await irPara(page, 'Aprender')
    await page.getByRole('button', { name: 'Ditar' }).click()
    await expect(page.getByText(/não tem ditado por voz/)).toBeVisible()
  })

  test('navegador que não grava áudio: "Falar com o SB" explica em vez de falhar calado', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, 'MediaRecorder', { value: undefined }) })
    await simularIA(page)
    await entrar(page, ALICE)
    await page.getByRole('button', { name: 'Falar com o SB' }).click()
    await expect(page.getByText(/não grava áudio/)).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
