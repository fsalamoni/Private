"""Palmeiras, pedras e vegetação do Maré de Saque, com pintura de verdade.

Todas as peças usam um material só, `mata`, e uma folha de figuras de 1024 px (mata.webp, nesta pasta). As folhas são
planos recortados pela transparência: de perto aparece cada folíolo, e a palmeira inteira custa menos de mil triângulos.

  blender --background --factory-startup --python scripts/modelos/mata.py     # pinta a folha de figuras de novo

Depois gere `ilhas` com gerar.py. As folhas são modeladas uma a uma e fotografadas de cima; as pedras são esculpidas com
centenas de milhares de faces, e a pintura delas é passada para a pedra leve do jogo.
"""
import math
import random
import sys
from pathlib import Path

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
from malha import Malha, rgb  # noqa: E402

LADO = 1024
FIGURAS = Path(__file__).with_name('mata.webp')
GRAOS = Path(__file__).with_name('chao.webp')  # desenho do chão, que se repete: areia no vermelho, capim no verde e rocha no azul
# figura → (x, y, largura, altura) em pixels, com y para baixo
LUGAR = {'fronde': (0, 0, 1024, 232), 'bananeira': (0, 232, 512, 160), 'samambaia': (512, 232, 512, 160), 'ramo': (0, 392, 320, 150), 'casca': (320, 392, 128, 400),
         'cacho': (0, 542, 256, 256), 'capim': (0, 798, 256, 160), 'flor': (256, 798, 128, 128), 'coco': (384, 798, 64, 64),
         'pedra0': (448, 392, 480, 320), 'pedra1': (448, 712, 288, 192), 'pedra2': (736, 712, 288, 192)}
CIMA = Vector((0, 0, 1))


def uv(fig, u, v):
    """Ponto da figura: u da esquerda para a direita e v de baixo para cima, de 0 a 1."""
    x, y, w, h = LUGAR[fig]
    return (x + 1 + u * (w - 2)) / LADO, 1 - (y + 1 + (1 - v) * (h - 2)) / LADO


# ------------------------------------------------------------------ pedras

def direcoes(detalhe):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detalhe, radius=1)
    v = np.array([p.co for p in bm.verts])
    f = [tuple(p.index for p in q.verts) for q in bm.faces]
    bm.free()
    return v, f


def rochedo(v, qual):
    """Rocha lascada: a esfera é cortada por planos sorteados, como pedra talhada. Serve para a malha fina e para a leve."""
    r = np.random.default_rng(40 + qual)
    n = r.normal(size=(12, 3)); n /= np.linalg.norm(n, axis=1)[:, None]
    d = r.uniform(0.62, 0.95, 12)
    frente = v @ n.T
    raio = np.where(frente > 0.05, d / np.maximum(frente, 0.05), 9)
    raio = -np.log(np.exp(-34 * raio).sum(axis=1)) / 34  # o mínimo suave arredonda a quina
    return v * np.minimum(raio / 0.72, 1.1)[:, None]


