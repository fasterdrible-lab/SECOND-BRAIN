// Partes puras de aiSettings: precedência admin > env, validação e teste de chave (fetch simulado).
import { describe, expect, it, vi } from 'vitest'
import { checkProviderKey, mergeAiEnv, validateAiSettingsInput } from '@/lib/aiSettings'
import { encryptSecret } from '@/lib/secretBox'

const CIFRA = { AI_SETTINGS_KEY: 'k'.repeat(32) }
const CHAVE_ADMIN = 'fake-admin-sintetica-000000000000000001'
const CHAVE_ENV = 'fake-env-sintetica-0000000000000000002'

describe('mergeAiEnv', () => {
  it('chave salva pelo admin vence a do env', () => {
    const stored = new Map([['ai.key.deepseek', encryptSecret(CHAVE_ADMIN, CIFRA)]])
    const r = mergeAiEnv({ ...CIFRA, DEEPSEEK_API_KEY: CHAVE_ENV }, stored)
    expect(r.env.DEEPSEEK_API_KEY).toBe(CHAVE_ADMIN)
    expect(r.sources.deepseek).toBe('admin')
  })

  it('sem chave salva, vale a do env; sem nenhuma, "none"', () => {
    const r = mergeAiEnv({ ...CIFRA, OPENAI_API_KEY: CHAVE_ENV }, new Map())
    expect(r.env.OPENAI_API_KEY).toBe(CHAVE_ENV)
    expect(r.sources.openai).toBe('env')
    expect(r.sources.deepseek).toBe('none')
  })

  it('chave salva ilegível (cifra trocada) é ignorada e reportada; a do env continua valendo', () => {
    const stored = new Map([['ai.key.openai', encryptSecret(CHAVE_ADMIN, CIFRA)]])
    const r = mergeAiEnv({ AI_SETTINGS_KEY: 'z'.repeat(32), OPENAI_API_KEY: CHAVE_ENV }, stored)
    expect(r.env.OPENAI_API_KEY).toBe(CHAVE_ENV)
    expect(r.sources.openai).toBe('env')
    expect(r.unreadable).toEqual(['openai'])
  })

  it('sem AI_SETTINGS_KEY, chaves salvas não são usadas', () => {
    const stored = new Map([['ai.key.deepseek', encryptSecret(CHAVE_ADMIN, CIFRA)]])
    const r = mergeAiEnv({}, stored)
    expect(r.env.DEEPSEEK_API_KEY).toBeUndefined()
    expect(r.unreadable).toEqual(['deepseek'])
  })

  it('modelo e provedor principal salvos sobrepõem o env; provedor inválido é ignorado', () => {
    const r = mergeAiEnv({ DEEPSEEK_MODEL: 'env-model' }, new Map([['ai.model.deepseek', 'admin-model'], ['ai.default_provider', 'openai']]))
    expect(r.env.DEEPSEEK_MODEL).toBe('admin-model')
    expect(r.env.AI_CHAT_PROVIDER).toBe('openai')
    expect(mergeAiEnv({ AI_CHAT_PROVIDER: 'deepseek' }, new Map([['ai.default_provider', 'hacker']])).env.AI_CHAT_PROVIDER).toBe('deepseek')
  })

  it('não altera o objeto env recebido', () => {
    const env = { ...CIFRA }
    mergeAiEnv(env, new Map([['ai.key.deepseek', encryptSecret(CHAVE_ADMIN, CIFRA)]]))
    expect(env).toEqual(CIFRA)
  })
})

describe('validateAiSettingsInput', () => {
  it('aceita chave, modelo, remoção e provedor principal', () => {
    const r = validateAiSettingsInput({ defaultProvider: 'openai', providers: { deepseek: { apiKey: `  ${CHAVE_ADMIN}  `, model: 'deepseek-chat' }, openai: { apiKey: null, model: '' } } })
    expect(r).toEqual({ ok: true, value: { defaultProvider: 'openai', providers: { deepseek: { apiKey: CHAVE_ADMIN, model: 'deepseek-chat' }, openai: { apiKey: null, model: null } } } })
  })

  it.each([
    ['corpo nulo', null],
    ['provedor principal desconhecido', { defaultProvider: 'gemini' }],
    ['provedor desconhecido', { providers: { gemini: { apiKey: CHAVE_ADMIN } } }],
    ['chave curta', { providers: { deepseek: { apiKey: 'fake-123' } } }],
    ['chave com espaço no meio', { providers: { deepseek: { apiKey: 'fake-abc def-0000000000000000000' } } }],
    ['chave não-texto', { providers: { deepseek: { apiKey: 12345 } } }],
    ['modelo com caracteres proibidos', { providers: { openai: { model: 'gpt; DROP TABLE' } } }],
    ['entrada de provedor não-objeto', { providers: { openai: 'x' } }],
  ])('recusa: %s', (_nome, body) => {
    expect(validateAiSettingsInput(body).ok).toBe(false)
  })

  it('a mensagem de erro nunca repete a chave enviada', () => {
    const r = validateAiSettingsInput({ providers: { deepseek: { apiKey: 'fake-curta' } } })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).not.toContain('fake-curta')
  })
})

describe('checkProviderKey (fetch simulado)', () => {
  const fakeFetch = (status: number) => vi.fn(async () => new Response('{}', { status })) as unknown as typeof fetch

  it('200 → aceita, chamando a URL de modelos do provedor com Bearer', async () => {
    const f = fakeFetch(200)
    const r = await checkProviderKey('deepseek', CHAVE_ADMIN, f)
    expect(r).toMatchObject({ ok: true, status: 200 })
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toBe('https://api.deepseek.com/models')
    expect((init as RequestInit).headers).toEqual({ authorization: `Bearer ${CHAVE_ADMIN}` })
  })

  it.each([
    [401, 'chave recusada'],
    [402, 'sem saldo'],
    [429, 'limite'],
    [500, 'erro HTTP 500'],
  ])('%i → recusa com motivo legível', async (status, trecho) => {
    const r = await checkProviderKey('openai', CHAVE_ADMIN, fakeFetch(status))
    expect(r.ok).toBe(false)
    expect(r.message).toContain(trecho)
    expect(r.message).not.toContain(CHAVE_ADMIN)
  })

  it('timeout e falha de rede → recusa sem lançar', async () => {
    const timeout = vi.fn(async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }) }) as unknown as typeof fetch
    expect((await checkProviderKey('openai', CHAVE_ADMIN, timeout)).message).toContain('timeout')
    const rede = vi.fn(async () => { throw new TypeError('fetch failed') }) as unknown as typeof fetch
    expect((await checkProviderKey('openai', CHAVE_ADMIN, rede)).message).toContain('falha de conexão')
  })
})
