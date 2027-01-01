"""Galeão do Maré de Saque. Proa em +X, linha d'água em Z = 0, comprimento 28. `fino` liga os detalhes da abertura."""
import math

import bpy
from mathutils import Matrix, Vector

from malha import Malha

L, B, QUILHA = 28, 5.2, -3.0
MADEIRA = ['#8a5228', '#7c4822', '#96602f', '#835026', '#74421f']
TABUA = ['#d0a468', '#c4975a', '#daaf74', '#ba8d52']
ESCURA, FERRO, OURO, CORDA, PANO = '#4d2c14', '#2b3138', '#e9b23c', '#a98555', '#fff8e8'
TINTA = '#ffffff'  # a cena multiplica pela cor do dono


def suave(a, b, x):
    x = max(0, min(1, (x - a) / (b - a)))
    return x * x * (3 - 2 * x)


def largura(t):
    popa = 0.66 + 0.34 * suave(0, 0.4, t)
    proa = max(0, 1 - max(0, (t - 0.55) / 0.45) ** 2.3) ** 0.72
    return B * popa * proa


def borda(t):
    """Altura da amurada no meio do navio; popa e proa sobem."""
    return 3.7 + 2.6 * max(0, 0.45 - t) ** 1.5 * 2.2 + 2.9 * max(0, t - 0.6) ** 1.6 * 2


def ponto(t, v, lado, sobra=0.0):
    """Casco: t vai da popa (0) à proa (1); v, da quilha (0) à borda (1)."""
    quilha = QUILHA * (1 - 0.9 * max(0, (t - 0.7) / 0.3) ** 2.5 - 0.25 * (1 - suave(0, 0.2, t)))
    z = quilha + (borda(t) - quilha) * v
    perfil = (min(1, v / 0.58) ** (0.5 + 0.55 * t ** 3)) * (1.05 if v > 0.5 else 1) * (1 - 0.13 * suave(0.6, 1, v))
    fino = (1 - 0.55 * (1 - v) * (1 - suave(0, 0.3, t)))
    x = (t - 0.5) * L + 1.9 * v * max(0, t - 0.6) / 0.4 - 1.5 * v * max(0, 0.15 - t) / 0.15
    return Vector((x, lado * (largura(t) * perfil * fino + sobra * (1 if t < 0.98 else 0)), z))


def convem(x):
    return (x + L / 2) / L


CONVES = 2.5
POPA_T, PROA_T = 0.27, 0.77  # onde começam o castelo de popa e o de proa


