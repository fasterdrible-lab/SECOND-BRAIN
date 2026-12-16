// Admin → chaves de API: permissão, cifra no banco, máscara na resposta, efeito no app.
// Nenhuma chamada real a provedores: o fetch do teste de chave é simulado.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type mysql from 'mysql2/promise'
import { GET as getSettings, PUT as putSettings } from '@/app/api/admin/ai-settings/route'
import { POST as testKey } from '@/app/api/admin/ai-settings/test/route'
import { GET as providersGet } from '@/app/api/ai/providers/route'
import { getAiEnv, invalidateAiSettingsCache } from '@/lib/aiSettings'
import { db } from '@/lib/db'
import { req, USERS } from './helpers'

// Chaves SINTÉTICAS, nunca válidas em provedor nenhum.
const CHAVE_DEEPSEEK = 'fake-sintetica-deepseek-teste-0000000000a9a8'
const CHAVE_OPENAI = 'fake-sintetica-openai-teste-00000000000000b7c6'

const put = (userId: string, body: unknown) => putSettings(req('/api/admin/ai-settings', { method: 'PUT', userId, body }))
const get = (userId: string) => getSettings(req('/api/admin/ai-settings', { userId }))
const rawSettings = async () => {
  const [rows] = await db().query<mysql.RowDataPacket[]>("SELECT name, value, updated_by FROM sb_settings WHERE name LIKE 'ai.%' ORDER BY name")
  return rows
}

beforeAll(async () => {
  await db().execute('CREATE TABLE IF NOT EXISTS sb_settings (name VARCHAR(100) PRIMARY KEY, value TEXT NOT NULL, updated_by VARCHAR(36) NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)')
  await db().execute("DELETE FROM sb_settings WHERE name LIKE 'ai.%'")
  invalidateAiSettingsCache()
})
afterAll(async () => {
  await db().execute("DELETE FROM sb_settings WHERE name LIKE 'ai.%'")
  invalidateAiSettingsCache()
})

describe('permissão', () => {
  it.each([
    ['sem usuário', undefined],
    ['usuário comum', USERS.alice.id],
    ['usuário desativado', USERS.desativado.id],
    ['usuário pendente', USERS.pendente.id],
  ])('%s → 403 em GET, PUT e teste de chave', async (_n, userId) => {
    expect((await getSettings(req('/api/admin/ai-settings', { userId }))).status).toBe(403)
    expect((await putSettings(req('/api/admin/ai-settings', { method: 'PUT', userId, body: { defaultProvider: 'openai' } }))).status).toBe(403)
    expect((await testKey(req('/api/admin/ai-settings/test', { method: 'POST', userId, body: { provider: 'openai', apiKey: CHAVE_OPENAI } }))).status).toBe(403)
  })

  it('nada foi gravado pelas tentativas sem permissão', async () => {
    expect(await rawSettings()).toHaveLength(0)
  })
})

