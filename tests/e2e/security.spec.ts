import { expect, test, type Page } from '@playwright/test'

// Tarefa 1.7 — cabeçalhos de segurança no build de produção (next start) e nenhuma violação de
// CSP ao usar o app de verdade (todas as abas, ditado, gráfico, upload).
const SENHA = 'Senha-Teste-123'

function vigiarCsp(page: Page) {
  const violacoes: string[] = []
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) violacoes.push(m.text()) })
  page.on('pageerror', (e) => { if (/Content Security Policy|Refused to/i.test(e.message)) violacoes.push(e.message) })
  return violacoes
}

test.describe('segurança', () => {
  test('cabeçalhos em páginas e na API', async ({ request }) => {
    for (const path of ['/login', '/register', '/']) {
      const res = await request.get(path, { maxRedirects: 0 })
      const h = res.headers()
      expect(h['content-security-policy'], path).toContain("default-src 'self'")
      expect(h['content-security-policy']).toContain("frame-ancestors 'none'")
      expect(h['content-security-policy']).toContain("object-src 'none'")
      expect(h['content-security-policy']).not.toContain('unsafe-eval')
      expect(h['strict-transport-security']).toBe('max-age=31536000')
      expect(h['x-content-type-options']).toBe('nosniff')
      expect(h['x-frame-options']).toBe('DENY')
      expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin')
      expect(h['permissions-policy']).toContain('camera=()')
      expect(h['x-powered-by'], 'não anuncia a tecnologia').toBeUndefined()
    }
    const api = await request.get('/api/fragments')
    expect(api.status()).toBe(401)
    expect(api.headers()['cache-control']).toBe('no-store')
    expect(api.headers()['x-content-type-options']).toBe('nosniff')
  })

  test('POST de outra origem é recusado (CSRF)', async ({ request }) => {
    const res = await request.post('/api/auth/login', {
      headers: { origin: 'https://site-malicioso.example' },
      data: { email: 'bob.sintetico@example.test', password: SENHA },
    })
    expect(res.status()).toBe(403)
  })

  test('uso real do app sem nenhuma violação de CSP; cookie de sessão protegido', async ({ page, context, isMobile }) => {
    test.skip(isMobile, 'B11: abas fora da tela no celular; a CSP é a mesma')
    const violacoes = vigiarCsp(page)
    await page.goto('/login')
    await page.goto('/register')
    await page.goto('/login')
    await page.getByPlaceholder('seu@email.com').fill('alice.sintetica@example.test')
    await page.getByPlaceholder('••••••••').fill(SENHA)
    await page.locator('form').getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/$/)

    const cookie = (await context.cookies()).find((c) => c.name === 'sb_session')
    expect(cookie?.httpOnly).toBe(true)
    expect(cookie?.secure).toBe(true)
    expect(cookie?.sameSite).toBe('Strict')
    expect(await page.evaluate(() => document.cookie)).not.toContain('sb_session')

    for (const aba of ['Perguntar', 'Histórico', 'Memória', 'Grafo', 'Config', 'Aprender']) {
      await page.getByRole('button', { name: aba, exact: true }).click()
      await page.waitForTimeout(aba === 'Grafo' ? 2500 : 600)
    }
    // Upload de texto: fetch + FormData passam pela CSP.
    await page.locator('input[type="file"][accept=".txt,.md,.pdf"]').setInputFiles({
      name: 'csp-e2e.txt', mimeType: 'text/plain',
      buffer: Buffer.from('Anotação sintética de teste de CSP, longa o bastante para virar um fragmento de conhecimento.'),
    })
    await expect(page.getByText(/"csp-e2e\.txt" processado!/)).toBeVisible({ timeout: 20_000 })
    expect(violacoes, violacoes.join('\n')).toEqual([])
  })
})
