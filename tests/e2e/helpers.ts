import { expect, type Page } from '@playwright/test'

export const SENHA = 'Senha-Teste-123'
export const ALICE = 'alice.sintetica@example.test'
export const BOB = 'bob.sintetico@example.test'
export const ADMIN = 'admin.sintetico@example.test'

export async function preencherLogin(page: Page, email: string, senha = SENHA) {
  await page.getByPlaceholder('E-mail').fill(email)
  await page.getByPlaceholder('Senha', { exact: true }).fill(senha)
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click()
}

export async function entrar(page: Page, email: string) {
  await page.goto('/login')
  await preencherLogin(page, email)
  await expect(page).toHaveURL(/\/$/)
}

export type Modulo = 'Perguntar' | 'Aprender' | 'Memória' | 'Grafo' | 'Histórico' | 'Diário' | 'Revisão' | 'Configurações'
const ROTA: Record<Modulo, string> = { Perguntar: '/', Aprender: '/aprender', Memória: '/memoria', Grafo: '/grafo', Histórico: '/historico', Diário: '/diario', Revisão: '/revisao', Configurações: '/configuracoes' }

/** Navega tocando no menu visível: lateral no computador; barra inferior (e "Mais") no celular. */
export async function irPara(page: Page, modulo: Modulo) {
  const barra = page.getByRole('navigation', { name: 'Principal' })
  const link = barra.getByRole('link', { name: modulo === 'Perguntar' ? /^(Perguntar|Início)$/ : modulo, exact: true })
  if (await link.count()) await link.click()
  else {
    await barra.getByRole('button', { name: 'Mais' }).click()
    await page.getByRole('dialog').getByRole('link', { name: modulo, exact: true }).click()
  }
  await expect(page).toHaveURL((u) => u.pathname === ROTA[modulo])
}

/**
 * IA SIMULADA no navegador: nenhum provedor real é chamado. `partes` chegam uma a uma no formato
 * de streaming do AI SDK; `erros` responde com erro nas primeiras chamadas; `anotacao` vai antes do texto
 * (como a rota real manda o número da conversa e as fontes).
 */
export async function simularIA(page: Page, op: { partes?: string[]; intervalo?: number; falhas?: ({ status: number; corpo: unknown } | 'rede')[]; provedores?: string[]; anotacao?: unknown } = {}) {
  const ids = op.provedores ?? ['deepseek']
  const nomes: Record<string, string> = { deepseek: 'DeepSeek', openai: 'OpenAI', groq: 'Groq' }
  await page.route('**/api/ai/providers', (r) => r.fulfill({
    json: { providers: ['deepseek', 'openai', 'groq'].map((id) => ({ id, label: nomes[id], model: 'simulado', configured: ids.includes(id) })), selectedProvider: ids[0] ?? 'deepseek' },
  }))
  await page.addInitScript((cfg) => {
    const real = window.fetch
    const w = window as unknown as { consultas: unknown[]; abortadas: number }
    w.consultas = []; w.abortadas = 0
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (!url.endsWith('/api/query')) return real(input, init)
      w.consultas.push(JSON.parse(String(init?.body)))
      const falha = cfg.falhas[w.consultas.length - 1]
      if (falha === 'rede') throw new TypeError('Failed to fetch')
      if (falha) return new Response(JSON.stringify(falha.corpo), { status: falha.status, headers: { 'content-type': 'application/json' } })
      const enc = new TextEncoder()
      return new Response(new ReadableStream({
        async start(c) {
          let vivo = true
          if (cfg.anotacao !== null) c.enqueue(enc.encode(`8:${JSON.stringify([cfg.anotacao])}\n`))
          init?.signal?.addEventListener('abort', () => { vivo = false; w.abortadas++; c.error(new DOMException('Aborted', 'AbortError')) })
          for (const p of cfg.partes) {
            await new Promise((r) => setTimeout(r, cfg.intervalo))
            if (!vivo) return
            c.enqueue(enc.encode(`0:${JSON.stringify(p)}\n`))
          }
          c.enqueue(enc.encode('d:{"finishReason":"stop","usage":{"promptTokens":1,"completionTokens":1}}\n'))
          c.close()
        },
      }), { headers: { 'content-type': 'text/plain; charset=utf-8', 'x-vercel-ai-data-stream': 'v1' } })
    }
  }, { partes: op.partes ?? ['Resposta ', 'simulada.'], intervalo: op.intervalo ?? 80, falhas: op.falhas ?? [], anotacao: op.anotacao ?? null })
}

export const abrirConfig = (page: Page, categoria: string) => page.getByRole('button', { name: new RegExp(`^${categoria}`) }).click()

/** Nenhum elemento pode passar da largura da tela. */
export async function semRolagemHorizontal(page: Page) {
  const [scroll, largura] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
  expect(scroll, `página com ${scroll}px em tela de ${largura}px`).toBeLessThanOrEqual(largura)
}

export function vigiarErros(page: Page) {
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()) })
  return erros
}
