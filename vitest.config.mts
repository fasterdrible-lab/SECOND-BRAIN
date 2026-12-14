import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

const alias = { '@': fileURLToPath(new URL('./src', import.meta.url)) }

// Dois projetos:
//  - unit:        funções puras, sem banco nem rede          → npm run test:unit
//  - integration: rotas de API + banco second_brain_test     → npm run test:integration
// Os testes de navegação (Playwright) ficam em tests/e2e     → npm run test:e2e
export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'integration',
          environment: 'node',
          include: ['tests/integration/**/*.test.ts'],
          globalSetup: ['tests/setup/integration-global.ts'],
          setupFiles: ['tests/setup/integration-env.ts'],
          // Um banco compartilhado: arquivos rodam em sequência para não se atropelarem.
          fileParallelism: false,
          testTimeout: 20_000,
        },
      },
    ],
  },
})