def celula(fig, p, n, k=None):
    """Cada pedra usa seis quadros da folha, um para cada lado de onde se olha."""
    if k is None: k = (e := max(range(3), key=lambda i: abs(n[i]))) * 2 + (n[e] < 0)
    eixo = k // 2
    a, b = [(1, 2), (0, 2), (0, 1)][eixo]
    folga = 0.045
    u, v = ((p[c] / 1.12 + 1) / 2 * (1 - 2 * folga) + folga for c in (a, b))
    return uv(fig, (k % 3 + u) / 3, (k // 3 + v) / 2)


def por_pedra(m, qual, c, t, giro=0.0, detalhe=2, tom='#ffffff', corte=None):
    v, f = direcoes(detalhe)
    p = rochedo(v, qual)
    g = Matrix.Translation(c) @ Matrix.Rotation(giro, 4, 'Z') @ Matrix.Diagonal((*t, 1))
    for t3 in f:
        n = Vector(np.cross(p[t3[1]] - p[t3[0]], p[t3[2]] - p[t3[0]]))
        pts = [g @ Vector(p[i]) for i in t3]
        if corte is not None:
            if max(q.z for q in pts) < corte: continue
            for q in pts: q.z = max(q.z, corte)
        m._por(pts, [(0, 1, 2)], tom, mat='mata', liso=True, uvs=[celula(f'pedra{qual}', p[i], n) for i in t3])


# ------------------------------------------------------------------ folhas

def folha(m, fig, base, rumo, comp, larg, sobe, queda, partes=7, dobra=0.3, tom='#ffffff', giro=0.0, g=None, luz=None):
    """Folha curva em V. `sobe` é a inclinação na base e `queda`, quanto a ponta cai."""
    d = Vector((math.cos(rumo), math.sin(rumo), 0))
    l = Vector((-d.y, d.x, 0)) * math.cos(giro) + CIMA * math.sin(giro)
    linhas = []
    for i in range(partes + 1):
        q = i / partes
        c = Vector(base) + d * comp * q * (1 - 0.16 * queda * q) + CIMA * comp * (sobe * q - queda * q ** 2.1)
        linhas.append([c - l * larg - CIMA * dobra * larg, c, c + l * larg - CIMA * dobra * larg])
    uvs = [uv(fig, i / partes, v) for i in range(partes + 1) for v in (0, 0.5, 1)]
    fs = [(i * 3 + j, i * 3 + 3 + j, i * 3 + 4 + j, i * 3 + 1 + j) for i in range(partes) for j in (0, 1)]
    m._por([p for x in linhas for p in x], fs, tom, mat='mata', liso=True, uvs=uvs, m=g, luz=luz)


def carta(m, fig, c, olha, t, giro=0.0, tom='#ffffff', luz=None, bojo=0.0):
    """Plano quadrado virado para `olha`. `luz(ponto)` diz para onde a luz deve achar que ele está virado."""
    n = Vector(olha).normalized()
    a = n.cross(CIMA if abs(n.z) < 0.95 else Vector((1, 0, 0))).normalized()
    b = n.cross(a)
    a, b = a * math.cos(giro) + b * math.sin(giro), b * math.cos(giro) - a * math.sin(giro)
    pts = [Vector(c) + (a * x + b * y) * t - n * bojo * t * (x * x + y * y) for y in (-1, 0, 1) for x in (-1, 0, 1)]
    uvs = [uv(fig, x / 2, y / 2) for y in range(3) for x in range(3)]
    m._por(pts, [(y * 3 + x, y * 3 + x + 1, y * 3 + x + 4, y * 3 + x + 3) for y in (0, 1) for x in (0, 1)], tom, mat='mata', liso=True, uvs=uvs, luz=luz, fora=lambda q: q - n)


def por_palmeira(m, x=0, y=0, alto=15, curva=3.5, giro=0.0, folhas=12, semente=0):
    r = random.Random(semente)
    g = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(giro, 4, 'Z')
    n, lados = 11, 8
    vs, uvs = [], []
    for i in range(n + 1):
        q = i / n
        c = Vector((curva * q ** 1.9, 0.35 * math.sin(q * 5), alto * q))
        raio = 0.62 - 0.2 * q + 0.75 * math.exp(-q * 13) + (0.16 * (q - 0.9) * 10 if q > 0.9 else 0)
        for j in range(lados + 1):
            a = 2 * math.pi * j / lados
            vs.append(c + Vector((math.cos(a), math.sin(a), 0)) * raio)
            uvs.append(uv('casca', 1 - abs(2 * j / lados - 1), q))
    fs = [(i * (lados + 1) + j, i * (lados + 1) + j + 1, (i + 1) * (lados + 1) + j + 1, (i + 1) * (lados + 1) + j) for i in range(n) for j in range(lados)]
    m._por(vs, fs, '#ffffff', mat='mata', liso=True, uvs=uvs, m=g)
    topo = Vector((curva, 0.35 * math.sin(5), alto))
    luz = lambda p: p - g @ (topo - CIMA * 5)
    for f in range(folhas):  # de baixo para cima: as velhas pendem amareladas, as novas ficam em pé
        q = f / (folhas - 1)
        folha(m, 'fronde', topo + CIMA * (0.1 + 0.5 * q), f * 2.4 + r.uniform(-0.2, 0.2), (8.6 + 1.6 * math.sin(q * 3)) * r.uniform(0.9, 1.08), 1.75, 0.12 + 0.75 * q, 0.85 + r.uniform(-0.1, 0.12) - 0.1 * q,
              dobra=0.42, tom=('#e6d58a' if f < 2 else ['#ffffff', '#e9f2d8', '#f6ffe6'][f % 3]), giro=r.uniform(-0.25, 0.25), g=g, luz=luz)
    for i in range(4):
        a = i * 1.7 + 0.4
        esfera(m, 'coco', g @ (topo + Vector((math.cos(a) * 0.72, math.sin(a) * 0.72, -0.35 - 0.3 * (i % 2)))), 0.62)


def esfera(m, fig, c, r):
    v, f = direcoes(1)
    for t in f: m._por([Vector(c) + Vector(v[i]) * r for i in t], [(0, 1, 2)], '#ffffff', mat='mata', liso=True, uvs=[uv(fig, 0.5 + v[i][0] * 0.45, 0.5 + v[i][2] * 0.45) for i in t], luz=lambda p: p - Vector(c))


def palmeira_a():
    m = Malha('palmeira_a')
    por_palmeira(m, semente=1)
    por_capim(m, 1.0, 0.6, 1.5, 3); por_capim(m, -0.9, -0.5, 1.2, 4)
    return [m]


def palmeira_b():
    m = Malha('palmeira_b')
    por_palmeira(m, 1.5, 0, alto=12, curva=4.5, folhas=10, semente=2)
    por_palmeira(m, -1.5, 1, alto=16.5, curva=3.8, giro=2.5, folhas=12, semente=3)
    por_pedra(m, 1, (-0.4, -2.3, 0.35), (1.9, 1.5, 1.3), detalhe=1, corte=-0.5)
    por_capim(m, 0.4, 1.2, 1.5, 5)
    return [m]


def por_moita(m, x, y, r, semente, flores=0, tom='#ffffff', z=0):
    a = random.Random(semente)
    meio = Vector((x, y, z + r * 0.1))
    n = 11
    for i in range(n):  # folhas espalhadas numa meia esfera; a luz as enxerga como uma copa redonda
        alto = 0.12 + 0.86 * (i + 0.5) / n
        t, k = i * 2.4 + semente, math.sqrt(1 - alto * alto)
        d = Vector((math.cos(t) * k, math.sin(t) * k, alto))
        carta(m, 'cacho', meio + Vector((d.x, d.y, d.z * 0.82)) * r * 0.72, d + CIMA * 0.25, r * a.uniform(0.58, 0.72), a.uniform(0, 6), tom, luz=lambda p: p - meio + CIMA * r * 0.3, bojo=0.22)
    for i in range(flores):
        t = i * 2.4 + 1; d = Vector((math.cos(t) * 0.7, math.sin(t) * 0.7, 0.45 + 0.4 * a.random()))
        carta(m, 'flor', meio + d * r * 1.08, d, r * 0.2, t, ('#ff6f8f', '#ffb13d', '#ffffff')[i % 3], luz=lambda p: p - meio)


def arbusto():
    m = Malha('arbusto')
    por_moita(m, 0, 0, 3.6, 1, 5); por_moita(m, 3.4, 1.2, 2.6, 2, 2, '#dff0c0'); por_moita(m, -2.8, 1.6, 2.7, 3, 3, '#cfe6c8')
    return [m]


def por_capim(m, x, y, alto, semente, tom='#ffffff', z=0):
    for i in range(3):
        t = semente + i * math.pi / 3
        l = Vector((math.cos(t), math.sin(t), 0)) * alto * 0.8
        b = Vector((x, y, z - 0.15))
        m._por([b - l, b + l, b + l * 1.1 + CIMA * alto, b - l * 1.1 + CIMA * alto], [(0, 1, 2, 3)], tom, mat='mata', uvs=[uv('capim', *p) for p in ((0, 0), (1, 0), (1, 1), (0, 1))], luz=lambda p: CIMA + (p - b) * 0.12)


def capim():
    m = Malha('capim')
    por_capim(m, 0, 0, 2, 0); por_capim(m, 1.1, 0.7, 1.5, 1, '#e8f0b8')
    return [m]


def moita():
    m = Malha('moita'); por_moita(m, 0, 0, 1.9, 5, 3); return [m]


def samambaia():
    m = Malha('samambaia')
    for i in range(9): folha(m, 'samambaia', (0, 0, 0.1), i * 2.4, 3.2 - 0.12 * i, 0.62, 0.5 + 0.1 * i, 0.75, partes=4, dobra=0.2, tom=('#ffffff', '#e4f5cf')[i % 2], luz=lambda p: p + CIMA * 2)
    return [m]


def bananeira():
    m = Malha('bananeira')
    m.tubo([(0, 0, 0), (0.1, 0, 1.6), (0.15, 0.1, 3)], [0.55, 0.42, 0.3], '#8fae55', lados=6, mat='mata', uvs=[uv('bananeira', 0.5, 0.5)] * 18)
    for i in range(7): folha(m, 'bananeira', (0.15, 0.1, 2.7 + i * 0.08), i * 2.4, 5.6 - 0.25 * i, 1.05, 0.65 + 0.12 * i, 0.85, partes=5, dobra=0.35, tom=('#ffffff', '#eaf6cf', '#dcefc8')[i % 3], luz=lambda p: p + CIMA * 1)
    return [m]


def pedra_a():
    m = Malha('pedra_a')
    for i, (x, y, r, h, qual) in enumerate(((0, 0, 5.4, 6.6, 0), (5, 2, 3.3, 3.6, 1), (-4.4, 2.6, 2.9, 2.8, 2), (2.2, -4.2, 2.5, 2, 1))):
        por_pedra(m, qual, (x, y, h * 0.35), (r, r * 0.92, h), i * 1.3, 2 if i < 3 else 1, corte=0)
    return [m]


def pedra_b():
    """Arco de pedra, para dar variedade às barreiras e às ilhas pequenas."""
    m = Malha('pedra_b')
    for qual, c, t3, giro in ((0, (-6.6, 0, 2.6), (3.3, 3.1, 4.6), 0.4), (1, (-5.2, 0.3, 7), (3, 2.7, 2.9), 1.2), (0, (6.4, 0.2, 2.2), (3.6, 3.2, 3.6), 2.2), (2, (5.4, 0, 5.8), (3, 2.6, 3.2), 0.3),
                              (1, (0.2, 0.1, 8.7), (5.6, 2.6, 2), 0.1), (2, (-9.4, 1.6, 0.6), (1.9, 1.7, 1.5), 2), (1, (8.9, -1.9, 0.6), (2, 1.6, 1.6), 1)):
        por_pedra(m, qual, c, t3, giro, 2, corte=0)
    por_moita(m, -3.4, 0.2, 1.7, 2, 0, z=9); por_moita(m, 4, 0.3, 1.4, 3, 2, z=8.2); por_capim(m, 1, 0, 1.6, 2, z=10)
    return [m]


def pedrinha():
    m = Malha('pedrinha')
    por_pedra(m, 0, (0, 0, 0.35), (1.5, 1.2, 1.1), 0, 1, corte=-0.3); por_pedra(m, 2, (1.5, 0.7, 0.2), (0.8, 0.7, 0.6), 1, 1, corte=-0.3)
    return [m]


def pinheiro():
    m = Malha('pinheiro_neve')
    for x, y, k in ((0, 0, 1), (5, 2.2, 0.68)):
        m.tubo([(x, y, 0), (x, y, 8 * k), (x, y, 16 * k)], [0.75 * k, 0.5 * k, 0.08 * k], '#ffffff', lados=6, mat='mata', uvs=[uv('casca', abs(1 - j / 3), i / 2) for i in range(3) for j in range(6)])
        for i in range(46):
            q = i / 45
            folha(m, 'ramo', (x, y, (2.2 + 13 * q) * k), i * 2.4, (5.4 * (1 - q) ** 0.85 + 0.9) * k, (1.9 - 1.2 * q) * k, 0.16 + 0.4 * q, 0.5, partes=2, dobra=0.35, luz=lambda p, x=x, y=y: p - Vector((x, y, p.z - 3)))
    return [m]


def MATA():
    return [palmeira_a(), palmeira_b(), arbusto(), pedra_a(), pedra_b(), pinheiro(), moita(), capim(), samambaia(), bananeira(), pedrinha()]


# ------------------------------------------------------------------ pintura da folha de figuras (só quando este arquivo roda sozinho)

def lamina(m, a, rumo, comp, larg, cores, z=0.0, curva=0.0, partes=5, dobra=0.35, ponta=0.9, sobe=0.0):
    """Folha fina no plano, com nervura funda: a luz pega um lado e sombreia o outro."""
    eixo, r = [Vector((*a, z))], rumo
    for i in range(partes):
        eixo.append(eixo[-1] + Vector((math.cos(r), math.sin(r), sobe)) * comp / partes); r += curva / partes
    linhas = []
    for i, c in enumerate(eixo):
        q = i / partes
        d = (eixo[min(i + 1, partes)] - eixo[max(i - 1, 0)]).normalized(); l = Vector((-d.y, d.x, 0))
        w = larg * max(0.02, math.sin(math.pi * min(1, 0.12 + q * ponta)) ** 0.75 if q < 1 else 0.02)
        linhas.append([c - l * w + CIMA * dobra * w, c, c + l * w + CIMA * dobra * w])
    k = m.acaso.uniform(0.84, 1.12)
    c0, c1 = cores
    def cor(i, j):
        q = (i + 0.5) / partes
        return '#' + ''.join(f'{max(0, min(255, round((int(c0[x:x + 2], 16) * (1 - q) + int(c1[x:x + 2], 16) * q) * k * (1 + 0.08 * j)))):02x}' for x in (1, 3, 5))
    m.grade(linhas, cor, liso=True, fora=lambda c: c - CIMA)


def canto(fig):
    """Canto de baixo à esquerda e tamanho da figura na cena (100 pixels = 1)."""
    x, y, w, h = LUGAR[fig]
    return x / 100, (LADO - y - h) / 100, w / 100, h / 100


def pintar_folhas():
    r = random.Random(11)
    m = Malha('folhas', semente=3)
    x0, y0, w, h = canto('fronde'); cy = y0 + h / 2
    m.tubo([(x0 + 0.03, cy, 0.3), (x0 + w * 0.6, cy, 0.3), (x0 + w - 0.5, cy, 0.26)], [0.085, 0.05, 0.015], '#b9b85a', lados=8)
    for i in range(104):
        q = (i + 0.5) / 104
        for s in (-1, 1):
            ang = 1.02 - 0.62 * q + r.uniform(-0.07, 0.07)
            comp = min((h / 2 - 0.05) / math.sin(ang + 0.06), 1.5) * (0.45 + 0.55 * min(1, q * 7)) * (1 - 0.5 * q ** 3) * r.uniform(0.86, 1)
            x = x0 + 0.16 + (w - 0.9) * q
            if x + math.cos(ang) * comp > x0 + w - 0.05: comp = (x0 + w - 0.05 - x) / math.cos(ang)
            seca = r.random() < 0.07
            lamina(m, (x, cy), s * ang, comp, 0.047, ('#3c8a35', '#c9b45a') if seca else ('#2f7d34', '#86c04a' if r.random() < 0.6 else '#64aa42'), z=0.22 + r.uniform(0, 0.16), curva=-s * 0.14, dobra=0.6)
    x0, y0, w, h = canto('bananeira'); cy = y0 + h / 2
    for s in (-1, 1):
        for i in range(40):  # cada nervura é uma tira; as frestas são os rasgos do vento
            q = (i + 0.5) / 40
            larg = (h / 2 - 0.06) * math.sin(math.pi * min(1, 0.1 + 0.88 * q)) ** 0.6
            lamina(m, (x0 + 0.25 + (w - 0.6) * q, cy), s * (1.25 - 0.5 * q), larg / math.sin(1.25 - 0.5 * q) * r.uniform(0.9, 1), 0.085 if i % 9 == 4 else 0.13, ('#58a83c', ('#3f9438', '#4fa33c', '#73b848')[i % 3]), z=0.1 + 0.01 * (i % 2), dobra=0.16, ponta=0.62)
    m.tubo([(x0 + 0.02, cy, 0.2), (x0 + w - 0.35, cy, 0.14)], [0.06, 0.015], '#dfe79a', lados=8)
    x0, y0, w, h = canto('samambaia'); cy = y0 + h / 2
    m.tubo([(x0 + 0.02, cy, 0.2), (x0 + w - 0.3, cy, 0.15)], [0.035, 0.01], '#8a9a45', lados=6)
    for i in range(30):
        q = (i + 0.5) / 30
        comp = (h / 2 - 0.08) * math.sin(math.pi * min(1, 0.22 + 0.76 * q)) ** 0.8
        for s in (-1, 1):
            a, x, ang = comp, x0 + 0.2 + (w - 0.6) * q, s * (1.2 - 0.35 * q)
            for k in range(9):
                t = (k + 0.5) / 9
                p = (x + math.cos(ang) * a * t, cy + math.sin(ang) * a * t)
                for s2 in (-1, 1): lamina(m, p, ang + s2 * 0.95, 0.17 * (1.15 - t), 0.042, ('#2f8a3a', '#8ccf55'), z=0.12 + r.uniform(0, 0.06), partes=2)
    x0, y0, w, h = canto('ramo'); cy = y0 + h / 2
    m.tubo([(x0 + 0.02, cy, 0.15), (x0 + w - 0.3, cy, 0.12)], [0.05, 0.015], '#6d4a2c', lados=6)
    for i in range(760):
        q = r.random(); s = r.choice((-1, 1))
        comp = (h / 2 - 0.08) * (1.02 - 0.72 * q) * r.uniform(0.6, 1)
        lamina(m, (x0 + 0.08 + (w - 0.42) * q, cy + s * r.uniform(0, 0.05)), s * r.uniform(0.5, 0.95), comp, 0.026, ('#245f45', '#4d9a70'), z=r.uniform(0.05, 0.25), partes=2)
    for i in range(38):  # neve assentada
        q = r.random(); t = r.uniform(0.05, 0.12) * (1.15 - 0.6 * q)
        m.pedra((x0 + 0.15 + (w - 0.6) * q, cy + r.uniform(-0.3, 0.3) * (1 - 0.75 * q), 0.28), (t * 1.4, t, t * 0.5), '#f2f9ff', semente=i, rugas=0.3, detalhe=3, liso=True, varia=0.02)
    x0, y0, w, h = canto('cacho'); c = (x0 + w / 2, y0 + h / 2)
    for i in range(130):  # as de fora ficam embaixo e mais escuras
        q = 1 - i / 130
        a, d = i * 2.4, (w / 2 - 0.52) * q ** 0.6
        esc = 1.12 - 0.37 * q
        cor = lambda c0: '#' + ''.join(f'{min(255, round(int(c0[x:x + 2], 16) * esc)):02x}' for x in (1, 3, 5))
        lamina(m, (c[0] + math.cos(a) * d, c[1] + math.sin(a) * d), a + r.uniform(-0.6, 0.6), r.uniform(0.36, 0.5), 0.125, (cor('#3b9140'), cor('#86cf56')), z=0.1 + 0.5 * (1 - q), sobe=0.15, dobra=0.45, ponta=0.86)
    x0, y0, w, h = canto('capim')
    for i in range(70):
        u = r.uniform(-1, 1)
        comp = (h - 0.1) * r.uniform(0.55, 1) * (1 - 0.25 * abs(u))
        lamina(m, (x0 + w / 2 + u * 0.55, y0 + 0.01), math.pi / 2 - u * 0.5, comp, 0.035, ('#3d7f33', '#b9d468' if i % 3 else '#8cc24e'), z=r.uniform(0, 0.3), curva=-u * 0.5, partes=6, dobra=0.5)
    x0, y0, w, h = canto('flor'); c = (x0 + w / 2, y0 + h / 2)
    for i in range(5): lamina(m, c, i * 2 * math.pi / 5 + 0.3, w / 2 - 0.05, 0.24, ('#ffd0d8', '#ffffff'), z=0.1 + 0.02 * i, sobe=0.25, dobra=0.3, ponta=0.8)
    m.pedra((*c, 0.25), (0.11, 0.11, 0.1), '#ffd23a', detalhe=3, rugas=0.3, liso=True)
    x0, y0, w, h = canto('coco')
    m.caixa((x0 + w / 2, y0 + h / 2, -0.4), (w, h, 0.02), '#4f321b')
    m.pedra((x0 + w / 2, y0 + h / 2, 0), (w * 0.55, w * 0.55, 0.3), '#8a5c34', rugas=0.12, detalhe=4, liso=True)
    x0, y0, w, h = canto('casca')
    m.caixa((x0 + w / 2, y0 + h / 2, -0.3), (w, h, 0.02), '#4a3420')
    for i in range(23):  # anéis das folhas que já caíram, um por cima do outro, com a beirada rasgada
        y = y0 - 0.06 + h * i / 22
        n = 32
        borda = [y + 0.25 + r.uniform(-0.035, 0.03) for _ in range(n + 1)]
        xs = [x0 + w * j / n for j in range(n + 1)]
        tons = [r.choice(('#a98660', '#9c7850', '#b8966c', '#927048')) for _ in range(n)]
        m.grade([[(x, y - 0.02, -0.06) for x in xs], [(x, (y + b) / 2, 0.02) for x, b in zip(xs, borda)], [(x, b, 0.12) for x, b in zip(xs, borda)]], lambda l, j: tons[j], fora=lambda c: c - CIMA)
    return m


def dilatar(px, voltas=14):
    """Leva a cor da folha para debaixo da parte transparente: de longe a beirada não escurece."""
    cor, tem = px[..., :3].copy(), px[..., 3] > 0.5
    for _ in range(voltas):
        soma, n = np.zeros_like(cor), np.zeros(tem.shape)
        for eixo, passo in ((0, 1), (0, -1), (1, 1), (1, -1)):
            t = np.roll(tem, passo, eixo); soma += np.roll(cor, passo, eixo) * t[..., None]; n += t
        novo = ~tem & (n > 0)
        cor[novo] = soma[novo] / n[novo][:, None]; tem = tem | novo
    px[..., :3] = cor


def entintar(px):
    """Passa a pintura para o traço das figuras: contorno a tinta em volta de cada folha, sombra em degraus e cor mais viva."""
    cor, tem = px[..., :3], (px[..., 3] > 0.5).astype(np.float32)
    def media(x, r):
        for eixo in (0, 1): x = sum(np.roll(x, k, eixo) for k in range(-r, r + 1)) / (2 * r + 1)
        return x
    claro = cor.mean(2)
    vizinho = media(claro * tem, 4) / np.maximum(media(tem, 4), 0.05)
    risco = np.clip((vizinho - claro - 0.035) * 9, 0, 0.8)  # o que já era mais escuro que a volta vira linha
    miolo = np.minimum.reduce([np.roll(tem, k, e) for e in (0, 1) for k in (-2, -1, 1, 2)])
    for fig in ('casca', 'coco', 'pedra0', 'pedra1', 'pedra2'):
        x, y, w, h = LUGAR[fig]; miolo[LADO - y - h:LADO - y, x:x + w] = 1
    degrau = np.round(claro * 7) / 7
    cor *= (1 + 0.55 * (degrau / np.maximum(claro, 0.04) - 1))[..., None]
    cor[:] = cor.mean(2, keepdims=True) * (1 - 1.18) + cor * 1.18
    k = (np.maximum(risco, 0.82 * (1 - miolo)) * tem)[..., None]
    cor[:] = np.clip(cor * 1.1 * (1 - k) + np.array((0.11, 0.1, 0.06)) * k, 0, 1)


def guardar(px):
    import bpy
    i = bpy.data.images.new('figuras', LADO, LADO, alpha=True); i.alpha_mode = 'CHANNEL_PACKED'
    i.pixels = px.ravel(); i.file_format = 'WEBP'; i.filepath_raw = str(FIGURAS); i.save(quality=88)


def tinta_de_pedra():
    import bpy
    mat = bpy.data.materials.new('pedra'); mat.use_nodes = True
    a = mat.node_tree; a.nodes.clear()
    def no(tipo, **k):
        x = a.nodes.new(tipo)
        for c, v in k.items(): setattr(x, c, v)
        return x
    liga = lambda s, e: a.links.new(s, e)
    def rampa(ent, *paradas):
        x = no('ShaderNodeValToRGB'); liga(ent, x.inputs[0])
        while len(x.color_ramp.elements) < len(paradas): x.color_ramp.elements.new(0.5)
        for e, (p, c) in zip(x.color_ramp.elements, paradas): e.position, e.color = p, (*rgb(c), 1)
        return x.outputs[0]
    def mistura(modo, fator, c1, c2):
        x = no('ShaderNodeMix', data_type='RGBA', blend_type=modo)
        liga(fator, x.inputs[0]) if hasattr(fator, 'links') else setattr(x.inputs[0], 'default_value', fator)
        liga(c1, x.inputs[6]); liga(c2, x.inputs[7])
        return x.outputs[2]
    pos = no('ShaderNodeTexCoord').outputs['Object']
    def ruido(escala, detalhe=8):
        x = no('ShaderNodeTexNoise'); x.inputs['Scale'].default_value, x.inputs['Detail'].default_value = escala, detalhe; liga(pos, x.inputs['Vector']); return x.outputs[0]
    cor = rampa(ruido(1.7), (0.3, '#77706a'), (0.5, '#a0968a'), (0.68, '#c2b6a2'))
    cor = mistura('MULTIPLY', 0.7, cor, rampa(ruido(9), (0.35, '#a8a8b0'), (0.6, '#ffffff')))
    fenda = no('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); fenda.inputs['Scale'].default_value = 1.9
    torto = no('ShaderNodeVectorMath', operation='ADD'); liga(pos, torto.inputs[0])
    empurra = no('ShaderNodeTexNoise'); empurra.inputs['Scale'].default_value = 3; liga(pos, empurra.inputs['Vector'])
    fraco = no('ShaderNodeVectorMath', operation='SCALE'); fraco.inputs['Scale'].default_value = 0.35; liga(empurra.outputs['Color'], fraco.inputs[0]); liga(fraco.outputs[0], torto.inputs[1])
    liga(torto.outputs[0], fenda.inputs['Vector'])
    cor = mistura('MULTIPLY', rampa(ruido(1.3), (0.45, '#000000'), (0.55, '#ffffff')), cor, rampa(fenda.outputs[0], (0.0, '#3d3a42'), (0.035, '#d8d8d8'), (0.06, '#ffffff')))
    geo = no('ShaderNodeNewGeometry')
    cor = mistura('SCREEN', 0.55, cor, rampa(geo.outputs['Pointiness'], (0.52, '#000000'), (0.6, '#d8ccb4')))  # quina gasta pela maresia
    eixos = no('ShaderNodeSeparateXYZ'); liga(geo.outputs['Normal'], eixos.inputs[0])
    sobe = no('ShaderNodeMath', operation='MULTIPLY_ADD'); sobe.inputs[1].default_value = sobe.inputs[2].default_value = 0.5; liga(eixos.outputs[2], sobe.inputs[0])
    cor = mistura('MULTIPLY', 1.0, cor, rampa(sobe.outputs[0], (0.1, '#8288a0'), (0.5, '#d2d0d2'), (0.9, '#ffffff')))
    lim = no('ShaderNodeMath', operation='MULTIPLY'); liga(rampa(sobe.outputs[0], (0.84, '#000000'), (0.95, '#ffffff')), lim.inputs[0]); liga(rampa(ruido(2.6), (0.5, '#000000'), (0.58, '#ffffff')), lim.inputs[1])
    cor = mistura('MIX', lim.outputs[0], cor, rampa(ruido(14), (0.35, '#54803a'), (0.65, '#8fb85a')))  # limo
    ao = no('ShaderNodeAmbientOcclusion', samples=16); ao.inputs['Distance'].default_value = 0.5
    cor = mistura('MULTIPLY', 1.0, cor, rampa(ao.outputs[1], (0.45, '#4a4858'), (0.95, '#ffffff')))
    luz, sai = no('ShaderNodeEmission'), no('ShaderNodeOutputMaterial')
    liga(cor, luz.inputs[0]); liga(luz.outputs[0], sai.inputs[0])
    return mat


def ruido(semente, grosso, fino):
    """Ruído que emenda nas bordas: sorteio filtrado entre dois tamanhos de mancha (em partes da figura)."""
    n = 512
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n))
    x = np.real(np.fft.ifft2(np.fft.fft2(np.random.default_rng(semente).normal(size=(n, n))) * (f > grosso) * np.exp(-(f / fino) ** 2) / np.maximum(f, 1)))
    return x / x.std()


def nivelar(x):
    """Média 0,5 e contraste igual nos três desenhos."""
    return np.clip(0.5 + (x - x.mean()) / x.std() * 0.17, 0, 1)


def pintar_chao(cena, cam):
    """Três desenhos que se repetem sem emenda, um por canal: a cor vem do mapa, no jogo."""
    import bpy
    n, r = 512, random.Random(5)
    yy, xx = np.mgrid[0:n, 0:n] / n
    # areia: ondinhas do vento e grão
    areia = np.sin(2 * np.pi * (9 * yy + 2 * xx) + 1.5 * ruido(1, 0, 5)) * 0.55 + ruido(2, 30, 400) * 0.6 + ruido(3, 0, 9) * 0.5
    # rocha: lascas de um mosaico torto, cada uma num tom, com fenda escura entre elas
    pts = np.random.default_rng(8).random((34, 2))
    qx, qy = xx + ruido(4, 0, 8) * 0.018 + ruido(6, 6, 40) * 0.004, yy + ruido(5, 0, 8) * 0.018
    d = np.stack([np.hypot((qx - a + 0.5) % 1 - 0.5, ((qy - b + 0.5) % 1 - 0.5) * 1.5) for a, b in pts])
    dono = d.argmin(0); d.sort(0)
    rocha = np.random.default_rng(9).normal(size=34)[dono] * 0.5 - 2.6 * np.exp(-(d[1] - d[0]) * 70) + 0.9 * np.exp(-((d[1] - d[0]) * 40 - 1.6) ** 2) + ruido(7, 8, 120) * 0.55
    # capim: milhares de folhas de verdade vistas de cima
    m = Malha('tapete', semente=9)
    m.caixa((2.56, 2.56, -0.3), (9, 9, 0.02), '#3a3a3a')
    for _ in range(4200):
        x, y, a, c = r.random() * 5.12, r.random() * 5.12, r.gauss(-1.2, 0.9), r.uniform(0.16, 0.4)
        for dx in (-5.12, 0, 5.12):
            for dy in (-5.12, 0, 5.12):
                if -0.5 < x + dx < 5.62 and -0.5 < y + dy < 5.62:
                    e = m.acaso.getstate(); m.acaso.seed(x)
                    lamina(m, (x + dx, y + dy), a, c, 0.022, ('#5a5a5a', '#d8d8d8'), z=-0.1 + (x * 7 % 1) * 0.3, curva=(y * 7 % 1) - 0.5, partes=3, dobra=0.4, sobe=0.3)
                    m.acaso.setstate(e)
    o = m.objeto()
    for mat in o.data.materials:
        if mat: mat.use_backface_culling = False
    cam.location, cam.data.ortho_scale = (2.56, 2.56, 20), 5.12
    cena.render.resolution_x = cena.render.resolution_y = n
    tmp = GRAOS.with_suffix('.tmp.png'); cena.render.filepath = str(tmp)
    bpy.ops.render.render(write_still=True)
    capim = np.array(bpy.data.images.load(str(tmp)).pixels[:]).reshape(n, n, 4)[..., 1]
    tmp.unlink(); bpy.data.objects.remove(o)
    i = bpy.data.images.new('chao', n, n)
    i.pixels = np.dstack([nivelar(areia), nivelar(capim), nivelar(rocha), np.ones((n, n))]).astype(np.float32).ravel()
    i.file_format = 'WEBP'; i.filepath_raw = str(GRAOS); i.save(quality=86)


def chao():
    """Um azulejo que só carrega o desenho do chão até o jogo: o relevo das ilhas é feito lá e usa esta figura."""
    import bpy
    me = bpy.data.meshes.new('chao'); me.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [(0, 1, 2, 3)])
    me.uv_layers.new(name='UV').data.foreach_set('uv', (0, 0, 1, 0, 1, 1, 0, 1))
    mat = bpy.data.materials.new('chao'); mat.use_nodes = True
    n = mat.node_tree.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(str(GRAOS))
    mat.node_tree.links.new(n.outputs[0], next(x for x in mat.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Base Color'])
    me.materials.append(mat)
    o = bpy.data.objects.new('chao', me); bpy.context.scene.collection.objects.link(o)
    return o


def pintar():
    import bpy
    import malha
    bpy.ops.wm.read_factory_settings(use_empty=True)
    malha.ligar_gpu()
    cena = bpy.context.scene
    cena.view_settings.view_transform = 'Standard'
    cena.render.resolution_x = cena.render.resolution_y = LADO
    cena.render.film_transparent = True
    cena.cycles.samples, cena.cycles.use_denoising = 256, False
    cena.world = bpy.data.worlds.new('Mundo'); cena.world.use_nodes = True
    cena.world.node_tree.nodes['Background'].inputs[0].default_value, cena.world.node_tree.nodes['Background'].inputs[1].default_value = (0.9, 0.97, 1, 1), 0.75
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type, cam.data.ortho_scale = 'ORTHO', LADO / 100
    cam.location = (LADO / 200, LADO / 200, 20)
    sol = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sol.data.energy, sol.data.angle, sol.rotation_euler = 2.1, 0.15, (-0.55, -0.45, 0)
    for o in (cam, sol): cena.collection.objects.link(o)
    cena.camera = cam
    folhas = pintar_folhas().objeto()
    for mat in folhas.data.materials:
        if mat: mat.use_backface_culling = False
    tmp = FIGURAS.with_suffix('.tmp.png')
    cena.render.filepath = str(tmp); cena.render.image_settings.color_mode = 'RGBA'
    bpy.ops.render.render(write_still=True)
    ler = lambda: np.array(img.pixels[:], dtype=np.float32).reshape(LADO, LADO, 4)
    img = bpy.data.images.load(str(tmp)); px = ler()
    dilatar(px)
    bpy.data.objects.remove(folhas)
    guardar(px)  # a pedra leve já nasce com o material que lê este arquivo

    alvo = bpy.data.images.new('pedras', LADO, LADO, alpha=True)
    fina = tinta_de_pedra()
    leve = bpy.data.materials.new('leve'); leve.use_nodes = True
    n = leve.node_tree.nodes.new('ShaderNodeTexImage'); n.image = alvo; leve.node_tree.nodes.active = n
    cena.cycles.samples = 64
    b = cena.render.bake; b.use_selected_to_active, b.cage_extrusion, b.max_ray_distance, b.margin, b.use_clear = True, 0.12, 0.4, 5, False
    for q in range(3):
        v, f = direcoes(8)
        me = bpy.data.meshes.new('fina'); me.from_pydata(rochedo(v, q).tolist(), [], f); me.materials.append(fina)
        me.polygons.foreach_set('use_smooth', [True] * len(f))
        alta = bpy.data.objects.new('fina', me); cena.collection.objects.link(alta)
        m, (v, f) = Malha('leve'), direcoes(4)
        v = rochedo(v, q)
        for t3 in f:  # cada quadro recebe tudo o que se vê daquele lado, e não só o que lhe cabe: a emenda some em qualquer detalhe
            n = np.cross(v[t3[1]] - v[t3[0]], v[t3[2]] - v[t3[0]]); n /= np.linalg.norm(n)
            for k in range(6):
                if n[k // 2] * (-1 if k % 2 else 1) > 0.12: m._por([v[i] for i in t3], [(0, 1, 2)], '#ffffff', mat='mata', liso=True, uvs=[celula(f'pedra{q}', v[i], n, k) for i in t3])
        baixa = m.objeto(); baixa.data.materials.clear(); baixa.data.materials.append(leve)
        for p in baixa.data.polygons: p.material_index = 0
        bpy.ops.object.select_all(action='DESELECT'); alta.select_set(True); baixa.select_set(True); bpy.context.view_layer.objects.active = baixa
        bpy.ops.object.bake(type='EMIT')
        for o in (alta, baixa): bpy.data.objects.remove(o)
    img = alvo; pedra = ler()
    for fig in ('pedra0', 'pedra1', 'pedra2'):
        x, y, w, h = LUGAR[fig]
        c = (slice(LADO - y - h, LADO - y), slice(x, x + w))
        px[c] = pedra[c]; px[c][..., 3] = 1
    entintar(px)
    dilatar(px[:, 448:], 6)
    guardar(px)
    tmp.unlink()
    pintar_chao(cena, cam)
    print('FIGURAS', FIGURAS.stat().st_size // 1024, 'KB, chão', GRAOS.stat().st_size // 1024, 'KB')


if __name__ == '__main__': pintar()
