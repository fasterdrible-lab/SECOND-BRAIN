import { defineConfig, devices } from '@playwright/test'
import { testEnv } from './tests/setup/test-env'

// Testes de navegação: sobe o build de produção (next start) contra o banco LOCAL
// second_brain_test, recriado e populado com dados sintéticos antes da rodada.
// Requer `next build` antes (o script npm run test:e2e já faz).
const PORT = 3210
const env = testEnv()

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'pt-BR',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { ...env, NODE_ENV: 'production' },
  },
})
