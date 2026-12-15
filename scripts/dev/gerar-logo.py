"""Gera logo.png, ícones do app e favicon a partir de docs/design/logo-oficial.png (Tarefa 2.1).

Ferramenta de desenvolvimento, fora do build: exige Python com Pillow na máquina.
Uso, na raiz do repositório: python scripts/dev/gerar-logo.py
Depois, atualize os hashes em tests/e2e/brand.spec.ts."""
from PIL import Image

repo = "."
orig = Image.open(f"{repo}/docs/design/logo-oficial.png").convert("RGB")
assert orig.size == (1254, 1254), orig.size

# Emblema (círculo com o monograma SB), sem o texto. Limites medidos pelo brilho: x 203–1040, y 69–918.
cx, cy, half = 621, 494, 440
mark = orig.crop((cx - half, cy - half, cx + half, cy + half))  # 880×880, fundo preto

def resized(img, size):
    return img.resize((size, size), Image.LANCZOS)

# Marca usada nas telas (cabeçalho, login, cadastro, "Sobre"): 256 px cobre telas de densidade 3x.
resized(mark, 256).save(f"{repo}/public/logo.png", optimize=True)

# Ícones do app ("any maskable"): o emblema ocupa 80% do quadrado, dentro da zona segura das máscaras.
for size in (72, 96, 128, 144, 152, 192, 384, 512):
    canvas = Image.new("RGB", (size, size), (0, 0, 0))
    inner = round(size * 0.80)
    canvas.paste(resized(mark, inner), ((size - inner) // 2, (size - inner) // 2))
    canvas.save(f"{repo}/public/icons/icon-{size}x{size}.png", optimize=True)

# Favicon: emblema justo (aba do navegador). RGBA: o Turbopack recusa ICO com PNG RGB.
resized(mark, 256).convert("RGBA").save(f"{repo}/src/app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
print("ok")