def casco(fino):
    m = Malha('casco')
    nt = 30 if fino else 13
    ts = [1 - (1 - i / nt) ** 1.25 for i in range(nt + 1)]
    fiadas = 11 if fino else 5
    dentro = lambda c: Vector((c.x * 0.9, 0, max(c.z, -1) * 0.7))
    for lado in (-1, 1):
        for k in range(fiadas):  # tábuas do casco: cada fiada sai um pouco sobre a de baixo
            a, b = k / fiadas, (k + 1) / fiadas
            pintada = k >= fiadas - 2  # no mapa são 2 de 5: a cor do dono precisa ser lida em 40 px
            linhas = [[ponto(t, b, lado, 0.02) for t in ts], [ponto(t, a, lado, 0.13 if fino else 0.05) for t in ts]]
            if fino: linhas.append([ponto(t, a, lado, 0.0) for t in ts])
            tom = (lambda i, j, k=k: MADEIRA[(j // 4 * 3 + k * 2) % 5] if k > 2 or not fino else '#5d3a1e')
            m.grade(linhas, '#ffffff' if pintada else tom, mat='pintura' if pintada else 'solido', fora=dentro, varia=0.05, liso=not fino)
        # frisos dourados e verdugo
        frisos = ((1.0, 0.24, ESCURA), (1 - 2 / 11, 0.15, OURO), (0.52, 0.17, ESCURA)) if fino else ((1.0, 0.5, TINTA), (0.6, 0.22, OURO))
        for v, r, cor in frisos:
            m.tubo([ponto(t, v, lado, 0.06) for t in ts[::1 if fino else 2]], r, cor, lados=5 if fino else 4, liso=True, mat='pintura' if cor == TINTA else 'solido')
        # amurada por dentro
        m.grade([[ponto(t, 1, lado, -0.25) for t in ts], [Vector((ponto(t, 1, lado).x, ponto(t, 0.8, lado, -0.3).y, CONVES)) for t in ts]], MADEIRA[2],
                fora=lambda c: Vector((c.x, c.y * 3, c.z)))
    # espelho de popa
    vs = [i / 8 for i in range(9)]
    m.grade([[ponto(0, v, -1) for v in vs], [ponto(0, v, 1) for v in vs]], lambda i, j: MADEIRA[j % 5] if j < 6 else '#a06a38', fora=(0, 0, 1))
    # convés principal em tábuas
    faixas = 10 if fino else 4
    uts = [t for t in ts if t <= 0.985]
    for k in range(faixas):
        a, b = (2 * k / faixas - 1), (2 * (k + 1) / faixas - 1)
        lar = lambda t: abs(ponto(t, 0.85, 1).y) * 0.98
        m.grade([[(ponto(t, 0.85, 1).x, lar(t) * s, CONVES) for t in uts] for s in (a, b)], lambda i, j, k=k: TABUA[(k + (j + k * 4) // 9) % 4], fora=(0, 0, -50), varia=0.05)
    castelo(m, fino)
    # quilha, leme e roda de proa
    m.tubo([ponto(t, 0.0, 1) + Vector((0, 0, -0.1)) for t in ts[::2]] + [ponto(1, v, 1) for v in (0.3, 0.6, 1.0)], 0.3, ESCURA, lados=4)
    m.caixa((-L / 2 - 0.9, 0, -0.6), (1.3, 0.35, 4.4), ESCURA, giro=(0, -0.18, 0))
    # gurupés e figura de proa
    p = ponto(1, 1, 1)
    m.tubo([p + Vector((-3.5, 0, 0.1)), p + Vector((3.4, 0, 2.3)), p + Vector((7.2, 0, 4.2))], [0.45, 0.36, 0.2], ESCURA, lados=7 if fino else 5)
    voluta = [p + Vector((-0.5, 0, -2.6)), p + Vector((0.6, 0, -2.3))]  # talha em voluta
    n = 14 if fino else 7
    voluta += [p + Vector((1.5 + r * math.sin(a), 0, -1.0 - r * math.cos(a))) for r, a in ((1.25 * (1 - 0.75 * i / n), 7.5 * i / n) for i in range(n + 1))]
    m.tubo(voluta, [0.5 - 0.3 * i / len(voluta) for i in range(len(voluta))], OURO, lados=6 if fino else 4)
    # escotilha, botes e barris
    m.caixa((-0.6, 0, CONVES + 0.2), (3.4, 2.6, 0.45), ESCURA)
    if fino:
        for i in range(4): m.caixa((-1.85 + i * 0.84, 0, CONVES + 0.48), (0.28, 2.3, 0.12), TABUA[1])
        for i in range(3): m.caixa((-0.6, -0.8 + i * 0.8, CONVES + 0.5), (3.1, 0.24, 0.12), TABUA[0])
        for x, y in ((4.2, 2.3), (5.1, 2.5), (4.5, -2.5)):
            m.torno([(0, 0), (0.42, 0), (0.56, 0.55), (0.42, 1.1), (0, 1.1)], ['#8f5a2b', FERRO, '#8f5a2b', '#a87443'], lados=9, m=Matrix.Translation((x, y, CONVES)))
        for lado in (-1, 1):  # âncoras no costado da proa
            q = ponto(0.86, 0.74, lado, 0.35)
            m.tubo([q + Vector((0, 0, 1.3)), q + Vector((0, 0, -1.2))], 0.13, FERRO, lados=5)
            m.tubo([q + Vector((-0.8, 0, -0.5)), q + Vector((-0.45, 0, -1.1)), q + Vector((0, 0, -1.3)), q + Vector((0.45, 0, -1.1)), q + Vector((0.8, 0, -0.5))], 0.13, FERRO, lados=5)
            m.tubo([q + Vector((-0.5, 0, 1.0)), q + Vector((0.5, 0, 1.0))], 0.11, ESCURA, lados=4)
    return m


def castelo(m, fino):
    """Castelo de popa em dois andares, com janelas acesas, e castelo de proa baixo."""
    def bloco(t0, t1, z1, cor_piso, dentro=0.0, n=5):
        tt = [t0 + (t1 - t0) * i / n for i in range(n + 1)]
        pe = lambda t, s: ponto(t, 0.97, s, -dentro)
        for s in (-1, 1):
            base = [pe(t, s) for t in tt]
            topo = [Vector((p.x - (0.5 if t == t0 else 0), p.y * 0.95, z1)) for p, t in zip(base, tt)]
            m.grade([topo, base], TINTA, mat='pintura', fora=lambda c: Vector((c.x, 0, c.z)), varia=0.04)
            m.tubo([p + Vector((0, 0, 0.1)) for p in topo], 0.2, OURO, lados=4)
            if fino:  # balaustrada
                m.tubo([p + Vector((0, -s * 0.1, 1.15)) for p in topo], 0.15, ESCURA, lados=5)
                for i in range(n * 2 + 1):
                    a, b = topo[i // 2], topo[min(n, (i + 1) // 2)]
                    q = (a + b) / 2
                    m.tubo([q + Vector((0, -s * 0.1, 0.1)), q + Vector((0, -s * 0.1, 1.1))], 0.1, OURO, lados=4, tampa=False)
            else:
                m.tubo([p + Vector((0, 0, 0.9)) for p in topo], 0.17, ESCURA, lados=4)
        w = [abs(ponto(t, 0.97, 1, -dentro).y) * 0.95 for t in tt]
        xs = [ponto(t, 0.97, 1).x - (0.5 if t == t0 else 0) for t in tt]
        for k in range(6 if fino else 3):
            d = 6 if fino else 3
            m.grade([[(x, a * (2 * q / d - 1), z1) for x, a in zip(xs, w)] for q in (k, k + 1)], lambda i, j, k=k: cor_piso[k % 4], fora=(0, 0, -50))
        for i, s in ((0, -1), (n, 1)):  # anteparas
            zs = ponto(tt[i], 0.97, 1).z - 1.3
            m.caixa(((xs[i]), 0, (z1 + zs) / 2), (0.25, w[i] * 2, z1 - zs), MADEIRA[2])
        return xs, w
    xs, w = bloco(0.0, POPA_T, 7.9, TABUA)
    xs2, w2 = bloco(0.0, 0.14, 10.2, TABUA, 0.25, 3)
    bloco(PROA_T, 0.93, 7.0, TABUA, 0.1, 4)
    fundo = xs[0] - 0.2
    # galeria de popa: janelas acesas, molduras douradas e brasão
    for z, n, lar, alt in ((6.6, 4, 1.15, 1.35), (9.1, 3, 1.05, 1.1)):
        for i in range(n):
            y = (i - (n - 1) / 2) * 1.62
            m.caixa((fundo - 0.06, y, z), (0.3, lar + 0.3, alt + 0.3), OURO)
            m.caixa((fundo - 0.18, y, z), (0.2, lar, alt), '#ffd27a', mat='luz')
            if fino:
                m.caixa((fundo - 0.3, y, z), (0.08, 0.1, alt), ESCURA)
                m.caixa((fundo - 0.3, y, z), (0.08, lar, 0.1), ESCURA)
    for z, a in ((5.4, 7.2), (7.95, 7.0), (10.3, 6.4)):
        m.caixa((fundo - 0.1, 0, z), (0.5, a, 0.3), OURO)
    for s in (-1, 1):  # janelas laterais
        for i in range(3 if fino else 2):
            t = 0.07 + i * (0.075 if fino else 0.11)
            p = ponto(t, 0.97, s, 0.02)
            m.caixa((p.x, p.y, 6.7), (1.05, 0.34, 1.25), OURO)
            m.caixa((p.x, p.y + s * 0.1, 6.7), (0.75, 0.3, 0.95), '#ffd27a', mat='luz')
    # lanternas de popa
    for y in ((-2.4, 0, 2.4) if fino else (0,)):
        z = 11.9 if y == 0 else 11.3
        m.tubo([(fundo + 0.3, y, 10.2), (fundo - 0.5, y, z - 0.5)], 0.12, FERRO, lados=4)
        g = Matrix.Translation((fundo - 0.5, y, z - 0.5)) @ Matrix.Scale(1 if fino else 1.5, 4)
        m.torno([(0, 0), (0.34, 0.05), (0.42, 0.8)], '#ffdf8f', lados=6, m=g, mat='luz')
        m.torno([(0.55, 0.8), (0.3, 1.1), (0, 1.35)], OURO, lados=6, m=g)
    if fino:  # roda do leme e escadas
        cx = xs[-1] - 1.6
        m.tubo([(cx, 0, 7.9), (cx, 0, 9.0)], 0.16, ESCURA, lados=5)
        aro = [(cx + 0.25, 0.75 * math.cos(a), 9.2 + 0.75 * math.sin(a)) for a in (i * math.pi / 6 for i in range(13))]
        m.tubo(aro, 0.1, MADEIRA[0], lados=5, tampa=False)
        for i in range(4):
            a = i * math.pi / 4
            d = Vector((0, math.cos(a), math.sin(a))) * 1.05
            m.tubo([Vector((cx + 0.25, 0, 9.2)) - d, Vector((cx + 0.25, 0, 9.2)) + d], 0.06, OURO, lados=4)
        for s in (-1, 1):
            for i in range(6):
                m.caixa((xs[-1] + 0.35 + i * 0.36, s * 2.6, 7.3 - i * 0.82), (0.5, 1.3, 0.18), TABUA[i % 4])
            for y in (1.9, 3.3): m.tubo([(xs[-1] + 0.1, s * y, 7.6), (xs[-1] + 2.5, s * y, CONVES)], 0.14, ESCURA, lados=4)


def vela(m, topo, baixo, lt, lb, giro, barriga, fino, remendo=False):
    """Vela quadrada entre duas vergas, com barriga de vento. UV de 0 a 1 para a cena pintar listra e rasgos."""
    nx, ny = (10, 8) if fino else (5, 4)
    d = Vector((math.cos(giro), math.sin(giro), 0))
    l = Vector((-math.sin(giro), math.cos(giro), 0))
    pts = []
    for i in range(ny + 1):
        v = i / ny
        linha = []
        for j in range(nx + 1):
            u = j / nx * 2 - 1
            c = topo.lerp(baixo, v)
            arco = (1 - u * u) * 0.55 * v ** 3  # esteira curvada para cima
            sopro = barriga * (1 - abs(u) ** 2.4 * 0.8) * math.sin(math.pi * min(1, v * 0.82 + 0.1)) ** 0.8
            linha.append(c + l * u * (lt + (lb - lt) * v) / 2 + d * sopro + Vector((0, 0, arco * 1.3)))
        pts.append(linha)
    m.grade(pts, PANO, mat='vela', uv=True, liso=True, fora=lambda c: c - d * 50)
    for p, a, r in ((topo, lt, 0.24),):
        m.tubo([p - l * (a / 2 + 1), p, p + l * (a / 2 + 1)], [r * 0.55, r * 1.1, r * 0.55], ESCURA, lados=6 if fino else 4)
    if fino:
        for j in range(1, nx):  # amarras na verga
            p = pts[0][j]
            m.tubo([p + Vector((0, 0, 0.28)), p - Vector((0, 0, 0.3))], 0.09, CORDA, lados=3, tampa=False)
    return pts


def mastro(m, x, alto, velas, fino, giro=-0.62, gavea=True, base=CONVES):
    m.tubo([(x, 0, base - 0.5), (x, 0, base + alto * 0.55), (x, 0, base + alto)], [0.55, 0.42, 0.2], ESCURA, lados=9 if fino else 5)
    for ft, fb, lt, lb, bar in velas:
        y = lambda f: Vector((x + 0.55, 0, base + alto * f))
        vela(m, y(ft), y(fb), lt, lb, giro, bar, fino)
    if gavea:
        g = Matrix.Translation((x, 0, base + alto * velas[0][0] + 0.9))
        m.torno([(0, 0), (0.9, 0), (1.35, 0.95), (1.2, 0.95), (0.85, 0.15)], [ESCURA, MADEIRA[2], OURO, MADEIRA[1]], lados=10 if fino else 6, m=g, liso=False)
    m.torno([(0, 0), (0.3, 0.15), (0.3, 0.35), (0, 0.5)], OURO, lados=6, m=Matrix.Translation((x, 0, base + alto)))
    if not fino: return
    topo = Vector((x, 0, base + alto * velas[0][0] + 0.6))
    for s in (-1, 1):  # enxárcias com degraus
        pes = [ponto(min(0.95, max(0.02, convem(x + dx))), 0.98, s, 0.15) for dx in (-2.1, -0.9, 0.3)]
        for p in pes: m.tubo([p, topo], 0.055, CORDA, lados=3, tampa=False)
        for i in range(1, 11):
            f = i / 12
            m.tubo([pes[0].lerp(topo, f), pes[2].lerp(topo, f)], 0.035, CORDA, lados=3, tampa=False)


def bandeira(nome, x, z, fino, t=(4.6, 2.7)):
    """Bandeira solta, com pivô no mastro, para a cena balançar. Sai para a popa, com cauda bifurcada."""
    m = Malha(nome, origem=(x, 0, z))
    n = 8 if fino else 4
    pts = [[Vector((x - t[0] * j / n * (1 - 0.3 * (1 - abs(i - 2) / 2)), 0.28 * math.sin(j / n * 5.5) * j / n, z - t[1] * i / 4 * (1 - 0.12 * j / n) - 0.1 * j / n)) for j in range(n + 1)] for i in range(5)]
    m.grade(pts, TINTA, mat='bandeira', uv=True, liso=True)
    return m


def estai(m, a, b, fino):
    """Vela triangular entre o mastro e o gurupés."""
    a, b = Vector(a), Vector(b)
    pe = Vector((a.x + 1.2, 0, CONVES + 5.6))
    n = 6 if fino else 3
    pts = [[a.lerp(b, i / n).lerp(a.lerp(pe, i / n), j / n) + Vector((0, 1.1 * math.sin(math.pi * i / n) * math.sin(math.pi * j / n), 0)) for j in range(n + 1)] for i in range(n + 1)]
    m.grade(pts[0:], PANO, mat='vela', uv=True, liso=True)
    m.tubo([a, b], 0.06 if fino else 0.1, CORDA, lados=3, tampa=False)


def canhoes(n, fino):
    m = Malha(f'canhoes_{n}')
    for i in range(n):
        x = (i - (n - 1) / 2) * 6.2 + 0.6
        for s in (-1, 1):
            p = ponto(convem(x), 0.66, s, 0.1)
            m.caixa((p.x, p.y, p.z), (2.1, 0.3, 1.9), ESCURA)
            m.caixa((p.x, p.y + s * 0.08, p.z), (1.6, 0.3, 1.4), '#120b07')
            m.caixa((p.x, p.y + s * 0.75, p.z + 1.35), (2.0, 1.5, 0.2), '#a8332b', giro=(s * 0.35, 0, 0))
            g = Matrix.Translation((p.x, p.y - s * 0.5, p.z)) @ Matrix.Rotation(-s * math.pi / 2, 4, 'X')
            m.torno([(0, 0), (0.62, 0), (0.58, 1.2), (0.68, 1.25), (0.68, 1.5), (0.5, 1.55), (0.46, 2.7), (0.64, 2.8), (0.64, 3.15), (0.4, 3.15), (0.36, 2.6), (0, 2.6)],
                    [FERRO, '#3a424b', OURO, OURO, OURO, '#3a424b', FERRO, '#4a545e', FERRO, '#08090b', '#08090b'], lados=10 if fino else 7, m=g)
    return m


def dano(n, fino):
    """Rombos no costado: tábuas lascadas em volta de um buraco escuro. dano_2 traz também os rombos de dano_1."""
    m = Malha(f'dano_{n}', semente=n)
    lugares = [(0.62, 0.6, 1), (0.36, 0.58, -1), (0.44, 0.72, 1), (0.7, 0.72, -1), (0.27, 0.55, 1), (0.55, 0.5, -1)][: n * 3 - (n == 1)]
    for t, v, s in lugares:
        p = ponto(t, v, s, 0.16)
        m.caixa(p, (2.2, 0.16, 1.5), '#0d0805', giro=(0, 0.3, 0))
        for k in range(7 if fino else 4):
            a = k * 2 * math.pi / (7 if fino else 4) + 0.4
            q = p + Vector((math.cos(a) * 1.25, s * 0.14, math.sin(a) * 0.85))
            m.caixa(q, (1.5, 0.2, 0.34), TABUA[k % 4], giro=(s * 0.35, a + 0.7, s * 0.25), chanfro=0.5)
    if n == 2:  # amurada quebrada e destroços no convés
        for i, (x, y) in enumerate(((1.5, 3.2), (2.6, -2.6), (-2.2, 2.8), (6, 0.6))):
            m.caixa((x, y, CONVES + 0.25), (2.6, 0.35, 0.22), TABUA[i % 4], giro=(0.2, 0.12, i * 1.3))
    return m


def montar(fino):
    """Devolve as malhas do navio. Alturas batem com a cena: topo do mastro maior perto de +30."""
    grande = ((0.5, 0.17, 11.2, 13.2, 2.3), (0.77, 0.53, 8.6, 10.8, 1.7), (0.95, 0.80, 5.6, 8.0, 1.1))
    menor = ((0.52, 0.18, 9.6, 11.4, 2.0), (0.84, 0.56, 6.8, 9.2, 1.5))
    gurupes = ponto(1, 1, 1) + Vector((6.4, 0, 3.9))
    casa = [casco(fino)]
    conj = []
    for n, mastros in enumerate(([(0.8, 18.5, ((0.86, 0.3, 8.2, 10.4, 1.8),))], [(1.2, 27, grande)], [(5.2, 27, grande), (-4.9, 23.5, menor)])):
        m = Malha(f'mastreacao_{n}')
        extras = []
        for i, (x, alto, velas) in enumerate(mastros):
            mastro(m, x, alto, velas, fino, gavea=n > 0)
            extras.append(bandeira(f'bandeira_{n}_{i}', x - 0.2, CONVES + alto + 0.2, fino, (4.6, 2.7) if fino else (7.5, 4.4)))
        if n:
            x, alto, _ = mastros[0]
            estai(m, (x + 0.6, 0, CONVES + alto * 0.78), gurupes, fino)
            m.tubo([(mastros[-1][0], 0, CONVES + mastros[-1][1] * 0.9), (-L / 2 + 0.3, 0, 10.5)], 0.06 if fino else 0.1, CORDA, lados=3, tampa=False)
        conj.append((m, extras))
    return casa, conj, [canhoes(1, fino), canhoes(2, fino), dano(1, fino), dano(2, fino)]


def vazio(nome, p):
    o = bpy.data.objects.new(nome, None)
    o.location = p
    bpy.context.scene.collection.objects.link(o)
    return o


MARCOS = {'popa': (-L / 2 - 1, 0, 0), 'bombordo': (0.6, B + 2.4, 1.9), 'estibordo': (0.6, -B - 2.4, 1.9)}
