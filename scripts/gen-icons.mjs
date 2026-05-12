import sharp from 'sharp';
import { mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const sizes = [72, 96, 128, 144, 152, 192, 384, 512];

const makeSvg = (s) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4f46e5"/>
      <stop offset="1" stop-color="#7c3aed"/>
    </linearGradient>
  </defs>
  <rect width="${s}" height="${s}" rx="${Math.round(s * 0.2)}" fill="url(#g)"/>
  <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle"
        font-size="${Math.round(s * 0.55)}" font-family="serif">🧠</text>
</svg>`;

for (const s of sizes) {
  const buf = Buffer.from(makeSvg(s));
  await sharp(buf).png().toFile(join(outDir, `icon-${s}x${s}.png`));
  console.log(`icon-${s}x${s}.png`);
}
