// Converte public/logo.svg e public/logo-s.svg em PNG 1024 px com fundo transparente, no Chromium
// do Playwright (o Pillow não lê SVG). Uso: node scripts/dev/rasterizar-logo.cjs <pasta de saída>
const { chromium } = require('playwright')
const fs = require('node:fs')
const out = process.argv[2]
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } })
  for (const name of ['logo', 'logo-s']) {
    const svg = fs.readFileSync(`public/${name}.svg`, 'utf8').replace('width="512" height="512"', 'width="1024" height="1024"')
    await page.setContent(`<body style="margin:0;background:transparent">${svg}</body>`)
    await page.locator('svg').screenshot({ path: `${out}/${name}-1024.png`, omitBackground: true })
  }
  await browser.close()
})()