describe('salvar e ler', () => {
  it('admin salva a chave → banco guarda só cifrado, com autoria', async () => {
    const res = await put(USERS.admin.id, { providers: { deepseek: { apiKey: CHAVE_DEEPSEEK } } })
    expect(res.status).toBe(200)
    const rows = await rawSettings()
    const row = rows.find((r) => r.name === 'ai.key.deepseek')!
    expect(row.value).toMatch(/^v1:/)
    expect(row.value).not.toContain('fake-sintetica')
    expect(row.updated_by).toBe(USERS.admin.id)
  })

  it('GET mostra a origem e só os 4 últimos caracteres; a resposta inteira não contém a chave', async () => {
    const res = await get(USERS.admin.id)
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const text = await res.text()
    expect(text).not.toContain(CHAVE_DEEPSEEK)
    expect(text).not.toContain('fake-sintetica')
    const d = JSON.parse(text)
    const ds = d.providers.find((p: { id: string }) => p.id === 'deepseek')
    expect(ds).toMatchObject({ source: 'admin', keyHint: '••••a9a8' })
    expect(d.encryptionReady).toBe(true)
  })

  it('a chave salva passa a valer no app (/api/ai/providers e getAiEnv)', async () => {
    const d = await (await providersGet()).json()
    expect(d.providers.find((p: { id: string }) => p.id === 'deepseek').configured).toBe(true)
    expect(d.selectedProvider).toBe('deepseek')
    expect((await getAiEnv()).DEEPSEEK_API_KEY).toBe(CHAVE_DEEPSEEK)
  })

  it('modelo e provedor principal: escolha do admin é respeitada (B5)', async () => {
    const res = await put(USERS.admin.id, { defaultProvider: 'openai', providers: { openai: { apiKey: CHAVE_OPENAI, model: 'gpt-4.1-mini' } } })
    expect(res.status).toBe(200)
    const d = await (await providersGet()).json()
    expect(d.selectedProvider).toBe('openai')
    expect(d.providers.find((p: { id: string }) => p.id === 'openai').model).toBe('gpt-4.1-mini')
  })

  it('remover a chave salva → volta para "sem chave" (o env de teste não tem chave)', async () => {
    expect((await put(USERS.admin.id, { defaultProvider: null, providers: { openai: { apiKey: null, model: null } } })).status).toBe(200)
    const d = await (await get(USERS.admin.id)).json()
    expect(d.providers.find((p: { id: string }) => p.id === 'openai')).toMatchObject({ source: 'none', keyHint: null, model: 'gpt-4o-mini' })
    expect(d.preferredProvider).toBeNull()
    expect((await rawSettings()).map((r) => r.name)).toEqual(['ai.key.deepseek'])
  })

  it('entrada inválida → 400 sem gravar nada', async () => {
    const antes = await rawSettings()
    for (const body of [{ providers: { deepseek: { apiKey: 'curta' } } }, { defaultProvider: 'gemini' }]) {
      const res = await put(USERS.admin.id, body)
      expect(res.status).toBe(400)
      expect(await res.text()).not.toContain('curta')
    }
    const raw = await putSettings(req('/api/admin/ai-settings', { method: 'PUT', userId: USERS.admin.id, rawBody: '{quebrado' }))
    expect(raw.status).toBe(400)
    expect(await rawSettings()).toEqual(antes)
  })

  it('servidor sem AI_SETTINGS_KEY → 503 ao salvar chave, nada gravado', async () => {
    const original = process.env.AI_SETTINGS_KEY
    process.env.AI_SETTINGS_KEY = ''
    try {
      const antes = await rawSettings()
      const res = await put(USERS.admin.id, { providers: { openai: { apiKey: CHAVE_OPENAI } } })
      expect(res.status).toBe(503)
      expect(await rawSettings()).toEqual(antes)
    } finally {
      process.env.AI_SETTINGS_KEY = original
      invalidateAiSettingsCache()
    }
  })
})

describe('teste de chave', () => {
  it('chave digitada: chama o provedor certo e devolve o resultado sem ecoar a chave', async () => {
    const fake = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}', { status: 401 }))
    vi.stubGlobal('fetch', fake)
    try {
      const res = await testKey(req('/api/admin/ai-settings/test', { method: 'POST', userId: USERS.admin.id, body: { provider: 'openai', apiKey: CHAVE_OPENAI } }))
      expect(res.status).toBe(200)
      const text = await res.text()
      expect(text).not.toContain(CHAVE_OPENAI)
      expect(JSON.parse(text)).toMatchObject({ ok: false, status: 401 })
      expect(fake.mock.calls[0][0]).toBe('https://api.openai.com/v1/models')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('sem chave digitada: testa a chave salva no servidor', async () => {
    const fake = vi.fn(async (_url: string, init: RequestInit) => new Response('{}', { status: (init.headers as Record<string, string>).authorization === `Bearer ${CHAVE_DEEPSEEK}` ? 200 : 401 }))
    vi.stubGlobal('fetch', fake)
    try {
      const d = await (await testKey(req('/api/admin/ai-settings/test', { method: 'POST', userId: USERS.admin.id, body: { provider: 'deepseek' } }))).json()
      expect(d).toMatchObject({ ok: true, status: 200 })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('provedor sem chave configurada → ok:false sem chamar a rede', async () => {
    const fake = vi.fn()
    vi.stubGlobal('fetch', fake)
    try {
      const d = await (await testKey(req('/api/admin/ai-settings/test', { method: 'POST', userId: USERS.admin.id, body: { provider: 'openai' } }))).json()
      expect(d.ok).toBe(false)
      expect(fake).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('provedor inválido → 400', async () => {
    const res = await testKey(req('/api/admin/ai-settings/test', { method: 'POST', userId: USERS.admin.id, body: { provider: 'gemini' } }))
    expect(res.status).toBe(400)
  })
})
