"""Cenário da vista 3D livre: o que fica em volta do tabuleiro. 1 casa = 40; água ou mesa em Z = 0.

Frente para -Y (glTF +Z), o lado de quem olha o mapa. O norte do mapa é +Y (glTF -Z).
"""
import math

from mathutils import Matrix, Vector, noise

import navio
from malha import Malha, rgb
from pecas import CORDA, ESCURA, FERRO, MADEIRA, OURO, ROCHA, TABUA, bau, caveira, em, moeda, palmeira_a, palmeira_b

OURO2, LATAO, ESPUMA = '#b9801f', '#d8a23a', '#f2fbff'
PI = math.pi


def espuma(m, r, semente=1, larg=0.22, n=22, x=0, y=0, achata=1.0):
    """Anel irregular de espuma rente à água."""
    dentro, fora = [], []
    for i in range(n + 1):
        a = 2 * PI * (i % n) / n
        k = noise.noise(Vector((math.cos(a) * 1.7, math.sin(a) * 1.7, semente * 5.3)))
        d = Vector((math.cos(a), math.sin(a) * achata, 0)) * r
        dentro.append(Vector((x, y, 0.25)) + d * (1 - larg * 0.7 + 0.15 * k))
        fora.append(Vector((x, y, 0.12)) + d * (1 + larg * (0.5 + 1.1 * k + (0.35 if i % 2 else 0))))
    m.grade([dentro, fora], ESPUMA, fora=(x, y, -99))


# ------------------------------------------------------------------ rosa dos ventos

def raio(m, a, comp, larg, z, alto, claro, escuro):
    """Ponta de estrela em duas metades, clara e escura, com aresta no meio."""
    d, l = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
    c, ponta = Vector((0, 0, z + alto)), d * comp + Vector((0, 0, z + 0.25))
    for s, cor in ((1, claro), (-1, escuro)):
        lado = d * larg * 1.05 + l * s * larg + Vector((0, 0, z + 0.1))
        m._por([c, ponta, lado], [(0, 1, 2)], cor, fora=(0, 0, -99))


def letra(m, tracos, x, y, k, z, cor):
    for (x0, y0), (x1, y1) in tracos:
        a, b = Vector((x + x0 * k, y + y0 * k, 0)), Vector((x + x1 * k, y + y1 * k, 0))
        m.caixa(((a.x + b.x) / 2, (a.y + b.y) / 2, z), ((b - a).length + 0.28 * k, 0.3 * k, 0.7), cor, giro=(0, 0, math.atan2(b.y - a.y, b.x - a.x)))


LETRAS = {
    'N': [((-.5, -.7), (-.5, .7)), ((-.5, .7), (.5, -.7)), ((.5, -.7), (.5, .7))],
    'S': [((.5, .7), (-.5, .7)), ((-.5, .7), (-.5, 0)), ((-.5, 0), (.5, 0)), ((.5, 0), (.5, -.7)), ((.5, -.7), (-.5, -.7))],
    'L': [((-.4, .7), (-.4, -.7)), ((-.4, -.7), (.5, -.7))],
    'O': [((-.5, -.7), (-.5, .7)), ((-.5, .7), (.5, .7)), ((.5, .7), (.5, -.7)), ((.5, -.7), (-.5, -.7))],
}


def rosa_ventos():
    m = Malha('rosa_ventos')
    m.torno([(60, 0), (60, 1.5), (58.6, 2.5), (55.6, 2.5), (55, 1.6), (41.5, 1.6), (41, 2.2), (39.4, 2.2), (39, 1.5), (0, 1.5)],
            [ESCURA, OURO, OURO, OURO2, '#6b3f1e', OURO2, OURO, OURO2, '#f0dfb4'], lados=48, liso=False)
    for i in range(64):  # graus
        a, grande = 2 * PI * i / 64, i % 4 == 0
        if i % 16 == 0: continue
        r = 53.2 if not grande else 52
        m.caixa((math.cos(a) * r, math.sin(a) * r, 1.8), (2.6 if not grande else 5, 0.5 if not grande else 1, 0.5), OURO, giro=(0, 0, a))
    for i in range(16):
        if i % 2: raio(m, PI * i / 8, 25, 3.2, 1.5, 0.7, OURO, '#7c4822')
    for i in range(4): raio(m, PI / 4 + PI * i / 2, 32, 5.2, 1.55, 1.1, '#3f8f9e', '#1c4a5c')
    for i in range(4): raio(m, PI * i / 2, 39 if i != 1 else 45, 6.6, 1.6, 1.5, '#e4563f' if i == 1 else OURO, '#8c2018' if i == 1 else '#6b3f1e')
    for nome, x, y, k in (('N', 0, 50, 6), ('S', 0, -48.3, 4.4), ('L', 48.3, 0, 4.4), ('O', -48.3, 0, 4.4)):
        letra(m, LETRAS[nome], x, y, k, 2.0, '#ffe7a0' if nome != 'N' else '#ff7a5c')
    g = Malha('rosa_agulha', origem=(0, 0, 2.9))
    for s, a, b in ((1, '#ff5a45', '#a8251b'), (-1, '#f4f7f8', '#8d9aa3')):
        raio(g, s * PI / 2, 31, 2.9, 2.9, 0.75, a, b)
        raio(g, s * PI / 2, 31, 2.9, 2.55, 0.1, b, b)
    g.torno([(3.6, 2.7), (3.6, 3.5), (2.4, 3.9), (0, 4.0)], [OURO2, OURO, '#ffe08a'], lados=14)
    return [m, g]


