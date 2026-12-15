// POST /api/ingest/url: a rota usa a busca protegida (Tarefa 1.4). Nada é salvo quando recusa.
import { describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/ingest/url/route'
import { readKnowledgeLight } from '@/lib/knowledge'
import { req, USERS } from './helpers'

const importar = (url: unknown) => POST(req('/api/ingest/url', { method: 'POST', userId: USERS.bob.id, body: { url } }))

describe('importação de URL protegida contra SSRF', () => {
  it.each([
    ['http://127.0.0.1:3001/api/admin/users', 400],
    ['http://172.20.0.1/', 400],
    ['http://169.254.169.254/latest/meta-data/', 400],
    ['http://localhost/', 400],
    ['http://[::1]/', 400],
    ['file:///etc/passwd', 400],
    ['http://exemplo.com:3306/', 400],
    ['não é url', 400],
    ['', 400],
    [123, 400],
    ['http://nao-existe.invalid/', 422],
  ])('%s → %i, nada salvo, mensagem sem detalhes internos', async (url, status) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const antes = (await readKnowledgeLight(USERS.bob.id)).fragments.length
    const res = await importar(url)
    expect(res.status).toBe(status)
    const { error } = await res.json()
    expect(error).toBeTruthy()
    expect(error).not.toMatch(/ECONN|ENOTFOUND|at |stack|127\.0\.0\.1|169\.254/)
    expect((await readKnowledgeLight(USERS.bob.id)).fragments.length).toBe(antes)
    warn.mockRestore()
  })
})
