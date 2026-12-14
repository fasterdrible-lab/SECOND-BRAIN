// Criptografia simétrica para segredos guardados no banco (ex.: chaves de API).
// AES-256-GCM com chave derivada de AI_SETTINGS_KEY. Sem a variável (ou com menos
// de 32 caracteres) nada é cifrado nem decifrado: falha fechada.
//
// Formato salvo: "v1:<iv base64url>:<tag base64url>:<cifrado base64url>"
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

const MIN_KEY_LENGTH = 32
const VERSION = 'v1'

export class SecretBoxConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SecretBoxConfigError'
  }
}

type Env = Record<string, string | undefined>

export function isSecretBoxConfigured(env: Env = process.env): boolean {
  return (env.AI_SETTINGS_KEY ?? '').length >= MIN_KEY_LENGTH
}

function deriveKey(env: Env): Buffer {
  const raw = env.AI_SETTINGS_KEY ?? ''
  if (raw.length < MIN_KEY_LENGTH) {
    throw new SecretBoxConfigError(
      `AI_SETTINGS_KEY ${raw ? `curta (${raw.length} caracteres)` : 'ausente'}; mínimo ${MIN_KEY_LENGTH}.`,
    )
  }
  // SHA-256 normaliza qualquer texto longo para exatamente 32 bytes.
  return createHash('sha256').update(raw, 'utf8').digest()
}

export function encryptSecret(plain: string, env: Env = process.env): string {
  const key = deriveKey(env)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), data.toString('base64url')].join(':')
}

/** Devolve o texto original, ou null se o valor estiver adulterado, corrompido ou cifrado com outra chave. */
export function decryptSecret(stored: string, env: Env = process.env): string | null {
  const key = deriveKey(env)
  const parts = stored.split(':')
  if (parts.length !== 4 || parts[0] !== VERSION) return null
  try {
    const [, ivB64, tagB64, dataB64] = parts
    const iv = Buffer.from(ivB64, 'base64url')
    const tag = Buffer.from(tagB64, 'base64url')
    if (iv.length !== 12 || tag.length !== 16) return null
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64url')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

/** "sk-…a9a8": nunca devolve mais que os 4 últimos caracteres. */
export function maskSecret(secret: string): string {
  if (secret.length <= 8) return '••••'
  return `••••${secret.slice(-4)}`
}
