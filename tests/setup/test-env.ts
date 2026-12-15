// Ambiente comum dos testes de integração e e2e: sempre o banco LOCAL second_brain_test.
// Lê host/usuário/senha do .env.local (banco de dev local) e força o banco de teste.
// A trava assertIsolated recusa rodar se algo apontar para fora do ambiente local.
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { dbConfig, assertIsolated } from '../../scripts/dev/db-lib.mjs'

export const TEST_JWT_SECRET = 'segredo-de-teste-local-nao-usar-em-producao-0123456789abcdef'
export const SEED_PASSWORD = 'Senha-Teste-123'
export const TEST_AI_SETTINGS_KEY = 'chave-de-cifra-de-teste-local-nao-usar-em-producao-0123'

export function testEnv(): Record<string, string> {
  const fromFile = existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {}
  const base: Record<string, string | undefined> = { ...fromFile, ...process.env }
  const env = {
    MYSQL_HOST: base.MYSQL_HOST ?? '127.0.0.1',
    MYSQL_PORT: base.MYSQL_PORT ?? '3317',
    MYSQL_USER: base.MYSQL_USER ?? 'sb_dev',
    MYSQL_PASSWORD: base.MYSQL_PASSWORD ?? 'sb_dev_local_only',
    MYSQL_DATABASE: 'second_brain_test',
    JWT_SECRET: TEST_JWT_SECRET,
    AI_SETTINGS_KEY: TEST_AI_SETTINGS_KEY,
    AI_CHAT_PROVIDER: '',
    // Testes nunca chamam provedores de IA reais.
    OPENAI_API_KEY: '',
    DEEPSEEK_API_KEY: '',
    GROQ_API_KEY: '',
    WEBSHARE_USER: '',
    WEBSHARE_PASS: '',
    // Cotas diárias desligadas: os testes rodam várias vezes por dia no mesmo banco. Os testes
    // de cota (rate-limits.test.ts) definem os próprios valores.
    QUOTA_DAILY_QUERIES: '0',
    QUOTA_DAILY_IMPORTS: '0',
    QUOTA_DAILY_AUDIO: '0',
  }
  assertIsolated(dbConfig(env as unknown as NodeJS.ProcessEnv))
  return env
}
