// Tarefa 1.7 — ausência de segredos nos logs.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { logError, logWarn, redact, summarizeError } from '@/lib/safeLog'

const SEGREDOS = [
  'sk-proj-AbCdEf1234567890xyz', 'gsk_ZYXWVU9876543210abcdEF', 'AIzaSyA1234567890abcdefghijklmno',
  'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJh', 'SenhaSuperSecreta!9', 'alice.sintetica@example.test',
  'dbpass123',
]

afterEach(() => vi.restoreAllMocks())

describe('redact', () => {
  it.each([
    ['Incorrect API key provided: sk-proj-AbCdEf1234567890xyz', 'sk-proj'],
    ['Invalid API Key gsk_ZYXWVU9876543210abcdEF', 'gsk_'],
    ['key=AIzaSyA1234567890abcdefghijklmno', 'AIza'],
    ['Authorization: Bearer abc.def-ghi', 'abc.def'],
    ['cookie sb_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJh', 'eyJ'],
    ['{"password":"SenhaSuperSecreta!9"}', 'SenhaSuperSecreta'],
    ['senha=SenhaSuperSecreta!9&x=1', 'SenhaSuperSecreta'],
    ['mysql://sb:dbpass123@127.0.0.1:3307/db', 'dbpass123'],
    ["Duplicate entry 'alice.sintetica@example.test' for key 'email'", 'alice.sintetica@'],
  ])('%s', (entrada, vazamento) => {
    expect(redact(entrada)).not.toContain(vazamento)
  })
  it('preserva o que ajuda a diagnosticar', () => {
    expect(redact('ECONNREFUSED 127.0.0.1:3307')).toBe('ECONNREFUSED 127.0.0.1:3307')
    expect(redact('Rate limit reached for model whisper-large-v3-turbo')).toContain('whisper-large-v3-turbo')
  })
})

describe('summarizeError', () => {
  it('erro do mysql2: sem a consulta SQL nem os parâmetros', () => {
    const err = Object.assign(new Error("Duplicate entry 'alice.sintetica@example.test' for key 'email'"), {
      code: 'ER_DUP_ENTRY', errno: 1062,
      sql: "INSERT INTO sb_users (email, password_hash) VALUES ('alice.sintetica@example.test', 'abc:def')",
      sqlMessage: 'x',
    })
    const s = JSON.stringify(summarizeError(err))
    expect(s).toContain('ER_DUP_ENTRY')
    expect(s).not.toMatch(/INSERT|password_hash|alice\.sintetica@/)
  })
  it('erro do AI SDK: sem corpo da requisição, cabeçalhos nem chave', () => {
    const err = Object.assign(new Error('Incorrect API key provided: sk-proj-AbCdEf1234567890xyz'), {
      name: 'AI_APICallError', statusCode: 401,
      requestBodyValues: { messages: [{ role: 'user', content: 'texto PRIVADO do usuário' }] },
      responseHeaders: { authorization: 'Bearer sk-proj-AbCdEf1234567890xyz' },
      url: 'https://api.openai.com/v1/chat/completions',
    })
    const s = JSON.stringify(summarizeError(err))
    expect(s).toContain('AI_APICallError')
    expect(s).toContain('401')
    expect(s).not.toMatch(/PRIVADO|sk-proj|Bearer sk/)
  })
})

describe('logError / logWarn escrevem só o resumo mascarado', () => {
  it('nenhum segredo chega ao console', () => {
    const out: string[] = []
    vi.spyOn(console, 'error').mockImplementation((...a) => { out.push(a.map(String).join(' ')) })
    vi.spyOn(console, 'warn').mockImplementation((...a) => { out.push(a.map(String).join(' ')) })
    // Segredos nas formas em que aparecem de verdade em mensagens de erro.
    const msg = 'falha: key sk-proj-AbCdEf1234567890xyz / gsk_ZYXWVU9876543210abcdEF / AIzaSyA1234567890abcdefghijklmno; ' +
      'cookie eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJh; usuário alice.sintetica@example.test; ' +
      'password=SenhaSuperSecreta!9; mysql://sb:dbpass123@127.0.0.1:3307/second_brain'
    const err = Object.assign(new Error(msg), {
      sql: `SELECT * FROM sb_users WHERE email = '${SEGREDOS[5]}'`, requestBodyValues: { key: SEGREDOS[0] },
    })
    logError('teste', err, `contexto ${SEGREDOS[1]}`)
    logWarn('teste', 'texto solto com sk-proj-AbCdEf1234567890xyz')
    const tudo = out.join('\n')
    expect(tudo).toContain('[teste]')
    for (const s of SEGREDOS) expect(tudo).not.toContain(s)
    expect(tudo).not.toContain('SELECT')
  })
})