# ------------------------------------------------------------------ mar

def tentaculo(nome, curva, grosso, semente):
    m = Malha(nome, semente=semente)
    lados, n = 9, len(curva) - 1
    raios = [grosso * (1 - i / n) ** 0.8 + 0.35 for i in range(n + 1)]
    # no plano XZ, as faces 5 a 7 do tubo ficam do lado de dentro da curva
    def cor(i):
        j = i % lados
        return '#ffc9ae' if j in (5, 6, 7) else '#cf5f78' if j in (4, 8) else '#a83556'
    m.tubo(curva, raios, cor, lados=lados, fig='pele')
    for i in range(2, n - 1):
        d = (curva[i + 1] - curva[i - 1]).normalized()
        dentro = d.cross(Vector((0, 1, 0)))  # o ventre, virado para dentro do gancho
        for s in (-1, 1):
            o = (dentro * 0.9 + Vector((0, s * 0.42, 0))).normalized()
            r = raios[i] * 0.34
            g = Matrix.Translation(curva[i] + o * raios[i] * 0.93) @ o.to_track_quat('Z', 'Y').to_matrix().to_4x4()
            m.torno([(r, 0), (r * 1.05, r * 0.45), (r * 0.6, r * 0.5), (0, r * 0.15)], ['#f7cdb4', '#ffe3d0', '#b0596a'], lados=7, m=g)
    espuma(m, grosso * 1.55, semente, 0.35)
    for i in range(7):  # respingos
        a = i * 0.9 + semente
        m.pedra((math.cos(a) * grosso * 1.6, math.sin(a) * grosso * 1.6, 0.8 + (i % 3) * 0.9), (0.7, 0.7, 0.9), ESPUMA, rugas=0, detalhe=1, liso=True)
    return m


def gancho(alto, recuo, r, voltas, n=10, k=15):
    """Sobe com uma curva em S e termina enrolado para -X."""
    sobe = [Vector((recuo * math.sin(PI * i / n) * 0.9 + recuo * 0.35 * i / n, 0, -3 + (alto - r + 3) * i / n)) for i in range(n + 1)]
    c = sobe[-1] + Vector((-r, 0, 0))
    rolo = []
    for i in range(1, k + 1):
        a, q = voltas * 2 * PI * i / k, r * (1 - 0.72 * i / k)
        rolo.append(c + Vector((math.cos(a) * q, 0, math.sin(a) * q)))
    return sobe + rolo


def krakens():
    a = tentaculo('kraken_tentaculo_a', gancho(42, 7, 8.5, 1.15), 5.6, 2)
    b = tentaculo('kraken_tentaculo_b', gancho(31, -6, 6, 0.8), 4.6, 5)
    return [[a], [b]]


def rocha_caveira():
    """Ilhota em forma de caveira. Os olhos têm uma brasa no fundo (material "luz")."""
    m = Malha('rocha_caveira', semente=9)
    c, t = Vector((0, 2, 41)), Vector((33, 31, 27))
    nu, nv = 40, 24
    olhos = [Vector((s * 0.43, -0.9, -0.08)).normalized() for s in (-1, 1)]
    nariz = Vector((0, -0.88, -0.46)).normalized()
    fundo = lambda d, alvo, r: max(0, min(1, (r - d.angle(alvo)) / (r * 0.45)))
    pts, tom = [], []
    for i in range(nv + 1):
        linha, tl = [], []
        f = PI * i / nv
        for j in range(nu + 1):
            a = 2 * PI * (j % nu) / nu + PI / nu
            d = Vector((math.sin(f) * math.cos(a), math.sin(f) * math.sin(a), math.cos(f)))
            furo = max(max(fundo(d, o, 0.42) for o in olhos), fundo(d, nariz, 0.21) * 0.7)
            sobr = math.exp(-((d.z - 0.33) / 0.1) ** 2) * max(0, -d.y) * 0.13  # sobrancelha
            maca = sum(math.exp(-(d.angle(Vector((s * 0.72, -0.55, -0.5)).normalized()) / 0.26) ** 2) for s in (-1, 1)) * 0.14
            k = 1 + 0.16 * noise.noise(d * 2.1) + 0.07 * noise.noise(d * 6) + sobr + maca - 0.46 * furo
            if d.z < -0.45: k *= 1 - 0.3 * min(1, (-0.45 - d.z) * 2.2) * (1 if d.y > -0.3 else 0.5)
            linha.append(c + Vector((d.x * t.x, d.y * t.y, d.z * t.z)) * k)
            tl.append((furo, d.z))
        pts.append(linha); tom.append(tl)
    def cor(i, j):
        furo, z = tom[i][j]
        if furo > 0.45: return '#2c2622'
        if z > 0.9: return '#7fae52'
        return '#c9bfae' if z > -0.1 else '#a89d8c'
    cores = [tuple(x * (1 - 0.75 * tom[i][j][0]) for x in rgb(cor(i, j))) for i in range(nv + 1) for j in range(nu + 1)]
    m.grade(pts, cor, cores=cores, rep=(4, 2), fig=lambda i, j: 'palha' if tom[i][j][1] > 0.9 else 'lasca', fora=c, liso=True)
    for o in olhos:
        p = c + Vector((o.x * t.x, o.y * t.y, o.z * t.z)) * 0.6
        m.pedra(p, (4.4, 2.4, 4.4), '#ffb04a', rugas=0.2, detalhe=1, mat='luz')
    for i in range(8):  # dentes de cima
        a = (i - 3.5) * 0.27
        alto = 11 - abs(i - 3.5) * 0.9 - (3 if i == 2 else 0)
        m.caixa((math.sin(a) * 21, 1.5 - math.cos(a) * 23, 19.5 - alto / 2), (5.2, 4.6, alto), ('#cfc6b2', '#bfb5a0')[i % 2], giro=(0.06, 0, a), chanfro=-0.12, varia=0.08)
    olha = Matrix.Translation((0, 6, 14)) @ Matrix.Rotation(-0.45, 4, 'X') @ Matrix.Translation((0, -6, -18))
    m.v = [olha @ v for v in m.v]  # o rosto se inclina para cima, para quem olha o mapa do alto
    m.pedra((0, 12, 9), (25, 21, 15), '#8f8678', semente=6, rugas=0.3, detalhe=2)  # nuca e pescoço
    for i in range(7):  # mandíbula meio afundada
        a = (i - 3) * 0.33
        m.caixa((math.sin(a) * 24, 1 - math.cos(a) * 27, 2.2), (6.6, 5.4, 6 - (i % 2) * 1.4), '#a89f8d', giro=(-0.1, 0, a), chanfro=0.2, varia=0.08)
    for i in range(13):  # pedras da margem
        a = i * 2 * PI / 13 + 0.2
        r = 34 + 4.5 * (i % 3)
        if -2.3 < a - 2 * PI * (a > PI) < -0.85: r += 5
        m.pedra((math.cos(a) * r, math.sin(a) * r * 0.86, 1.2), (6 + i % 4, 5 + i % 3, 4.5 + (i * 7) % 6), ROCHA, semente=i, rugas=0.5, topo='#a59c8e' if i % 3 else '#6ea04f', corte=-1.2, detalhe=1)
    for p, g in ((palmeira_a, em(8, 24, 54, 0.4, 0.8)), (palmeira_b, em(-33, 19, 3, 2.6, 1.3))): m.juntar(p()[0], g)
    espuma(m, 45, 3, 0.1, 40, achata=0.88)
    return [m]


