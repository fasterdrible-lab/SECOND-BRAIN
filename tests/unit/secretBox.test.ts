import { describe, expect, it } from 'vitest'
import { decryptSecret, encryptSecret, isSecretBoxConfigured, maskSecret, SecretBoxConfigError } from '@/lib/secretBox'

const KEY_A = { AI_SETTINGS_KEY: 'a'.repeat(32) }
const KEY_B = { AI_SETTINGS_KEY: 'b'.repeat(40) }
const SEGREDO = 'fake-teste-sintetico-1234567890-ção'

describe('secretBox', () => {
  it('cifra e decifra (ida e volta), sem deixar o texto original visível', () => {
    const enc = encryptSecret(SEGREDO, KEY_A)
    expect(enc).toMatch(/^v1:/)
    expect(enc).not.toContain('fake-teste')
    expect(decryptSecret(enc, KEY_A)).toBe(SEGREDO)
  })

  it('o mesmo texto gera cifrados diferentes (IV aleatório)', () => {
    expect(encryptSecret(SEGREDO, KEY_A)).not.toBe(encryptSecret(SEGREDO, KEY_A))
  })

  it('chave de cifra diferente → null (não lança, não devolve lixo)', () => {
    expect(decryptSecret(encryptSecret(SEGREDO, KEY_A), KEY_B)).toBeNull()
  })

  it('cifrado adulterado ou malformado → null', () => {
    const enc = encryptSecret(SEGREDO, KEY_A)
    const [v, iv, tag, data] = enc.split(':')
    const flipped = data[0] === 'A' ? 'B' + data.slice(1) : 'A' + data.slice(1)
    expect(decryptSecret([v, iv, tag, flipped].join(':'), KEY_A)).toBeNull()
    expect(decryptSecret([v, iv, 'x'.repeat(22), data].join(':'), KEY_A)).toBeNull()
    expect(decryptSecret('v2:' + enc.slice(3), KEY_A)).toBeNull()
    expect(decryptSecret('texto-puro', KEY_A)).toBeNull()
  })

  it('sem AI_SETTINGS_KEY, ou com menos de 32 caracteres, falha fechada', () => {
    expect(isSecretBoxConfigured({})).toBe(false)
    expect(isSecretBoxConfigured({ AI_SETTINGS_KEY: 'x'.repeat(31) })).toBe(false)
    expect(isSecretBoxConfigured(KEY_A)).toBe(true)
    expect(() => encryptSecret(SEGREDO, {})).toThrow(SecretBoxConfigError)
    expect(() => decryptSecret('v1:a:b:c', { AI_SETTINGS_KEY: 'curta' })).toThrow(SecretBoxConfigError)
  })

  it('a máscara mostra no máximo os 4 últimos caracteres', () => {
    expect(maskSecret('fake-abcdefghijklmnop-a9a8')).toBe('••••a9a8')
    expect(maskSecret('curta')).toBe('••••')
  })
})
