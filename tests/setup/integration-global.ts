// Roda uma vez antes dos testes de integração: recria e popula o banco second_brain_test.
import { execFileSync } from 'node:child_process'
import { testEnv } from './test-env'

export default function setup() {
  const env = { ...process.env, ...testEnv() }
  for (const script of ['scripts/dev/db-reset.mjs', 'scripts/dev/db-seed.mjs']) {
    execFileSync(process.execPath, [script], { env, stdio: 'pipe' })
  }
}