def navio_fantasma():
    """O galeão do jogo, adernado e com a popa debaixo d'água. Velas rasgadas em material "vela"."""
    m = Malha('navio_fantasma', semente=12)
    k = 80 / 36.5
    g = Matrix.Translation((-1, 0, -4.5)) @ Matrix.Rotation(0.36, 4, 'X') @ Matrix.Rotation(-0.3, 4, 'Y') @ Matrix.Scale(k, 4)
    m.juntar(navio.casco(1), g, tinge=('#50645f', 0.62))
    for i, (t, v, s) in enumerate(((0.55, 0.62, -1), (0.72, 0.72, -1), (0.4, 0.75, -1), (0.6, 0.7, 1))):
        p = navio.ponto(t, v, s, 0.18)
        m.caixa(p, (3, 0.2, 1.9), '#0a0f0f', giro=(0, 0.3 * i, 0), m=g)
        for q in range(5):
            a = q * 1.26
            m.caixa(p + Vector((math.cos(a) * 1.5, s * 0.12, math.sin(a) * 1.0)), (1.6, 0.2, 0.35), '#8b958a', giro=(0, a + 0.7, 0.2 * s), chanfro=0.5, m=g)
    b = navio.CONVES
    m.tubo([g @ Vector(p) for p in ((4.6, 0, b), (4.6, 0, b + 10), (4.5, 0, b + 17.5))], [1.15, 1.0, 0.8], '#3c4541', lados=7)
    for i in range(4):  # lascas no topo do mastro quebrado
        a = i * 1.6
        m.tubo([g @ Vector((4.5 + math.cos(a) * 0.2, math.sin(a) * 0.2, b + 17)), g @ Vector((4.5 + math.cos(a) * 0.5, math.sin(a) * 0.5, b + 19 + i % 2))], [0.4, 0.05], '#a9ad98', lados=4)
    m.tubo([g @ Vector(p) for p in ((4.5, 0.4, b + 16.5), (0, 5, b + 9), (-3.5, 9.5, b + 1))], [0.8, 0.65, 0.4], '#3c4541', lados=6)
    m.tubo([g @ Vector(p) for p in ((-5, 0, b), (-5.2, 0, b + 9.5))], [1.0, 0.8], '#3c4541', lados=7)
    def trapo(topo, larg, alt, giro, semente):
        d, l = Vector((math.cos(giro), math.sin(giro), 0)), Vector((-math.sin(giro), math.cos(giro), 0))
        nx, ny = 12, 8
        vs = [g @ (Vector(topo) + l * (j / nx - 0.5) * larg * (1 + 0.12 * i / ny) + d * 1.5 * math.sin(PI * i / ny * 0.9) * (1 - (2 * j / nx - 1) ** 2)
                   - Vector((0, 0, alt * i / ny * (1 + 0.1 * math.sin(j * 2.3 + semente))))) for i in range(ny + 1) for j in range(nx + 1)]
        fs = []
        for j in range(nx):
            fim = ny - 1 - int(4.5 * abs(noise.noise(Vector((j * 0.83, semente, 1)))) * 2)
            for i in range(max(2, fim)):
                if noise.noise(Vector((i * 0.7, j * 0.7, semente * 3))) > 0.24 and i: continue
                q = i * (nx + 1) + j
                fs.append((q, q + 1, q + nx + 2, q + nx + 1) if i < fim - 1 else ((q, q + 1, q + nx + 1) if j % 2 else (q, q + 1, q + nx + 2)))
        m._por(vs, fs, '#a9b8a8', mat='vela', uvs=[(j / nx, 1 - i / ny) for i in range(ny + 1) for j in range(nx + 1)], liso=True)
        m.tubo([g @ (Vector(topo) - l * (larg / 2 + 1)), g @ (Vector(topo) + l * (larg / 2 + 1))], 0.5, '#3c4541', lados=5)
    trapo((5.2, 0, b + 15), 11, 10, -0.6, 1)
    trapo((-4.5, 0, b + 8.6), 8.5, 6.5, -0.5, 4)
    for i in range(9):  # algas penduradas na borda
        t, s = 0.18 + i * 0.08, -1 if i % 3 else 1
        p = navio.ponto(t, 1, s, 0.3)
        m.tubo([g @ p, g @ (p + Vector((0.1, s * 0.25, -1.4))), g @ (p + Vector((-0.1, s * 0.15, -2.4 - i % 3)))], [0.45, 0.35, 0.06], '#3e7a55', lados=4)
    m.cortar(-3)  # o que fica no fundo não aparece
    espuma(m, 33, 8, 0.12, 34, x=-1, achata=0.5)
    return [m]


