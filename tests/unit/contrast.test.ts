// Tarefa 2.2 — contraste da paleta (WCAG 2.1), lendo os tokens de verdade do globals.css.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('src/app/globals.css', 'utf8')
const cor = (nome: string) => {
  const m = css.match(new RegExp(`--color-${nome}:\\s*(#[0-9A-Fa-f]{6})`))
  if (!m) throw new Error(`token ${nome} não existe`)
  return m[1]
}
const luz = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contraste = (a: string, b: string) => { const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }

describe('contraste do texto sobre os fundos (mínimo AA: 4,5)', () => {
  for (const fundo of ['bg', 'surface', 'card', 'raised']) {
    it.each(['ink', 'soft', 'muted', 'gold', 'gold-light', 'cyan', 'success', 'warning', 'danger-text'])(`%s sobre ${fundo}`, (texto) => {
      expect(contraste(cor(texto), cor(fundo))).toBeGreaterThanOrEqual(4.5)
    })
  }
  it('texto de exemplo dos campos e texto escuro sobre o dourado', () => {
    expect(contraste('#7C8AA0', cor('surface'))).toBeGreaterThanOrEqual(4.5)
    expect(contraste('#14100A', cor('gold'))).toBeGreaterThanOrEqual(7)
  })
})
