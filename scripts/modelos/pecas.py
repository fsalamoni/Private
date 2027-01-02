"""Ilhas e peças do Maré de Saque. Cada miniatura nasce na origem, com a base em Z = 0, e cabe em uma casa (40 × 40)."""
import math

from mathutils import Matrix, Vector, noise

import malha
from malha import Malha, rgb
from mata import MATA, arbusto, palmeira_a, palmeira_b, pedra_a, pedra_b, por_pedra  # noqa: F401 (os vídeos pedem por aqui)

AREIA, ROCHA, MUSGO = '#ecd59c', '#8c8378', '#6ea04f'
PEDRA = ['#b3a894', '#a2977f', '#c0b6a1', '#978c78']
MADEIRA = ['#8a5228', '#7c4822', '#96602f', '#a87443']
TABUA = ['#d0a468', '#c4975a', '#daaf74', '#ba8d52']
ESCURA, FERRO, OURO, PALHA, CORDA = '#4d2c14', '#3a424b', '#f0b93a', '#dcb764', '#a98555'
FOLHA = ['#3f9a4a', '#2f8643', '#57ad4f', '#378f48']


def em(x=0, y=0, z=0, giro=0, k=1):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(giro, 4, 'Z') @ Matrix.Scale(k, 4)


def por_palmeira(m, x=0, y=0, z=0, alto=15, curva=3.5, giro=0.0, k=1, folhas=8):
    """Palmeira de facetas, sem figura: a do cenário da mesa e a das cartas. As das ilhas estão em mata.py."""
    g = em(x, y, z, giro, k)
    n = 8
    eixo = [Vector((curva * (i / n) ** 2, 0, alto * i / n)) for i in range(n + 1)]
    raios = [1.0 - 0.5 * i / n + (0.16 if i % 2 else 0) for i in range(n + 1)]
    m.tubo([g @ p for p in eixo], [r * k for r in raios], lambda i: ('#9a6b3c', '#86592f')[(i // 7) % 2], lados=7, liso=False)
    topo = eixo[-1]
    for f in range(folhas):  # folha em V, com serrilha e queda
        a = f * 2 * math.pi / folhas + 0.3 * (f % 2)
        comp = 8.2 if f % 2 else 9.4
        d, l = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        ab, meio = [], []
        for i in range(8):
            q = i / 7
            c = topo + d * comp * q * (1 - 0.12 * q) + Vector((0, 0, 2.6 * math.sin(q * 2.2) * (1 - q) + 0.5 - 5.2 * q ** 2.2))
            larg = 1.55 * math.sin(math.pi * min(1, q * 0.9 + 0.1)) ** 0.7 * (1 if i % 2 else 0.62)
            meio.append(c)
            ab.append((c - l * larg - Vector((0, 0, larg * 0.5)), c + l * larg - Vector((0, 0, larg * 0.5))))
        cor = FOLHA[f % 4]
        for lado in (0, 1):
            m.grade([[g @ p for p in meio], [g @ q[lado] for q in ab]], cor, fora=lambda c: c - Vector((0, 0, 50)), varia=0.12)
            m.grade([[g @ (p - Vector((0, 0, 0.12))) for p in meio], [g @ (q[lado] - Vector((0, 0, 0.12))) for q in ab]], '#2a6b38', fora=lambda c: c + Vector((0, 0, 50)))
    for i in range(3):
        a = i * 2.1
        m.pedra(g @ (topo + Vector((math.cos(a) * 0.9, math.sin(a) * 0.9, -0.5))), (0.72 * k,) * 3, '#6b4526', semente=i, rugas=0.05, detalhe=1, liso=True)


def muro(m, a, b, alto, grosso=1.6, ameia=True):
    """Parede de blocos entre dois pontos, com ameias."""
    a, b = Vector((*a, 0)), Vector((*b, 0))
    d = b - a
    ang, n = math.atan2(d.y, d.x), max(1, round(d.length / 2.6))
    for fila in range(round(alto / 1.5)):
        for i in range(n):
            p = a + d * ((i + 0.5) / n)
            m.caixa((p.x, p.y, fila * 1.5 + 0.75), (d.length / n - 0.12, grosso - 0.1 * (fila % 2), 1.42), PEDRA[(i * 2 + fila * 3) % 4], giro=(0, 0, ang), varia=0.06)
    if ameia:
        for i in range(0, n * 2, 2):
            p = a + d * ((i + 1) / (2 * n))
            m.caixa((p.x, p.y, round(alto / 1.5) * 1.5 + 0.6), (d.length / n * 0.5, grosso, 1.3), PEDRA[i % 4], giro=(0, 0, ang), chanfro=0.12)


def caveira(m, g):
    """Caveira de frente para +X."""
    if not malha.A_TINTA:
        m.pedra((0, 0, 1.75), (1.35, 1.2, 1.2), '#fff6df', rugas=0.04, liso=True, m=g, varia=0.02)
        m.caixa((0.35, 0, 0.62), (1.5, 1.35, 1.0), '#f6ebd0', m=g, chanfro=-0.15)
        for y in (-0.5, 0.5): m.pedra((1.08, y, 1.6), (0.34, 0.38, 0.42), '#1d120c', rugas=0, m=g)
        m.pedra((1.3, 0, 1.08), (0.14, 0.17, 0.25), '#1d120c', rugas=0, detalhe=1, m=g)
        for i in range(4): m.caixa((1.14, -0.42 + i * 0.28, 0.42), (0.1, 0.07, 0.5), '#1d120c', m=g)
        return
    # altura, meia largura, frente e nuca; o rosto é uma figura de traco.py vista de frente
    perfil = [(0.02, 0.02, 0.5, 0.4), (0, 0.55, 0.98, -0.1), (0.4, 0.68, 1.12, -0.2), (0.78, 0.76, 1.12, -0.35), (0.98, 0.98, 1.12, -0.9), (1.3, 1.13, 1.16, -1.25),
              (1.62, 1.18, 1.2, -1.38), (2.0, 1.2, 1.32, -1.4), (2.4, 1.05, 1.18, -1.25), (2.75, 0.68, 0.78, -0.8), (2.95, 0.02, 0.05, -0.05)]
    n = 16
    pts = []
    for z, w, fr, nu in perfil:
        linha = []
        for j in range(n + 1):
            a = 2 * math.pi * (j % n) / n - math.pi
            x, y = (fr + nu) / 2 + (fr - nu) / 2 * math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a)), w * math.sin(a)
            if x > 0.3: x -= 0.32 * max(0, 1 - math.hypot((abs(y) - 0.5) / 0.42, (z - 1.58) / 0.4))  # órbitas
            linha.append((x, y, z))
        pts.append(linha)
    frente = lambda i, j: all(pts[a][b][0] > 0.28 for a, b in ((i, j), (i + 1, j), (i, j + 1), (i + 1, j + 1)))
    def fuv(f, a):
        (i, j), (l, q) = divmod(f, n), divmod(a, n + 1)
        y, z = pts[l][q][1:]
        return ((y + 1.25) / 2.5, z / 3) if frente(i, j) else (q / n * 2 % 1 if q % (n // 2) else float(q > j), z / 3)
    m.grade(pts, '#fff3d6', fig=lambda i, j: 'rosto' if frente(i, j) else 'osso', fuv=fuv, fora=lambda c: (g @ Vector((0, 0, max(0.6, min(2, (g.inverted() @ c).z))))), m=g, liso=True)


def forte():
    """Forte da ilha de recurso: torre, muralha, canhão e mastro. A bandeira do dono é um nó à parte."""
    m = Malha('forte')
    s = 9
    for a, b in (((-s, -s), (s, -s)), ((s, -s), (s, s)), ((s, s), (-s, s)), ((-s, s), (-s, -s))): muro(m, a, b, 6)
    for x in (-s, s):
        for y in (-s, s):
            m.torno([(2.7, 0), (2.4, 3.6), (2.3, 7.4), (2.9, 7.9), (2.9, 9.2), (2.3, 9.2), (2.3, 8.4), (0, 8.4)], PEDRA, lados=8, m=em(x, y), liso=False, varia=0.06)
    m.caixa((0, 0, 0.3), (17, 17, 0.6), '#d8c08a')
    m.torno([(5.2, 0.5), (4.6, 5), (4.3, 11), (5.2, 11.8), (5.2, 13.4), (4.4, 13.4), (4.4, 12.4), (0, 12.4)], PEDRA, lados=10, m=em(-1.5, 1.5), liso=False, varia=0.06)
    for i in range(7):
        a = i * 2 * math.pi / 7
        m.caixa((-1.5 + math.cos(a) * 4.8, 1.5 + math.sin(a) * 4.8, 14), (1.1, 1.9, 1.3), PEDRA[i % 4], giro=(0, 0, a))
    m.caixa((0, -s - 0.5, 2.3), (4.2, 1.3, 4.6), ESCURA)  # portão
    for i in range(4): m.caixa((-1.35 + i * 0.9, -s - 1.2, 2.2), (0.8, 0.25, 4.2), MADEIRA[i % 4])
    for z in (1.2, 3.3): m.caixa((0, -s - 1.38, z), (3.7, 0.16, 0.35), FERRO)
    caveira(m, em(0, -s - 1.0, 4.9, -math.pi / 2, 1.5))
    for a in (-math.pi / 2, 0.2):  # canhões na torre
        g = em(-1.5 + math.cos(a) * 4.2, 1.5 + math.sin(a) * 4.2, 13.7, a) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
        m.torno([(0, -1.5), (0.8, -1.3), (0.6, 1.5), (0.8, 2.4), (0.45, 2.4), (0, 1.8)], FERRO, lados=8, m=g)
    m.tubo([(-1.5, 1.5, 12), (-1.5, 1.5, 25)], [0.42, 0.28], ESCURA, lados=6)
    m.torno([(0, 0), (0.5, 0.3), (0, 0.9)], OURO, lados=6, m=em(-1.5, 1.5, 25))
    b = Malha('forte_bandeira', origem=(-1.5, 1.5, 24.6))
    n = 8
    b.grade([[Vector((-1.5 + 8.5 * j / n, 1.5 + 0.6 * math.sin(j * 0.9) * j / n, 24.6 - 4.8 * i / 4)) for j in range(n + 1)] for i in range(5)], '#ffffff', mat='bandeira', uv=True, liso=True)
    return [m, b]


def cais():
    """Cais do porto: a ponta aponta para +X (mar)."""
    m = Malha('cais')
    for i in range(13): m.caixa((-11 + i * 1.75, 0, 2.2 + 0.05 * (i % 2)), (1.6, 6.4 - 0.3 * (i % 3), 0.45), TABUA[i * 3 % 4], giro=(0, 0, 0.02 * (i % 3 - 1)), varia=0.06)
    for x in (-10, -3, 4, 10.4):
        for y in (-3.2, 3.2):
            m.tubo([(x, y, -2.5), (x, y, 4.2)], [0.62, 0.55], MADEIRA[1], lados=7, liso=False)
            m.torno([(0.66, 0), (0.66, 0.3), (0, 0.45)], CORDA, lados=7, m=em(x, y, 4.1))
    for y in (-3.2, 3.2): m.tubo([(-10, y, 1.7), (10.4, y, 1.7)], 0.3, ESCURA, lados=4)
    por_barril(m, em(-6, 1.6, 2.4)); por_barril(m, em(-4, 1.9, 2.4, 1, 0.85))
    m.caixa((-5.4, -1.6, 3.5), (2.2, 2.2, 2.0), MADEIRA[3], giro=(0, 0, 0.3)); m.caixa((-5.4, -1.6, 3.5), (2.35, 2.35, 0.3), ESCURA, giro=(0, 0, 0.3))
    m.tubo([(9.4, 0, 2.4), (9.4, 0, 8.6), (10.6, 0, 9.2)], 0.28, ESCURA, lados=5)
    m.torno([(0, 0), (0.55, 0.1), (0.7, 1.2), (0, 1.5)], '#ffdf8f', lados=6, m=em(10.9, 0, 7.5), mat='luz')
    m.torno([(0.95, 0), (0, 0.9)], OURO, lados=6, m=em(10.9, 0, 8.9))
    return [m]


def por_barril(m, g):
    m.torno([(0, 0), (0.82, 0), (0.98, 0.5), (1.02, 0.62), (1.14, 1.2), (1.02, 1.8), (0.98, 1.92), (0.82, 2.4), (0.7, 2.4), (0.7, 2.28), (0, 2.28)],
            [ESCURA, '#a0642f', FERRO, '#b0733a', '#a0642f', FERRO, '#b0733a', FERRO, ESCURA, '#c48b4e'], lados=10, m=g)


def mercado():
    """Ilha mercante: tenda listrada, balcão e mercadorias."""
    m = Malha('mercado')
    for x in (-6, 6):
        for y in (-4.5, 4.5): m.tubo([(x, y, 0), (x, y, 8.2 + (y > 0) * 2.4)], 0.42, MADEIRA[1], lados=6)
    n = 10
    for i in range(n):  # toldo com babado
        x0, x1 = -7.4 + 14.8 * i / n, -7.4 + 14.8 * (i + 1) / n
        cor = '#d8402f' if i % 2 else '#fff3dc'
        perfil = [(5.6, 11.0), (2.5, 10.5), (-1.5, 9.4), (-5.8, 7.9)]
        for dz, f in ((0, -50), (-0.18, 50)):
            m.grade([[(x0, y, z + dz), ((x0 + x1) / 2, y, z + dz - 0.12), (x1, y, z + dz)] for y, z in perfil], cor, fig='pano', fora=lambda c, f=f: c + Vector((0, 0, f)))
        m.caixa(((x0 + x1) / 2, -5.9, 7.2), (x1 - x0, 0.16, 1.5), cor, fig='pano')
    m.caixa((0, -3.6, 1.7), (11.4, 2.4, 3.2), MADEIRA[2])
    for i in range(7): m.caixa((-4.9 + i * 1.63, -4.85, 1.6), (1.5, 0.2, 2.9), TABUA[i * 3 % 4])
    m.caixa((0, -3.7, 3.5), (12.4, 3.0, 0.4), TABUA[2])
    for i in range(3): por_barril(m, em(7.9 + (i == 2) * 0.3, -2 + i * 2.5, 0, i, 1.15))
    for i, c in enumerate(('#e5532f', '#f3c13a', '#7fb13c')):
        for k in range(4): m.pedra((-4 + i * 3.2 + (k % 2) * 0.9, -3.9 + (k // 2) * 0.8, 4.1), (0.5,) * 3, c, rugas=0, detalhe=1, liso=True)
    m.pedra((4.6, -3.6, 4.3), (1.1, 0.95, 0.9), OURO, rugas=0.35, semente=2)
    for p, t in (((-8.4, 1, 1.3), 2.6), ((-8.2, 3.9, 1.1), 2.2), ((-8.3, 1.3, 3.5), 1.8)):
        m.caixa(p, (t, t, t), MADEIRA[3], giro=(0, 0, 0.2)); m.caixa(p, (t + 0.15, t + 0.15, 0.3), ESCURA, giro=(0, 0, 0.2))
    m.caixa((0, 3.8, 3.6), (11.6, 0.3, 7), MADEIRA[0])
    return [m]


def cabana():
    m = Malha('cabana')
    for x in (-3.6, 3.6):
        for y in (-3, 3): m.tubo([(x, y, 0), (x, y, 7)], 0.4, ESCURA, lados=5)
    m.caixa((0, 0, 2), (8.4, 7.2, 0.5), TABUA[1])
    for i in range(6):
        for y in (-2.9, 2.9):
            if y > 0 or i not in (2, 3): m.caixa((-3 + i * 1.2, y, 4.4), (1.1, 0.3, 4.6), MADEIRA[i % 4])
    for x in (-3.5, 3.5):
        for i in range(5): m.caixa((x, -2.4 + i * 1.2, 4.4), (0.3, 1.1, 4.6), MADEIRA[(i + 1) % 4])
    for s in (-1, 1):  # telhado de palha em camadas
        for i in range(4):
            m.caixa((0, s * (4.1 - i * 1.15), 6.7 + i * 1.05), (10 - 0.2 * i, 2.2, 0.55), (PALHA, '#c9a24f')[i % 2], giro=(-s * 0.74, 0, 0), varia=0.05)
    m.tubo([(-5, 0, 10.6), (5, 0, 10.6)], 0.5, '#b98f42', lados=6)
    for i in range(3): m.caixa((0, -3.9 - i * 0.9, 1.5 - i * 0.6), (2.4, 0.8, 0.25), TABUA[i])
    m.caixa((0, -2.95, 4), (2.2, 0.2, 3.6), '#1d120c')
    return [m]


def vulcao():
    """Ilha central do mapa Boca do Vulcão: ocupa até 2 × 2 casas. A lava é material "luz"."""
    m = Malha('vulcao')
    perfil = [(25, 0), (22.5, 1.6), (19, 5.5), (15, 11.5), (11, 18.5), (8.3, 25), (6.9, 27.6), (6.1, 28), (5.3, 26.8), (4.6, 24)]

    def encosta(a, q):
        """Ponto da encosta: `a` é o ângulo e `q` vai do pé (0) à boca (1). Gretas fundas descem da cratera e alargam no pé."""
        i = min(len(perfil) - 2, int(q * (len(perfil) - 1)))
        t = q * (len(perfil) - 1) - i
        raio, z = (perfil[i][k] * (1 - t) + perfil[i + 1][k] * t for k in (0, 1))
        d = Vector((math.cos(a), math.sin(a), 0))
        fora = max(0, 1 - q / 0.78)
        greta = abs(noise.noise(Vector((d.x * 2.6, d.y * 2.6, z * 0.035)))) * 2 - 0.45
        miudo = noise.noise(Vector((d.x * raio * 0.45, d.y * raio * 0.45, z * 0.4)))
        raio *= 1 + 0.2 * greta * min(1, fora * 2.2 + 0.1) + 0.05 * miudo
        return d * raio + Vector((0, 0, max(0, z + (0.9 * miudo + 0.8 * noise.noise(d * 3)) * min(1, q * 6) if q < 0.95 else z))), greta, miudo
    n, l = 64, 24
    linhas = [[encosta(2 * math.pi * j / n, i / (l - 1)) for j in range(n + 1)] for i in range(l)]

    def cor(i, j):
        q, (p, greta, miudo) = i / (l - 1), linhas[i][j]
        if p.z < 3.4 + miudo * 3: return '#7fa84c'
        if q > 0.84: return '#b0532c' if q > 0.9 else '#6b4c42'
        return ('#55403d', '#765f57', '#968072', '#b09a88')[max(0, min(3, int((greta + 0.45) * 3.2 + miudo * 1.6 + 0.6)))]
    relva = lambda i, j: cor(i, j) == '#7fa84c'
    cores = [rgb(cor(i, j)) for i in range(l) for j in range(n + 1)]
    m.grade([[x[0] for x in y] for y in linhas], cor, cores=cores, rep=(4, 1), fig=lambda i, j: 'palha' if relva(i, j) else 'lasca', fora=lambda c: Vector((0, 0, c.z - 6)) if math.hypot(c.x, c.y) > 6.2 else Vector((c.x * 3, c.y * 3, c.z - 1)), varia=0.12, liso=True)
    m.torno([(4.9, 25.2), (0, 25.8)], '#ff7a22', lados=12, mat='luz')
    for a0, comp in ((-1.25, 0.92), (-2.2, 0.55), (0.35, 0.68), (2.4, 0.75)):  # rios de lava que descem a encosta
        esq, dire = [], []
        for i in range(23):
            q = i / 22
            a = a0 + 0.13 * math.sin(i * 0.6)
            meia = (0.75 + 0.3 * math.sin(i * 1.1)) * (1 - 0.6 * q)
            k = 0.78 * (1 - q * comp)
            for lado, s in ((esq, -1), (dire, 1)):
                p = encosta(a + s * meia / 9 * (1 - 0.35 * q), k)[0]
                lado.append(p + Vector((p.x, p.y, 0)).normalized() * 0.35 + Vector((0, 0, 0.45)))
        m.grade([esq, [(x + y) / 2 + Vector((0, 0, 0.3)) for x, y in zip(esq, dire)], dire], lambda i, j: ('#ffb53a', '#ff7a22', '#f2521b')[min(2, j // 8)], mat='luz', fora=(0, 0, -20), liso=True)
    for i in range(9):
        a = i * 0.72
        m.pedra((math.cos(a) * 22, math.sin(a) * 22, 0.8), (2 + i % 3, 2, 1.8), '#8a7068', semente=i, corte=-0.8, detalhe=1, rugas=0.5)
    return [m]


def gelo(nome, picos, semente):
    """Iceberg: lascas facetadas, azuis embaixo e brancas no alto, sobre uma placa de gelo."""
    m = Malha(nome, semente=semente)
    for i, (x, y, r, h) in enumerate(picos):
        lados, acaso = 7, m.acaso
        pende = Vector((acaso.uniform(-0.2, 0.2), acaso.uniform(-0.2, 0.2), 0)) * h
        pts = []
        for z, k in ((0, 1.12), (0.12, 1), (0.5, 0.74), (0.82, 0.42), (1, 0.16)):
            linha = [Vector((x, y, h * z)) + pende * z + Vector((math.cos(a), math.sin(a), 0)) * r * k * acaso.uniform(0.84, 1.16) + Vector((0, 0, h * acaso.uniform(-0.07, 0.07) if z > 0.2 else 0))
                     for a in (2 * math.pi * j / lados + i for j in range(lados))]
            pts.append(linha + [linha[0]])
        ponta = sum(pts[-1][:lados], Vector()) / lados + Vector((0, 0, h * 0.06))
        pts.append([ponta] * (lados + 1))
        m.grade(pts, fig='gelo', cor=lambda l, j: ('#5fb4dc', '#8fd0ec', '#bfe6f7', '#f4fbff', '#ffffff')[l], fora=lambda c: Vector((x, y, 0)) + pende * (c.z / h) + Vector((0, 0, min(c.z, h * 0.8) * 0.8)), varia=0.08)
    m.pedra((0, 0, 0.5), (12, 10.5, 1.3), '#a9dcf2', semente=semente, rugas=0.35, topo='#ffffff', corte=-0.5)
    for i in range(4):
        a = i * 1.6 + semente
        m.pedra((math.cos(a) * 14, math.sin(a) * 12.5, 0.3), (1.9, 1.5, 0.8), '#bfe6f7', semente=i, topo='#ffffff', corte=-0.3, detalhe=1)
    return [m]


def destrocos():
    """Meio navio encalhado: costelas, quilha e mastro caído."""
    m = Malha('destrocos')
    m.tubo([(-11, 0, 0.6), (4, 0, 0.3), (10, 0, 2.5), (12.5, 0, 6)], [0.8, 0.8, 0.7, 0.45], ESCURA, lados=5)
    for i in range(7):
        x, k = -9 + i * 2.9, 1 - abs(i - 2.5) * 0.09
        for s in (-1, 1):
            h = (7 if (i * 3 + s) % 4 else 4) * k
            m.tubo([(x, 0, 0.5), (x, s * 2.9 * k, 1.1), (x, s * 4.5 * k, 3.4), (x, s * 4.3 * k, h)], [0.5, 0.48, 0.42, 0.26], MADEIRA[1], lados=5)
    for s in (-1, 1):
        for i in range(3): m.caixa((-4 + i * 1.6, s * (3.6 + i * 0.5), 1.5 + i * 1.3), (11 - i * 2.5, 0.28, 1.15), MADEIRA[i + (s > 0)], giro=(s * (0.9 - i * 0.35), 0, 0.02))
    m.tubo([(-2, -1, 1.2), (3, -6, 4), (6.5, -9.5, 5.6)], [0.6, 0.5, 0.3], ESCURA, lados=6)
    m.grade([[(1.5 + i * 0.9 + j * 1.3, -5 - i * 0.9 + j * 0.5 - 2, max(0.15, 3.2 - j * 1.1 + 0.3 * math.sin(i * 2 + j))) for j in range(5)] for i in range(5)], '#d9cfb6', mat='vela', uv=True)
    return [m]


def farol():
    m = Malha('farol')
    por_pedra(m, 0, (0, 0, 0.9), (6.9, 6.5, 2.7), 1, 3, corte=0); por_pedra(m, 1, (4.6, -2.6, 0.5), (2.6, 2.2, 1.9), 2, corte=0)
    for i in range(6):
        r0, r1 = 3.5 - i * 0.26, 3.5 - (i + 1) * 0.26
        m.torno([(r0, 2 + i * 3), (r1, 5 + i * 3)], '#d8402f' if i % 2 else '#fff6e6', lados=12, liso=True)
    m.torno([(1.9, 20), (3.1, 20.4), (3.1, 20.9), (1.6, 20.9)], FERRO, lados=12)
    m.torno([(1.5, 20.9), (1.5, 23.6), (0, 23.7)], '#ffe08a', lados=8, mat='luz', liso=False)
    m.torno([(2.3, 23.5), (1.2, 25), (0, 26.4)], '#d8402f', lados=12)
    for i in range(8):
        a = i * math.pi / 4
        m.tubo([(math.cos(a) * 2.95, math.sin(a) * 2.95, 20.9), (math.cos(a) * 2.95, math.sin(a) * 2.95, 22)], 0.1, FERRO, lados=4)
    m.tubo([(math.cos(i * math.pi / 8) * 2.95, math.sin(i * math.pi / 8) * 2.95, 22) for i in range(17)], 0.12, FERRO, lados=4)
    m.caixa((0, -3.4, 3.8), (1.7, 0.5, 3), ESCURA)
    return [m]


def ILHAS():
    return [*MATA(), forte(), cais(), mercado(), cabana(), farol(), vulcao(),
            gelo('iceberg_a', ((-1, 1, 5.5, 17), (4.6, -1.5, 3.8, 10), (-5.2, -2.5, 3.4, 7)), 2), gelo('iceberg_b', ((3, 1, 5, 11), (-4, 0.5, 4.6, 8), (0, -4, 3, 5)), 9), destrocos()]


# ------------------------------------------------------------------ peças

def bau():
    """Baú: 11 de largura em X, frente em -Y (glTF +Z). A tampa tem pivô na dobradiça e abre girando em X."""
    LARG, PROF, ALT = 11, 7, 5
    b = Malha('bau')
    for i in range(4):
        z = 0.65 + i * 1.25
        for s in (-1, 1):
            b.caixa((0, s * (PROF / 2 - 0.3), z), (LARG - 0.5, 0.6, 1.2), MADEIRA[(i + (s > 0)) % 3], varia=0.06)
            b.caixa((s * (LARG / 2 - 0.3), 0, z), (0.6, PROF - 0.6, 1.2), MADEIRA[(i + 1) % 3], varia=0.06)
    b.caixa((0, 0, 0.3), (LARG - 0.6, PROF - 0.6, 0.5), ESCURA)
    for x in (-LARG / 2 + 0.35, LARG / 2 - 0.35):
        for s in (-1, 1): b.caixa((x, s * (PROF / 2 - 0.3), ALT / 2), (1.1, 1.0, ALT + 0.15), OURO)
    for s in (-1, 1):
        b.caixa((0, s * (PROF / 2 - 0.02), ALT - 0.2), (LARG, 0.3, 0.55), OURO); b.caixa((0, s * (PROF / 2 - 0.02), 0.35), (LARG, 0.3, 0.55), OURO)
        b.tubo([(s * (LARG / 2), -1.3, 3.1), (s * (LARG / 2 + 0.8), -0.9, 2.4), (s * (LARG / 2 + 0.8), 0.9, 2.4), (s * (LARG / 2), 1.3, 3.1)], 0.22, FERRO, lados=5)
    b.caixa((0, -PROF / 2 - 0.1, 3.7), (2.2, 0.5, 2.3), OURO); b.caixa((0, -PROF / 2 - 0.36, 3.5), (0.5, 0.1, 1.0), '#1d120c')
    t = Malha('bau_tampa', origem=(0, PROF / 2, ALT))
    n = 8
    arco = lambda a, r: (math.cos(a) * r, ALT + math.sin(a) * r * 0.86)
    def faixa(x0, x1, r, cor, cheio=False):
        for i in range(n):
            y0, z0 = arco(math.pi * i / n, r); y1, z1 = arco(math.pi * (i + 1) / n, r)
            t.grade([[(x0, y0, z0), (x0, y1, z1)], [(x1, y0, z0), (x1, y1, z1)]], cor(i), fora=(0, 0, ALT), varia=0.05)
            if cheio:
                for x, s in ((x0, 1), (x1, -1)):
                    t._por([(x, 0, ALT), (x, y0, z0), (x, y1, z1)], [(0, 1, 2)], MADEIRA[1], fora=lambda c, x=x, s=s: Vector((x + s, c.y, c.z)))
                t.grade([[(x0 + 0.1, y0 * 0.93, ALT + (z0 - ALT) * 0.93), (x0 + 0.1, y1 * 0.93, ALT + (z1 - ALT) * 0.93)], [(x1 - 0.1, y0 * 0.93, ALT + (z0 - ALT) * 0.93), (x1 - 0.1, y1 * 0.93, ALT + (z1 - ALT) * 0.93)]],
                        '#a5322b', fora=lambda c: Vector((c.x, c.y * 2, ALT + (c.z - ALT) * 2)))
    R = PROF / 2
    faixa(-LARG / 2 + 0.2, LARG / 2 - 0.2, R - 0.12, lambda i: MADEIRA[i % 3], True)
    for x in (-LARG / 2 + 0.4, 0, LARG / 2 - 0.4):
        faixa(x - 0.6, x + 0.6, R + 0.14, lambda i: OURO)
        for s in (-1, 1):
            t.grade([[(x + s * 0.6, *arco(math.pi * i / n, R + 0.14)) for i in range(n + 1)], [(x + s * 0.6, *arco(math.pi * i / n, R - 0.2)) for i in range(n + 1)]], OURO, fora=lambda c, x=x: Vector((x, c.y, c.z)))
    t.caixa((0, -R - 0.12, ALT - 0.1), (1.7, 0.5, 1.5), '#ffd66b')
    return [b, t]


def moeda(m, p, giro=(0, 0, 0), r=0.85):
    g = Matrix.Translation(p) @ Matrix.Rotation(giro[2], 4, 'Z') @ Matrix.Rotation(giro[0], 4, 'X')
    m.torno([(0, -0.11), (r, -0.11), (r, 0.11), (r * 0.78, 0.11), (r * 0.74, 0.05), (0, 0.05)], [OURO, '#d99a22', '#ffd66b', OURO, '#f7c94f'], lados=10, m=g, liso=False)


def ouro():
    """Monte de ouro que enche o baú: cabe dentro dele quando somado à mesma origem."""
    m = Malha('ouro')
    m.pedra((0, 0, 3.0), (4.7, 2.7, 2.2), '#e0a22a', semente=4, rugas=0.25, topo='#ffd05a', corte=-2.2)
    for i in range(34):
        a, r = i * 2.4, (i / 34) ** 0.5
        x, y = math.cos(a) * r * 4.2, math.sin(a) * r * 2.3
        moeda(m, (x, y, 3.4 + 1.9 * (1 - r * r)), (0.9 * math.sin(i * 1.7), 0, i * 1.3), 0.8)
    for p, c in (((-2, -1, 5), '#e5384f'), ((2.1, -0.6, 5), '#35b0e6'), ((0.4, -1.7, 4.5), '#3fcf7f')):
        m.torno([(0, -0.8), (0.75, 0), (0.5, 0.45), (0, 0.45)], c, lados=6, m=Matrix.Translation(p) @ Matrix.Rotation(0.5, 4, 'X'), liso=False)
    for i in range(9):  # colar de pérolas
        m.pedra((2.6 + math.cos(i * 0.5) * 1.5, -2.2 + math.sin(i * 0.5) * 0.9, 4.1), (0.3,) * 3, '#fff8ea', rugas=0, detalhe=1, liso=True)
    return [m]


def xis():
    m = Malha('x_marca')
    for g, z in ((math.pi / 4, 0.35), (-math.pi / 4, 0.55)):
        m.caixa((0, 0, z), (13, 3.0, 0.5), '#fff3d6', giro=(0, 0, g), chanfro=0.04)
        m.caixa((0, 0, z + 0.35), (12, 2.0, 0.4), '#d8281f', giro=(0, 0, g), chanfro=0.08)
    return [m]


def bala():
    m = Malha('bala'); m.pedra((0, 0, 1.1), (1.1,) * 3, FERRO, rugas=0, detalhe=2, liso=True); return [m]


def barril():
    m = Malha('barril'); por_barril(m, em(k=2.4)); return [m]


def rum():
    m = Malha('rum')
    m.torno([(0, 0), (1.7, 0), (1.9, 0.4), (1.9, 4.2), (1.5, 5.2), (0.65, 6), (0.62, 7.6), (0.85, 7.7), (0.85, 8.1), (0.6, 8.1)], '#2f7d52', lados=12)
    m.torno([(1.96, 1.2), (1.96, 3.7)], ['#fff0cf'], lados=12); m.torno([(1.99, 2.1), (1.99, 2.8)], ['#d8402f'], lados=12)
    m.torno([(0.6, 7.9), (0.66, 9), (0, 9.1)], '#c89a62', lados=8)
    return [m]


def madeira():
    m = Malha('madeira')
    for i, (y, z) in enumerate(((-2.5, 1.2), (0, 1.2), (2.5, 1.2), (-1.25, 3.35), (1.25, 3.35), (0, 5.5))):
        g = Matrix.Translation((-5 + 0.4 * (i % 3), y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
        m.torno([(0, 0), (0.75, 0), (1.22, 0.02), (1.25, 9.8), (0.75, 9.82), (0, 9.82)], ['#f0cf94', '#d9ac66', MADEIRA[i % 3], '#d9ac66', '#f0cf94'], lados=9, m=g, liso=False, varia=0.05)
    for x in (-2.4, 2.2):
        m.tubo([(x, -3.9, 0.9), (x, -3.5, 2.3), (x, -1.3, 6.1), (x, 0, 6.95), (x, 1.3, 6.1), (x, 3.5, 2.3), (x, 3.9, 0.9)], 0.24, CORDA, lados=5)
    return [m]


def ferro():
    m = Malha('ferro')
    for i, (x, y, z, g) in enumerate(((0, -2.1, 0, 0), (0, 0.2, 0, 0), (0, 2.5, 0, 0), (-1.7, 0.2, 1.75, math.pi / 2), (1.3, 0.2, 1.75, math.pi / 2), (0, 0.2, 3.5, 0.15))):
        m.caixa((x, y, z + 0.85), (7.4, 2.1, 1.65), ('#8494a3', '#74838f', '#93a4b2')[i % 3], giro=(0, 0, g), chanfro=0.2)
    return [m]


def ancora():
    m = Malha('ancora')
    m.tubo([(0, 0, 1), (0, 0, 10)], 0.62, FERRO, lados=7)
    m.tubo([(1.25 * math.cos(i * math.pi / 6), 0, 11.1 + 1.25 * math.sin(i * math.pi / 6)) for i in range(13)], 0.36, FERRO, lados=6)
    m.tubo([(-3.2, 0, 8.6), (3.2, 0, 8.6)], 0.5, ESCURA, lados=6)
    m.tubo([(5 * math.sin(a), 0, 5.6 - 5 * math.cos(a)) for a in (-1.35 + 2.7 * i / 12 for i in range(13))], [0.3 + 0.45 * math.sin(math.pi * i / 12) for i in range(13)], FERRO, lados=6)
    for s in (-1, 1): m.caixa((s * 4.7, 0, 5.2), (1.9, 1.3, 1.9), FERRO, giro=(0, s * 0.5, 0), chanfro=0.7)
    return [m]


def osso_caveira():
    m = Malha('caveira')
    caveira(m, em(0, 0, 0, -math.pi / 2, 3))
    for g in (0.5, -0.5):
        d = Vector((math.cos(g) * 5.4, 0, math.sin(g) * 3.4))
        c = Vector((0, 1.6, 3))
        m.tubo([c - d, c + d], 0.62, '#f3e7c9', lados=6)
        for s in (-1, 1):
            for z in (-0.6, 0.6): m.pedra(c + d * s + Vector((0.2 * s, 0, z)), (0.9,) * 3, '#fff6df', rugas=0, detalhe=1, liso=True)
    return [m]


def cranio():
    """Caveira das placas do mapa: olha para cima e para a frente, para contar de qualquer ângulo."""
    m = Malha('cranio')
    caveira(m, Matrix.Rotation(-0.75, 4, 'X') @ em(0, 0, -3.7, -math.pi / 2, 3))
    return [m]


def placa():
    """Tábuas da placa das caveiras, com 10 de comprido: a cena estica em X."""
    m = Malha('placa')
    for i in range(3): m.caixa((0, -4 + i * 4, 1.5), (10, 3.9, 3), ('#a8432f', '#93382a', '#a03e2c')[i], varia=0.05, fig='tabua')
    return [m]


def cerca():
    """Barreira: três estacas apontadas, duas travessas e as amarras de corda."""
    m = Malha('cerca')
    for i in range(3):
        x, h, t = -14 + i * 14, 8.4 + 1.6 * (i % 2), (i - 1) * 0.07
        m.torno([(1.8, -1), (1.55, h - 2), (0, h)], '#8f6a42', lados=7, m=Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(t, 4, 'Y'))
        for z in (3.2, 6.6): m.tubo([(x + 1.9 * math.cos(a), 1.9 * math.sin(a), z + 0.5 * math.cos(a)) for a in (q * math.pi / 4 for q in range(9))], 0.34, '#c9a066', lados=4, tampa=False)
    for z in (3.2, 6.6): m.caixa((0, -1.5, z), (32, 0.9, 1.9), '#c08a4e', giro=(0, 0.03 * (z - 5), 0))
    return [m]


def PECAS():
    return [cranio(), placa(), cerca(), bau(), ouro(), xis(), bala(), barril(), rum(), madeira(), ferro(), ancora(), osso_caveira()]