def recife(nome, pedras, semente, r, achata):
    m = Malha(nome, semente=semente)
    for i, (x, y, a, h) in enumerate(pedras):
        m.pedra((x, y, h * 0.15), (a, a * 0.8, h), '#8a9098', semente=semente + i * 3, rugas=0.6, topo='#6a6f74', corte=-h * 0.15, varia=0.12)
        espuma(m, a * 1.12, semente + i, 0.28, 16, x, y, 0.85)
    for i in range(7):
        q = i * 0.9 + semente
        m.pedra((math.cos(q) * r, math.sin(q) * r * achata, 0), (1.6 + i % 3, 1.5, 1.6), '#7a8087', semente=i, corte=0, detalhe=1, topo='#7d9a72' if i % 2 else None)
    return [m]


# ------------------------------------------------------------------ bichos e achados

def gaivota():
    """Voa para +X. As asas têm pivô no ombro e batem girando em X."""
    m = Malha('gaivota')
    m.tubo([(-1.75, 0, 0.05), (-1.1, 0, 0), (0, 0, -0.05), (0.9, 0, 0.1), (1.5, 0, 0.32)], [0.16, 0.42, 0.62, 0.48, 0.3], '#ffffff', lados=8)
    m.pedra((1.72, 0, 0.45), (0.46, 0.37, 0.37), '#ffffff', rugas=0, detalhe=2, liso=True)
    m.torno([(0.17, 0), (0.13, 0.4), (0, 0.72)], ['#ffb52e', '#e8742a'], lados=6, m=Matrix.Translation((2.08, 0, 0.4)) @ Matrix.Rotation(PI / 2 + 0.15, 4, 'Y'))
    for s in (-1, 1): m.pedra((1.9, s * 0.3, 0.55), (0.08,) * 3, '#15181b', rugas=0, detalhe=1)
    for dz, f in ((0.05, -9), (-0.03, 9)):
        m._por([(-1.5, -0.2, dz), (-1.5, 0.2, dz), (-2.75, 0.62, dz), (-2.55, 0, dz), (-2.75, -0.62, dz)], [(0, 1, 2, 3), (0, 3, 4)], '#f1f4f5', fora=(-2, 0, f))
    asas = []
    for nome, s in (('asa_e', 1), ('asa_d', -1)):
        a = Malha(nome, origem=(0.25, s * 0.35, 0.2))
        perfil = [(0.35, 0.95, -0.85, 0.2), (1.3, 1.05, -0.7, 0.62), (2.2, 0.95, -0.45, 0.72), (3.1, 0.55, -0.5, 0.55), (4.0, -0.35, -0.6, 0.25)]
        for dz, f in ((0.06, -50), (-0.06, 50)):
            a.grade([[(x0, s * y, z + dz * (1 - y / 5)), ((x0 + x1) / 2, s * y, z + 0.08 + dz), (x1, s * y, z)] for y, x0, x1, z in perfil],
                    lambda i, j: '#2b3138' if i == 3 else ('#ccd6dc' if i == 2 or j else '#e8eef1'), fora=lambda c, f=f: c + Vector((0, 0, f)))
        asas.append(a)
    return [m, *asas]


def barbatana():
    """Corta a água para +X."""
    m = Malha('barbatana')
    cortes = [(0, -2.6, 2.7, 0.55), (1.6, -2.1, 1.75, 0.46), (3.3, -2.0, 0.6, 0.34), (4.8, -2.3, -0.85, 0.2), (6, -2.9, -2.4, 0.05)]
    for s in (-1, 1):
        m.grade([[(x0, 0, z), (x0 + (x1 - x0) * 0.45, s * e, z), (x0 + (x1 - x0) * 0.8, s * e * 0.8, z), (x1, 0, z)] for z, x0, x1, e in cortes],
                lambda i, j: '#6d8296' if j else '#566a7d', fora=lambda c: Vector((c.x, 0, c.z)), liso=True)
    espuma(m, 2.9, 4, 0.3, 16, achata=0.42)
    for s in (-1, 1):  # esteira em V
        m.grade([[(-2.2, s * 0.5, 0.2), (-5, s * 1.7, 0.15), (-8, s * 3, 0.12)], [(-2.6, s * 0.15, 0.2), (-5.4, s * 1.1, 0.15), (-8.6, s * 2.7, 0.12)]], ESPUMA, fora=(-4, 0, -50))
    return [m]


