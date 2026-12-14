import { execFileSync } from 'node:child_process'
import { testEnv } from '../setup/test-env'

export default function globalSetup() {
  const env = { ...process.env, ...testEnv() }
  for (const script of ['scripts/dev/db-reset.mjs', 'scripts/dev/db-seed.mjs']) {
    execFileSync(process.execPath, [script], { env, stdio: 'pipe' })
  }
}
