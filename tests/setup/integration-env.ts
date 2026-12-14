// Executado em cada arquivo de integração, antes dos imports do app.
import { afterAll } from 'vitest'
import { testEnv } from './test-env'

Object.assign(process.env, testEnv())

afterAll(async () => {
  // Fecha o pool MySQL do app para o processo de teste terminar limpo.
  const pool = (globalThis as { _sbPool?: { end: () => Promise<void> } })._sbPool
  if (pool) {
    await pool.end()
    ;(globalThis as { _sbPool?: unknown })._sbPool = undefined
  }
})
