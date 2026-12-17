"""Gera o logo do site, os ícones do app e o favicon a partir do "S" dos mockups.

Ferramenta de desenvolvimento, fora do build: exige Python com Pillow e o Playwright do projeto.
Uso, na raiz do repositório: python scripts/dev/gerar-logo.py
Depois, atualize os hashes em tests/e2e/brand.spec.ts."""
import subprocess, sys, tempfile
from PIL import Image

subprocess.run([sys.executable, "scripts/dev/logo-s.py", "public"], check=True)
tmp = tempfile.mkdtemp()
subprocess.run(["node", "scripts/dev/rasterizar-logo.cjs", tmp], check=True)
full = Image.open(f"{tmp}/logo-1024.png").convert("RGBA")
s = Image.open(f"{tmp}/logo-s-1024.png").convert("RGBA")

def resized(img, size):
    return img.resize((size, size), Image.LANCZOS)

# Cópia em PNG para quem não lê SVG (o site usa os SVG).
resized(full, 256).save("public/logo.png", optimize=True)

# Ícones do app ("any maskable"): fundo da marca; o logo ocupa 80%, dentro da zona segura das máscaras.
for size in (72, 96, 128, 144, 152, 192, 384, 512):
    canvas = Image.new("RGBA", (size, size), (8, 10, 15, 255))
    inner = round(size * 0.80)
    canvas.alpha_composite(resized(full, inner), ((size - inner) // 2, (size - inner) // 2))
    canvas.convert("RGB").save(f"public/icons/icon-{size}x{size}.png", optimize=True)

# Favicon: só o S, que continua legível em 16 px.
resized(s, 256).save("src/app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
print("ok")
