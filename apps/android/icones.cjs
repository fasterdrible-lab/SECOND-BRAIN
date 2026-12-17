// Gera os desenhos do aplicativo a partir de public/logo-s.svg (precisa do Playwright do projeto).
//   node apps/android/icones.cjs
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path')
const root = path.join(__dirname, '../..'), out = path.join(__dirname, 'app/src/main/res/drawable-nodpi')
const svg = fs.readFileSync(path.join(root, 'public/logo-s.svg'), 'utf8')
const mic = '<svg viewBox="0 0 24 24" fill="none" stroke="#F5B942" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"/></svg>'
// Ícone adaptável: 108 dp, e o aparelho só garante o círculo central de 66 dp.
const items = [['frente_launcher', svg, 432, 250], ['frente_falar', mic, 432, 200], ['abertura', svg, 480, 400]]
;(async () => {
  const b = await chromium.launch()
  for (const [name, art, size, inner] of items) {
    const p = await b.newPage({ viewport: { width: size, height: size } })
    await p.setContent(`<style>*{margin:0}body{width:${size}px;height:${size}px;display:grid;place-items:center}svg{width:${inner}px;height:${inner}px}</style>${art}`)
    await p.screenshot({ path: path.join(out, `${name}.png`), omitBackground: true })
  }
  await b.close()
})()
