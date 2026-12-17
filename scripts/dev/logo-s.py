"""Desenha os logos "S" dos mockups (Telas/desktop_01_login.png e docs/design/nova-cara-v2.png) em SVG.

public/logo.svg = S com cérebro (login, abertura); public/logo-s.svg = só o S (menu, topo, avatar).
Decisão do proprietário em 2026-12-16: o logo é o das telas, não o monograma SB.
Os mockups têm o S com ~100 px, pequeno demais para recortar; por isso é redesenhado em vetor.
Chamado por scripts/dev/gerar-logo.py."""
import math, random, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else "public"

def bez(p0, p1, p2, p3, t):
    u = 1 - t
    return (u**3*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t**3*p3[0],
            u**3*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t**3*p3[1])

# Linha central do S (traço caligráfico: fino nas pontas, grosso na diagonal).
SEGS = [((150, 20), (92, 14), (38, 52), (40, 112)),
        ((40, 112), (42, 168), (110, 178), (160, 194)),
        ((160, 194), (218, 212), (232, 252), (196, 268)),
        ((196, 268), (160, 284), (72, 274), (10, 266))]
pts = []
for i, s in enumerate(SEGS):
    for k in range(0 if i == 0 else 1, 61):
        pts.append(bez(*s, k / 60))
n = len(pts)

def width(u):
    # perfil: 2 px na ponta de cima, ~25 no meio, 1,5 na cauda
    return 2 + 36 * math.sin(math.pi * u) ** (0.6 if u < 0.5 else 0.9)

left, right = [], []
for i, (x, y) in enumerate(pts):
    a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L, dx / L
    w = width(i / (n - 1)) / 2
    left.append((x + nx * w, y + ny * w)); right.append((x - nx * w, y - ny * w))
poly = left + right[::-1]
S_PATH = 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in poly) + 'Z'
SPINE = 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts[10:-25])

DEFS_S = '''<linearGradient id="ouro" x1="0" y1="0" x2="1" y2="1">
 <stop offset="0" stop-color="#FFF3C4"/><stop offset=".35" stop-color="#FFD778"/><stop offset=".7" stop-color="#F5B942"/><stop offset="1" stop-color="#B8740F"/></linearGradient>
<filter id="brilho" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6" result="b"/>
 <feColorMatrix in="b" values="1 0 0 0 0  0 .75 0 0 0  0 0 .2 0 0  0 0 0 .8 0"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>'''
S_BODY = f'''<g filter="url(#brilho)"><path d="{S_PATH}" fill="url(#ouro)"/>
<path d="{SPINE}" fill="none" stroke="#FFF7D6" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/></g>'''

# Cérebro: contorno com dobras, rede de nós; ouro à esquerda, azul à direita.
random.seed(7)
cx, cy, rx, ry = 188, 94, 80, 58
outline = []
for k in range(73):
    t = k / 72 * 2 * math.pi
    bump = 1 + 0.028 * math.sin(10 * t) + 0.05 * math.sin(2 * t + 2.2)
    y = cy + ry * math.sin(t) * bump * (0.86 if math.sin(t) > 0 else 1)
    outline.append((cx + rx * math.cos(t) * bump, y))
BRAIN = 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in outline) + 'Z'
nodes = []
while len(nodes) < 14:
    x, y = cx + random.uniform(-0.85, 0.85) * rx, cy + random.uniform(-0.8, 0.75) * ry
    if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 0.72 and all(math.hypot(x - a, y - b) > 24 for a, b in nodes):
        nodes.append((x, y))
edges = {(i, j) for i in range(len(nodes)) for j in range(i + 1, len(nodes)) if math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]) < 46}
lines = ''.join(f'<line x1="{nodes[i][0]:.1f}" y1="{nodes[i][1]:.1f}" x2="{nodes[j][0]:.1f}" y2="{nodes[j][1]:.1f}"/>' for i, j in edges)
dots = ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{3.6 if k % 3 else 4.6}"/>' for k, (x, y) in enumerate(nodes))
folds = 'M138 72C154 62 164 84 184 74M156 120C172 106 192 124 208 112M202 52C208 68 226 64 236 78'
STEM = 'M224 142C230 158 240 166 254 168'
BRAIN_BODY = f'''<linearGradient id="cerebro" x1="0" y1="0" x2="1" y2="0"><stop offset=".15" stop-color="#FFD778"/><stop offset=".55" stop-color="#F5B942"/><stop offset=".85" stop-color="#38BDF8"/></linearGradient>
<filter id="neon" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<g filter="url(#neon)" stroke="url(#cerebro)" fill="none" stroke-linecap="round">
 <path d="{BRAIN}" stroke-width="4.2" fill="#0B1020" fill-opacity=".35"/>
 <path d="{folds}" stroke-width="2.4" stroke-opacity=".8"/><path d="{STEM}" stroke-width="4"/>
 <g stroke-width="1.6" stroke-opacity=".85">{lines}</g>
 <g fill="url(#cerebro)" stroke="none">{dots}</g></g>'''

def svg(vb, body, defs):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="512" height="512"><title>Second Brain</title><defs>{defs}</defs>{body}</svg>\n'

open(f'{OUT}/logo.svg', 'w', encoding='utf8').write(svg('-14 -14 316 316', BRAIN_BODY + S_BODY, DEFS_S))
icon_nodes = '<g fill="#FFD778" filter="url(#brilho)"><circle cx="150" cy="20" r="6"/><circle cx="10" cy="266" r="5"/></g>'
open(f'{OUT}/logo-s.svg', 'w', encoding='utf8').write(svg('-26 0 294 294', S_BODY + icon_nodes, DEFS_S))
print('ok', n, len(nodes), len(edges))