def bote():
    m = Malha('bote', semente=6)
    L, n = 16, 14
    def p(t, v, s, dentro=0):
        w = 3.1 * (1 - max(0, abs(t - 0.42) * (1.93 if t > 0.42 else 1.72) - 0.12) ** 2.4)
        z = -0.9 + 0.6 * abs(2 * t - 1) ** 3 + (2.9 + 1.2 * (2 * t - 1) ** 2) * v
        return Vector(((t - 0.5) * (L - dentro * 2) * (0.9 + 0.1 * v), s * max(0, w * v ** 0.45 - dentro), z + dentro * 0.6 * (1 - v)))
    ts = [i / n for i in range(n + 1)]
    for s in (-1, 1):
        for k in range(4):
            m.grade([[p(t, (k + 1) / 4, s) + Vector((0, s * 0.02, 0)) for t in ts], [p(t, k / 4, s) + Vector((0, s * (0.12 if k else 0), 0)) for t in ts]],
                    lambda i, j, k=k: '#2f7f8c' if k == 3 else MADEIRA[(k * 2 + j // 4) % 4], fora=lambda c: Vector((c.x * 0.8, 0, 3)))
        m.grade([[p(t, v, s, 0.22) for t in ts] for v in (1, 0.5, 0.02)], lambda i, j: TABUA[(i + j // 5) % 4], fora=lambda c: Vector((c.x * 1.3, c.y * 4, c.z - 3)))
        m.tubo([p(t, 1, s) for t in ts], 0.2, ESCURA, lados=5)
        m.tubo([(1.2, s * 2.6, 2.3), (0, s * 5.2, 1.2), (-1.3, s * 7.9, 0.1)], 0.15, TABUA[0], lados=5)  # remo na água
        m.caixa((-1.65, s * 8.6, -0.1), (0.5, 2.2, 0.85), TABUA[2], giro=(-s * 0.4, 0, s * 0.16))
        m.tubo([(1.2, s * 2.6, 2.3), (1.9, s * 1.0, 2.9)], 0.15, TABUA[0], lados=5)
    for d in (0, 0.22):  # espelho de popa, por fora e por dentro
        m.grade([[p(0, v, s, d) for s in (-1, 1)] for v in (1, 0.66, 0.33, 0)], lambda i, j, d=d: TABUA[i % 4] if d else ('#2f7f8c', *MADEIRA)[i], fora=lambda c, d=d: Vector((c.x + (-1 if d else 1), 0, c.z)))
    m.tubo([p(0, 1, -1), p(0, 1, 1)], 0.2, ESCURA, lados=5)
    m.caixa((-0.8, 0, -0.1), (9, 2.2, 0.2), TABUA[1])
    for x, w in ((1.9, 5.3), (4.6, 3.6)): m.caixa((x, 0, 1.45), (1.2, w, 0.25), TABUA[2])
    for b in bau(): m.juntar(b, em(-3.2, 0, 0.5, PI / 2, 0.37))
    espuma(m, 8.2, 5, 0.12, 26, achata=0.43)
    return [m]


def por_barril_deitado(m, g):
    m.torno([(0, 0), (1.5, 0), (1.95, 1.0), (2.02, 1.2), (2.25, 2.6), (2.02, 4.0), (1.95, 4.2), (1.5, 5.2), (1.25, 5.2), (1.25, 5.0), (0, 5.0)],
            [ESCURA, '#a0642f', FERRO, '#b0733a', '#a0642f', FERRO, '#b0733a', FERRO, ESCURA, '#c48b4e'], lados=12, m=g)


def boia_barril():
    m = Malha('boia_barril')
    g = Matrix.Translation((0.5, 0, -0.9)) @ Matrix.Rotation(0.3, 4, 'Y') @ Matrix.Scale(1.05, 4)
    por_barril_deitado(m, g)
    m.tubo([g @ Vector((2.35 * math.cos(a), 2.35 * math.sin(a), 2.9 + 0.3 * math.sin(a * 2))) for a in (i * PI / 8 for i in range(17))], 0.2, CORDA, lados=5, tampa=False)
    m.tubo([g @ Vector((2.3, 0.3, 2.8)), Vector((3.8, 1.2, 0.5)), Vector((5.2, 0.6, 0.15)), Vector((6.2, 1.6, 0.1))], 0.18, CORDA, lados=4)
    espuma(m, 2.55, 7, 0.3, 18, x=0.8)
    for v in m.v: v.z = min(v.z, 6)
    return [m]


def garrafa():
    """Garrafa com mensagem, inclinada na água."""
    m = Malha('garrafa')
    g = Matrix.Translation((0.9, 0, -0.7)) @ Matrix.Rotation(-0.55, 4, 'Y')
    m.torno([(0, 0), (1.05, 0), (1.2, 0.25), (1.2, 2.7), (0.95, 3.4), (0.45, 3.95), (0.43, 4.7), (0.58, 4.75), (0.58, 5.05), (0.34, 5.05)], ['#4f9f7f', '#4f9f7f', '#63b794', '#4f9f7f', '#7fd0ad'], lados=12, m=g)
    m.torno([(0.33, 4.6), (0.36, 5.5), (0, 5.55)], '#fff0cf', lados=8, m=g)  # bilhete enrolado no gargalo
    m.torno([(1.23, 0.9), (1.23, 2.2)], '#fff0cf', lados=12, m=g)
    m.torno([(0.4, 5.1), (0.4, 5.25)], '#d8402f', lados=8, m=g)
    espuma(m, 1.9, 2, 0.3, 14, x=0.2)
    return [m]


# ------------------------------------------------------------------ moldura e mesa

def corda(m, a, b, r, passo=1.6):
    """Corda torcida: gomos inclinados em sequência."""
    a, b = Vector(a), Vector(b)
    d = b - a
    n = max(2, round(d.length / passo))
    giro = d.to_track_quat('X', 'Z').to_matrix().to_4x4()
    for i in range(n):
        g = Matrix.Translation(a + d * (i + 0.5) / n) @ giro @ Matrix.Rotation(0.5, 4, 'Z')
        m.torno([(r * 0.55, -0.62 * d.length / n), (r, 0), (r * 0.55, 0.62 * d.length / n)], ('#c9a066', '#b58a50')[i % 2], lados=6, m=g @ Matrix.Rotation(PI / 2, 4, 'Y'))


def moldura_trecho():
    """Trecho do lado norte: corre em X, com o lado de dentro (baixo) virado para -Y. Emenda com ele mesmo."""
    m = Malha('moldura_trecho')
    perfil = [(-9, 0), (-9, 3.2), (-7.6, 4.2), (-5.6, 4.2), (-4.9, 5.2), (1.5, 7.2), (2.2, 8.4), (3.6, 10), (7.2, 10), (8.6, 9), (9, 7.5), (9, 0)]
    cores = [ESCURA, OURO, OURO2, ESCURA, '#8a5228', OURO2, '#6d3f1d', '#7c4822', '#6d3f1d', OURO2, ESCURA]
    xs = [-20, -10, 0, 10, 20]
    for (a, b), cor in zip(zip(perfil, perfil[1:]), cores):
        m.grade([[(x, *a) for x in xs], [(x, *b) for x in xs]], cor, fora=lambda c: Vector((c.x, 0, 2.5)), varia=0.05)
    for i in range(4):  # ondas entalhadas
        x = -15 + i * 10
        z = lambda y: 5.2 + (y + 4.9) * 2 / 6.4 + 0.15
        voluta = [(-4.6, -3.9)] + [(0.3 + math.cos(a) * r, -1.6 + math.sin(a) * r) for a, r in ((-2.2 + 5.6 * q / 10, 2.5 - 1.9 * q / 10) for q in range(11))]
        m.tubo([(x + px, py, z(py)) for px, py in voluta], [0.35] + [0.6 - 0.035 * q for q in range(11)], OURO, lados=5)
    for i in range(8):  # cravos
        m.pedra((-17.5 + i * 5, 5.4, 10), (0.9, 0.9, 0.55), LATAO, rugas=0, detalhe=1, liso=True, corte=0)
    corda(m, (-20, -6.6, 4.9), (20, -6.6, 4.9), 0.85, 2)
    for v in m.v: v.x, v.z = max(-20, min(20, v.x)), min(v.z, 10)
    return [m]


def moldura_canto():
    """Canto noroeste: a caveira olha para o centro do tabuleiro (+X, -Y). Gire de 90 em 90 graus para os outros."""
    m = Malha('moldura_canto')
    for lado, z0, z1, cor in ((36, 0, 4, ESCURA), (34, 4, 7.4, '#7c4822'), (35, 7.4, 8.6, OURO2), (31, 8.6, 9.6, '#6d3f1d')):
        m.caixa((0, 0, (z0 + z1) / 2), (lado, lado, z1 - z0), cor, chanfro=0.02)
    for i in range(4):  # cantoneiras e cordas nas arestas
        g = em(giro=i * PI / 2)
        m.caixa((14.2, 14.2, 8.2), (7, 7, 3.4), OURO, m=g, chanfro=0.15)
        m.pedra(g @ Vector((14.2, 14.2, 9.9)), (1.9, 1.9, 1.3), '#ffe08a', rugas=0, detalhe=1, liso=True)
        corda(m, g @ Vector((-10, 15.3, 9.3)), g @ Vector((10, 15.3, 9.3)), 1.1, 2.2)
        for k in range(5): m.caixa((-10 + k * 5, 17.3, 5.7), (1.1, 0.7, 2.6), OURO2, m=g)
    m.torno([(12.4, 9.4), (12.4, 10), (11.2, 10.4), (0, 10.4)], [OURO2, OURO, '#4a2a14'], lados=20)
    frente = Matrix.Rotation(-PI / 4, 4, 'Z')
    for s in (-1, 1):  # sabres cruzados
        d = frente @ Vector((math.cos(s * 0.9), math.sin(s * 0.9), 0))
        p0, p1 = d * -12.5, d * 11.5
        m.tubo([p0 + Vector((0, 0, 10.9)), d * 2 + Vector((0, 0, 11.1)), p1 + Vector((0, 0, 10.9))], [0.55, 0.8, 0.1], '#c9d3da', lados=4)
        m.tubo([p0 * 0.98 + Vector((0, 0, 11)), d * -8.8 + Vector((0, 0, 11))], 0.85, ESCURA, lados=6)
        m.pedra(d * -8.6 + Vector((0, 0, 11)), (1.5, 1.5, 0.9), OURO, rugas=0, detalhe=1, liso=True)
    caveira(m, Matrix.Translation(frente @ Vector((0.5, 0, 9.6))) @ frente @ Matrix.Rotation(-1.15, 4, 'Y') @ Matrix.Scale(4.9, 4) @ Matrix.Translation((-0.2, 0, -1.2)))
    for v in m.v: v.z = min(v.z, 10 + (v.z - 10) * 0.62)  # a caveira é um relevo: o canto fica com 14 de altura
    return [m]


def canhao_mesa():
    """Canhão de convés apontado para +X."""
    m = Malha('canhao_mesa')
    for s in (-1, 1):
        for i, (x, z, t, h) in enumerate(((-7, 3.4, 9, 3.4), (-2, 5, 13, 3.2), (2.5, 7.2, 9, 2.6))):
            m.caixa((x + 1, s * 4.2, z), (t, 1.5, h), MADEIRA[i], varia=0.05)
        for x in (-8, 5.5):
            g = Matrix.Translation((x, s * 5.1, 2.5)) @ Matrix.Rotation(-s * PI / 2, 4, 'X')
            m.torno([(0, 0), (2.5, 0), (2.5, 1.5), (1.9, 1.55), (1.9, 1.35), (0.8, 1.35), (0.8, 1.9), (0, 1.9)], [ESCURA, FERRO, FERRO, ESCURA, MADEIRA[2], FERRO, FERRO], lados=14, m=g)
    for x in (-8, 5.5): m.caixa((x, 0, 2.5), (1.7, 10, 1.5), ESCURA)
    m.caixa((-3, 0, 4.2), (14, 7, 0.8), MADEIRA[1])
    g = Matrix.Translation((1, 0, 9.3)) @ Matrix.Rotation(PI / 2 - 0.1, 4, 'Y')
    m.torno([(0, -12.6), (0.9, -12.2), (1.1, -11.5), (0.6, -10.9), (2.2, -10.6), (3.3, -10), (3.5, -9.4), (3.5, -8.6), (3.15, -8.5), (3.0, -2), (3.25, -1.9), (3.25, -1), (2.85, -0.9), (2.3, 11.5), (2.6, 11.7),
             (3.0, 13.2), (2.9, 14), (1.6, 14), (1.5, 10.5), (0, 10.5)],
            ['#4a545e', '#4a545e', '#4a545e', FERRO, FERRO, OURO, OURO, OURO, '#3d464f', OURO, OURO, OURO, '#3d464f', '#4a545e', '#4a545e', '#5b6670', '#14181c', '#14181c', '#0a0c0e'], lados=16, m=g)
    m.tubo([(1.5, -5.4, 8.8), (1.5, 5.4, 8.8)], 1.0, FERRO, lados=8)
    for i, (x, y, z) in enumerate(((-16, 7, 1.7), (-12.7, 8.2, 1.7), (-15, 10.3, 1.7), (-14.5, 8.5, 4.4))): m.pedra((x, y, z), (1.75,) * 3, FERRO, rugas=0, detalhe=2, liso=True)
    return [m]


def luneta():
    """Deitada na mesa, ao longo de X, com a lente maior em +X."""
    m = Malha('luneta')
    g = Matrix.Translation((-17, 0, 2.75)) @ Matrix.Rotation(PI / 2 + 0.035, 4, 'Y')
    m.torno([(0, 0), (1.5, 0), (1.9, 0.4), (1.9, 1.4), (1.4, 1.6), (1.4, 9.5), (1.95, 9.6), (1.95, 10.8), (1.75, 10.9), (1.75, 19), (2.35, 19.1), (2.35, 20.4), (2.2, 20.5), (2.3, 30.5), (2.75, 30.7), (2.75, 33.8), (2.35, 34), (2.3, 33), (0, 33)],
            ['#1b2024', LATAO, OURO, LATAO, '#c8912f', OURO, OURO, LATAO, '#c8912f', OURO, '#ffd978', LATAO, '#6b2f1a', OURO, OURO, LATAO, '#5a3a14', '#8fd3e8'], lados=16, m=g)
    for z in (21.5, 25.5, 29.5): m.torno([(2.34, z), (2.5, z + 0.2), (2.5, z + 0.6), (2.34, z + 0.8)], OURO, lados=16, m=g)
    return [m]


def mapa_pergaminho():
    m = Malha('mapa_pergaminho', semente=4)
    def z(x, y): return 0.35 + 0.5 * (abs(x) / 24) ** 3 + 0.35 * math.sin(x * 0.25) * math.sin(y * 0.2 + 1)
    nx, ny = 18, 10
    def borda(j, x): return 20 - (1.1 * abs(noise.noise(Vector((x * 0.31, j * 9, 2)))) * 2 if abs(x) < 27 else 0)
    pts = [[(x, (2 * j / ny - 1) * borda(j > ny / 2, x), z(x, (2 * j / ny - 1) * 20)) for x in (-25 + 50 * i / nx for i in range(nx + 1))] for j in range(ny + 1)]
    m.grade(pts, lambda i, j: '#d9b878' if i in (0, ny - 1) else ('#eed9a4', '#e9d098', '#f2dfae')[(i * 3 + j * 5) % 3], fora=(0, 0, -99), varia=0.03)
    for s in (-1, 1):  # pontas enroladas
        esp = [(s * (25 + 2.5 * math.sin(a) * (1 - a / 24)), 3.35 - 2.5 * math.cos(a) * (1 - a / 24)) for a in (i * 0.55 for i in range(20))]
        m.grade([[(x, y, q) for x, q in esp] for y in (-20, -7, 7, 20)], lambda i, j: '#e3c88c' if j < 11 else '#c9a566', fora=lambda c, s=s: Vector((s * 25, c.y, 3.35)), liso=True)
        m.tubo([(s * 25, -21, 3.3), (s * 25, 21, 3.3)], 0.8, ESCURA, lados=8)
        for y in (-21.5, 21.5): m.pedra((s * 25, y, 3.3), (1.3,) * 3, OURO, rugas=0, detalhe=1, liso=True)
    def mancha(cx, cy, r, cor, semente, dz=0.14):
        n = 15
        aro = [(cx + math.cos(a) * r * k, cy + math.sin(a) * r * 0.75 * k) for a, k in ((2 * PI * i / n, 1 + 0.55 * noise.noise(Vector((math.cos(2 * PI * i / n) * 1.4, math.sin(2 * PI * i / n) * 1.4, semente * 4)))) for i in range(n))]
        m._por([(cx, cy, z(cx, cy) + dz + 0.1)] + [(x, y, z(x, y) + dz) for x, y in aro], [(0, i + 1, (i + 1) % n + 1) for i in range(n)], cor, fora=(0, 0, -99))
    for i, (cx, cy, r) in enumerate(((-13, 7, 7), (9, -8, 8.5), (12, 11, 4.5), (-12, -11, 4))):
        mancha(cx, cy, r + 0.9, '#8a5a2c', i); mancha(cx, cy, r, '#b8c07a', i, 0.24)
    rota = [(-11, 6), (-7, 1), (-2, -1), (2, 3), (6, 4), (9, 0), (10, -5)]
    for i in range(len(rota) - 1):
        a, b = Vector(rota[i]), Vector(rota[i + 1])
        for q in (0.25, 0.75):
            p = a.lerp(b, q)
            m.caixa((p.x, p.y, z(*p) + 0.35), (1.7, 0.55, 0.2), '#7a1f18', giro=(0, 0, math.atan2(b.y - a.y, b.x - a.x)))
    for g in (PI / 4, -PI / 4): m.caixa((10.5, -8, z(10.5, -8) + 0.5), (5, 1, 0.3), '#c9241c', giro=(0, 0, g))
    for i in range(8):  # rosa dos ventos desenhada
        a, r = i * PI / 4, 4 if i % 2 == 0 else 2.4
        c = Vector((-1, 12.5, z(-1, 12.5) + 0.3))
        d, l = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        m._por([c, c + d * 0.9 + l * 0.6, c + d * r, c + d * 0.9 - l * 0.6], [(0, 1, 2, 3)], '#7a4a24' if i % 2 else '#a8322a', fora=(0, 0, -99))
    return [m]


def moedas():
    m = Malha('moedas', semente=8)
    for i in range(12):
        base = len(m.v)
        moeda(m, (0, 0, 0), (0, 0, i * 0.7), 1)
        g = Matrix.Translation((m.acaso.uniform(-0.55, 0.55), m.acaso.uniform(-0.55, 0.55), 0.45 + i * 0.86)) @ Matrix.Diagonal((3.6, 3.6, 3.9, 1))
        for k in range(base, len(m.v)): m.v[k] = g @ m.v[k]
    return [m]


def lanterna():
    """Lanterna de navio, 20 de altura com a alça."""
    m = Malha('lanterna')
    m.torno([(0, 0), (4.6, 0), (4.9, 0.8), (4.2, 1.8), (3.4, 2.4)], [OURO2, LATAO, OURO, LATAO], lados=12)
    m.torno([(3.1, 2.3), (3.5, 5), (3.5, 8), (3.1, 10.6)], '#ffd88a', lados=8, mat='luz', liso=False)
    for i in range(8):
        a = (i + 0) * PI / 4
        m.tubo([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((3.3, 2.2), (3.8, 5), (3.8, 8), (3.3, 10.8))], 0.3, LATAO, lados=4, tampa=False)
    for z in (5, 8): m.tubo([(math.cos(i * PI / 8) * 3.8, math.sin(i * PI / 8) * 3.8, z) for i in range(17)], 0.25, LATAO, lados=4, tampa=False)
    m.torno([(4.5, 10.4), (4.5, 11), (2.6, 13), (1.7, 13.4), (1.7, 14.4), (2.1, 14.5), (0, 15.8)], [OURO, LATAO, OURO, '#5a3a14', OURO, LATAO], lados=12)
    m.tubo([(math.cos(a) * 2.5, 0, 17.2 + math.sin(a) * 2.5) for a in (i * PI / 8 for i in range(17))], 0.36, FERRO, lados=5, tampa=False)
    return [m]


def CENARIO():
    a, b = krakens()
    return [rosa_ventos(), rocha_caveira(), navio_fantasma(), recife('recife_a', ((0, 0, 10, 9), (13, 4, 7, 6), (-12, -4, 7.5, 5)), 3, 23, 0.6),
            recife('recife_b', ((-5, 2, 7, 6), (7, -2, 8, 11)), 11, 18, 0.7), a, b, mapa_pergaminho(), moldura_trecho(), moldura_canto(),
            canhao_mesa(), luneta(), lanterna(), moedas(), bote(), gaivota(), barbatana(), boia_barril(), garrafa()]
