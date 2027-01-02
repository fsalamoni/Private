"""Uma cena por carta. Cada função devolve (palco, instante): a ilustração é o quadro desse instante, em pé."""
import math
import random

import numpy as np
from mathutils import Matrix, Vector

import cenario
import cenas as videos
import fino  # antes de montar qualquer cena
import malha
import pecas
from palco import PI, Chao, Mar, Navio, NavioFigura, Palco, Pirata, neblina

videos.moeda = fino.moeda_solta


cenario.letra = lambda *a: None  # carta não leva letra

CEUS = {  # tons do céu, sol (direção, cor, força), apoio (cor, força), mar (fundo, claro), neblina
    'dia': ([(0, '#ffeec9'), (0.07, '#cdeae6'), (0.25, '#7cc9e4'), (0.6, '#3c9bd6'), (1, '#2877bd')], ((-0.55, -0.6, 0.75), '#ffe2b0', 3.9), ('#a6d2ee', 0.9), ('#07788a', '#4fd0c0'), '#e2f1e6'),
    'tarde': ([(0, '#ffdf9a'), (0.08, '#ffc27a'), (0.3, '#e58f7a'), (0.6, '#7d6aa8'), (1, '#3b3f86')], ((-0.6, -0.5, 0.45), '#ffc987', 3.6), ('#c9b6e6', 1.0), ('#0a4f68', '#3fa7a8'), '#ffcf9a'),
    'noite': ([(0, '#4d6f9a'), (0.1, '#2f4b7c'), (0.35, '#1b2c58'), (1, '#0c1430')], ((-0.4, 0.5, 0.7), '#bcd2ff', 2.0), ('#4c68a8', 0.8), ('#0a2246', '#2f6088'), '#3d5c8c'),
}


def cena(hora, luz=0.0, astro=None, ondas=0.3, centro=(0, 60), crista=1.0, **mar):
    """Céu, duas luzes e mar. `astro` é a direção do sol ou da lua no céu."""
    tons, (d, cor, forca), (cor2, forca2), (fundo, claro), nev = CEUS[hora]
    p = Palco(luz=luz)
    p.ceu(tons, Vector(astro) if astro else None, halo=0.9, disco=12, **({'cor_sol': '#eaf2ff'} if hora == 'noite' else {}))
    p.sol(Vector(d), cor, forca)
    p.sol(Vector((0.7, -0.5, 0.5)), cor2, forca2, 0.5)
    m = Mar(p, ondas, fundo, claro, centro=centro, rumo=mar.pop('rumo', -1.2), crista=crista, **mar)
    if hora != 'noite': p.nuvens([(-240, 560, 90, 46), (70, 660, 130, 60), (330, 600, 84, 44)], '#ffffff' if hora == 'dia' else '#ffe2cc', 0.35)
    return p, m, nev


def praia(p, mar, verde=20, fundo=9):
    """Areia que desce para o mar em +Y; além de |x| = verde cresce relva."""
    def f(x, y, t):
        return 2.2 + 0.22 * np.sin(x * 0.31 + 1) * np.cos(y * 0.27) + 0.06 * np.sin(x * 1.3 + y * 0.9) - 5.2 * np.clip((y - fundo) / 26, 0, 1) ** 1.3 + 2 * np.clip((np.abs(x) - 13) / 20, 0, 1) * np.clip((24 - y) / 14, 0, 1)
    c = Chao(p, f, (-60, 60, -34, 44), (300, 190), '#f3d596', tom=lambda x, y, z: np.clip((np.abs(x) - verde) / 6, 0, 1) * np.clip((18 - y) / 6, 0, 1), parado=True)
    mar.marcas.append(lambda x, y, t: 0.95 * np.exp(-((y - fundo - 17.5 - 0.8 * np.sin(x * 0.18 + 1)) / 1.5) ** 2) * (np.abs(x) < 62))
    return c


def mato(p, c, palmas=((-19, 9, 0.95), (-27, 3, 1.1), (21, 11, 1.0), (28, 4, 1.15)), pedras=((-15, 12, 0.45), (17, 7, 0.5))):
    videos.palmeiras(p, c, palmas)
    for x, y, k in pedras: p.peca(pecas.pedra_a(), x, y, c.altura(x, y) - 0.3, x, k)


def fundo_escuro(p, cor='#1c130d', y=14):
    """Parede de tábuas atrás de uma cena de interior."""
    m = fino.Malha('parede')
    for i in range(18): m.caixa((-26 + i * 3, y, 10), (2.9, 0.5, 34), pecas.MADEIRA[(i * 3) % 4], varia=0.1)
    p.peca([m])
    p.ceu([(0, cor), (1, cor)])


def recurso_madeira():
    """Madeira: toras recém-cortadas empilhadas na beira da mata, com o machado cravado."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5))
    c = praia(p, mar, verde=7)
    z = c.altura(0, 0)
    p.peca(pecas.madeira(), 0, 0, z - 0.1, 0.5, 1)
    m = fino.Malha('toco')
    m.torno([(0, 0), (2.5, 0), (2.1, 0.6), (1.9, 2.6), (1.7, 2.7), (0, 2.7)], [pecas.MADEIRA[1], pecas.MADEIRA[1], pecas.MADEIRA[0], '#d9ac66', '#f0cf94'])
    p.peca([m], 7.6, -5.2, c.altura(7.6, -5.2) - 0.2)
    o = p.peca(fino.machado())[0]
    o.matrix_world = Matrix.Translation((7.1, -5.2, c.altura(7.6, -5.2) + 3.35)) @ Matrix.Rotation(2.45, 4, 'Y') @ Matrix.Translation((-1.6, 0, -6.2))
    s = random.Random(3)
    m = fino.Malha('cavacos')
    for i in range(46):
        x, y = s.uniform(-7, 12), s.uniform(-10, -4)
        m.caixa((x, y, c.altura(x, y) + 0.1), (s.uniform(0.4, 1.1), 0.3, 0.1), s.choice(('#f0cf94', '#d9ac66')), giro=(s.uniform(-0.4, 0.4), s.uniform(-0.4, 0.4), s.uniform(0, 3)))
    p.peca([m])
    mato(p, c, ((-15, 13, 1.1), (-23, 5, 1.2), (14, 14, 1.15), (22, 8, 1.2), (-4, 19, 1.0)), ((-12, 8, 0.4), (16, 5, 0.4)))
    for x, y in ((-9, 9), (8, 9), (-13, 2), (14, 1)): p.peca(pecas.arbusto(), x, y, c.altura(x, y) - 0.2, x, 0.6)
    p.camera(lambda t: ((5, -25, 12), (1.9, 0, 4.9)), 41)
    neblina(nev, 900)
    return p, 0


def recurso_ferro():
    """Ferro: lingotes e uma âncora diante da forja acesa."""
    p = Palco('AgX', 2.0)
    fundo_escuro(p, '#2a1c16')
    m = fino.Malha('piso')
    fino.tabuas(m, -30, 30, -20, 14)
    p.peca([m])
    p.peca(pecas.ferro(), -0.5, -0.5, 0, 0.35, 1.05)
    a = p.peca(pecas.ancora())[0]
    a.matrix_world = Matrix.Translation((5.9, 5.5, -0.2)) @ Matrix.Rotation(-0.35, 4, 'Z') @ Matrix.Rotation(-0.22, 4, 'X') @ Matrix.Rotation(0.14, 4, 'Y') @ Matrix.Scale(0.95, 4)
    b = fino.Malha('balas')
    for x, y, z in ((-8, -2.4, 1.1), (-5.9, -3.4, 1.1), (-7.5, -4.6, 1.1), (-7.1, -3.5, 2.85)): b.pedra((x, y, z), (1.1,) * 3, pecas.FERRO, rugas=0)
    p.peca([b])
    f = fino.Malha('forja')
    for i in range(7):
        for j in range(5):
            if 0 < j < 4 and i in (2, 3, 4) and j < 3: continue
            f.caixa((-12.5 + i * 2.1 + (j % 2) * 0.5, 11.5, 1 + j * 1.75), (2.0, 2.4, 1.65), pecas.PEDRA[(i * 3 + j) % 4], varia=0.12)
    p.peca([f])
    brasa = fino.Malha('brasa')
    for i in range(26): brasa.pedra((-8.2 + (i * 0.77) % 5 - 0.6, 11 - (i % 4) * 0.3, 1.2 + (i * 0.37) % 1.1), (0.55,) * 3, '#ff8a2a', semente=i)
    o = p.peca([brasa])[0]
    o.data.materials.clear()
    o.data.materials.append(videos.material('brasa', '#ff6a1c', 9))
    o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
    p.ponto((-6, 8, 3.5), '#ff7a2c', 3800, 1.2)
    p.ponto((9, -13, 13), '#ffe3c0', 4200, 2.5)
    p.ponto((-14, -10, 9), '#8fb2ff', 2000, 2.5)
    p.camera(lambda t: ((3, -20.5, 10.5), (0, 1, 3.9)), 36)
    return p, 0


def recurso_rum():
    """Rum: a garrafa, a caneca e o barril à luz da lanterna."""
    p = Palco('AgX', 1.6)
    fundo_escuro(p)
    m = fino.Malha('mesa')
    fino.tabuas(m, -30, 30, -16, 10, cores=pecas.TABUA)
    p.peca([m])
    p.peca(pecas.rum(), -0.8, -1.2, 0, 0.2, 1.05)
    p.peca(pecas.rum(), -4.6, 2.4, 0, 1.2, 1.0)
    p.peca(fino.caneca(), 3.6, -2.6, 0, -0.5, 1.25)
    b = fino.Malha('barril_deitado')
    cenario.por_barril_deitado(b, Matrix.Translation((5.2, 6.4, 3.1)) @ Matrix.Rotation(PI / 2, 4, 'X') @ Matrix.Translation((0, 0, -2)) @ Matrix.Scale(1.5, 4))
    p.peca([b])
    p.peca(cenario.lanterna(), -9, 2, 0, 0.2, 0.42)
    p.ponto((-8, -0.4, 4), '#ffb050', 2300, 1.0)
    p.ponto((7, -12, 12), '#ffe0b8', 3000, 2.5)
    p.ponto((2, 9, 12), '#ff9a50', 1200, 2)
    mo = fino.Malha('trocado')
    for i in range(9): pecas.moeda(mo, (-3.5 + i * 0.9 % 4, -5.2 + (i * 0.61) % 1.9, 0.1 + 0.02 * i), (0.05, 0, i), 0.6)
    p.peca([mo])
    p.camera(lambda t: ((1.5, -19, 7.8), (-0.4, 0, 4.1)), 38)
    return p, 0


def ponto_saque():
    """Ponto de Saque: a caveira de ouro sobre o monte de moedas, com a luz vindo de trás."""
    p = Palco('AgX', 1.0)
    p.ceu([(0, '#7a2f1c'), (0.15, '#571f1e'), (0.5, '#2c1526'), (1, '#150d1e')], Vector((0, 1, 0.42)), cor_sol='#ffb454', halo=2.2, disco=2)
    p.sol(Vector((-0.5, -0.8, 0.7)), '#ffe0b0', 3.2, 0.1)
    p.sol(Vector((0.1, 0.9, 0.5)), '#ff9a3c', 5.0, 0.1)
    monte = lambda x, y: 4.6 * math.exp(-(x * x + y * y * 1.6) / 130) - 4.4
    m, s = fino.Malha('monte', semente=2), random.Random(6)
    m.pedra((0, 0, -9.5), (26, 18, 7.6), '#d99a22', rugas=0.05)
    for _ in range(1900):
        x, y = s.uniform(-19, 19), s.uniform(-16, 8)
        pecas.moeda(m, (x, y, monte(x, y) + s.uniform(-0.1, 0.5)), (s.gauss(0, 0.35), 0, s.uniform(0, 6)), 0.95)
    p.peca([m])
    p.por(fino.caveira(p), 0, -0.6, 0.1, 0, 1.25)
    for x, y, cor, k in ((-6.5, -4.5, '#e5384f', 1.1), (6.8, -3.8, '#35b0e6', 1.0), (3.4, -7.2, '#3fcf7f', 0.9), (-3.2, -7.6, '#35b0e6', 0.7)):
        g = fino.Malha('joia')
        fino._torno(g, [(0, -0.9), (0.85, 0.05), (0.8, 0.2), (0.5, 0.5), (0, 0.5)], cor, lados=8, liso=False)
        o = p.peca([g])[0]
        o.matrix_world = Matrix.Translation((x, y, monte(x, y) + 1.0)) @ Matrix.Rotation(0.7, 4, 'X') @ Matrix.Scale(k * 1.3, 4)
    p.camera(lambda t: ((-3.5, -26, 7), (0, 0, 3.4)), 42)
    return p, 0


def verso():
    """Verso das cartas: rosa dos ventos e caveira de ouro sobre a mesa do capitão, vista de cima."""
    p = Palco(luz=0.5)
    p.ceu([(0, '#ffd9a0'), (1, '#6a5a78')], forca=0.5)
    p.sol(Vector((-0.55, 0.5, 0.75)), '#ffdcae', 3.4, 0.08)
    m = fino.Malha('mesa')
    m.caixa((0, 0, -2), (320, 320, 1), '#1d120c')
    fino.tabuas(m, -150, 150, -110, 110, larg=11, cores=('#4d2c14', '#7c4822', '#8a5228'))
    p.peca([m]).__getitem__(0).rotation_euler = (0, 0, PI / 2)
    p.peca(cenario.rosa_ventos(), 0, 0, 0)
    fino.caveira(p).matrix_world = Matrix.Translation((0, -15, 5)) @ Matrix.Rotation(-PI / 2 + 0.1, 4, 'X') @ Matrix.Scale(5.2, 4)
    for s in (-1, 1):  # sabres cruzados atrás da rosa: cabos embaixo, pontas em cima
        a = p.peca(fino.sabre())[0]
        a.matrix_world = Matrix.Translation((s * 55, -84, 5 + (s > 0) * 2)) @ Matrix.Rotation(s * 0.3, 4, 'Z') @ Matrix.Rotation(-PI / 2, 4, 'X') @ Matrix.Rotation(PI if s > 0 else 0, 4, 'Z') @ Matrix.Scale(42, 4)
    mo, r = fino.Malha('moedas'), random.Random(5)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for i in range(26):
                q = r.random() ** 0.7 * 24
                a = r.uniform(0, PI / 2)
                pecas.moeda(mo, (sx * (70 - q * math.cos(a)), sy * (94 - q * math.sin(a)), 0.6 + r.random() * 1.6), (r.gauss(0, 0.12), 0, r.uniform(0, 6)), 4.6)
    p.peca([mo])
    p.camera(lambda t: ((0, -0.5, 250), (0, 0, 0)), 50)
    return p, 0


def recurso_ouro():
    """Ouro: o baú aberto na areia, cheio até a borda, com o sol baixo atrás."""
    p = Palco()
    p.ceu([(0, '#ffdf9a'), (0.08, '#ffc27a'), (0.3, '#e58f7a'), (0.6, '#7d6aa8'), (1, '#3b3f86')], Vector((-0.35, 1, 0.13)), halo=1.2, disco=14)
    p.sol(Vector((-0.3, 0.8, 0.4)), '#ffc987', 2.4)
    p.sol(Vector((0.4, -0.9, 0.7)), '#ffe9cf', 2.6, 0.4)
    Mar(p, 0.3, '#0a4f68', '#3fa7a8', centro=(0, 60), rumo=-1.2, aspero=0.09)
    alto = lambda x, y: 1.6 - 0.05 * y + 0.25 * math.sin(x * 0.5) * math.cos(y * 0.4)
    Chao(p, lambda x, y, t: 1.6 - 0.05 * y + 0.25 * np.sin(x * 0.5) * np.cos(y * 0.4), (-60, 60, -30, 30), (160, 100), parado=True)
    bau, tampa = p.peca(pecas.bau(), 0, 0, alto(0, 0) - 0.5, 0.25, 1)
    tampa.rotation_euler = (-1.75, 0, 0)
    p.peca(pecas.ouro(), 0, 0, alto(0, 0) - 0.5, 0.25, 1)
    m, s = pecas.Malha('soltas'), random.Random(8)
    for i in range(150):  # moedas derramadas na frente, amontoadas perto do baú
        a, r = s.uniform(PI, 2 * PI), s.random() ** 1.5
        x, y = math.cos(a) * (3.5 + 8 * r), -3.6 + math.sin(a) * 6 * r
        monte = 1.5 * math.exp(-((x - 1.5) / 3.2) ** 2 - ((y + 4.4) / 1.5) ** 2) * s.random()
        pecas.moeda(m, (x, y, alto(x, y) + 0.08 + monte), (s.gauss(0, 0.28), 0, s.uniform(0, 6)), 0.68)
    p.peca([m])
    p.camera(lambda t: ((8, -24, 12.5), (0.3, -1.2, 5.6)), 35)
    neblina('#ffcf9a', 900)
    return p, 0


def tesouro_lendario():
    """Saque lendário: o baú aberto na praia, moedas no ar e a tripulação em festa em volta."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5))
    c = praia(p, mar)
    mato(p, c)
    NavioFigura(p, mar, lambda t: dict(x=-26, y=84, rumo=-0.25, balanco=1.5), '05_galeao', rastro=False, bandeira=(9.6, 6))
    z = c.altura(0, 0)
    bau, tampa = p.peca(pecas.bau(), 0, 0, z - 0.25, 0.1, 0.42)
    tampa.rotation_euler = (-1.85, 0, 0)
    p.peca(pecas.ouro(), 0, 0, z - 0.1, 0.1, 0.42)
    s = random.Random(6)
    voa = videos.Malha('voa')
    for _ in range(46):
        a, h = s.uniform(-0.75, 0.75), s.uniform(0.1, 1)
        fino.moeda(voa, (math.sin(a) * h * 4.2, s.uniform(-1.4, 0.6), z + 2.3 + h * 4.1), (s.uniform(0, 3), 0, s.uniform(0, 6)), 0.25)
    for _ in range(60):
        x, y = s.gauss(0, 2.4), -1.7 - abs(s.gauss(0, 0.9))
        fino.moeda(voa, (x, y, c.altura(x, y) + 0.04), (s.gauss(0, 0.25), 0, s.uniform(0, 6)), 0.25)
    p.peca([voa])
    p.ponto((0, -0.8, z + 3.2), '#ffc24a', 260, 0.6)
    alegre = dict(braco_d=(-2.6, 0.35, 0), braco_e=(-2.6, -0.35, 0), antebraco_d=(-0.25, 0, 0), antebraco_e=(-0.25, 0, 0))
    for x, y, quem, rumo, pose in ((-3.3, -1.5, 0, -1.25, alegre), (3.4, -1.4, None, -1.9, dict(braco_d=(-2.5, 0.4, 0), braco_e=(0.35, -0.6, 0), antebraco_e=(-1.2, 0, 0))), (-5.2, 1.2, 8, -1.2, alegre), (5.4, 1.3, 10, -1.95, alegre)):
        b = Pirata(p, quem or 0, chapeu=quem is None)
        p.passos.append(lambda t, b=b, q=(x, y, c.altura(x, y)), rumo=rumo, pose=pose: b.pose(q, rumo, (0.15, -0.15), cabeca=(-0.1, 0, 0), **pose))
    p.camera(lambda t: ((-0.6, -12, z + 3.1), (0.1, 0, z + 2.6)), 35)
    neblina(nev, 900)
    return p, 0


ALEGRE = dict(braco_d=(-2.6, 0.35, 0), braco_e=(-2.6, -0.35, 0), antebraco_d=(-0.25, 0, 0), antebraco_e=(-0.25, 0, 0))
GOLPE = dict(braco_d=(-2.5, 0.25, 0), antebraco_d=(-0.7, 0, 0), braco_e=(-0.5, -0.3, 0), antebraco_e=(-0.7, 0, 0), tronco=(0.12, 0, 0.15))
CAPITAO = -1


def gente(p, chao, quem, x, y, rumo, pose, pernas=(0.15, -0.15), dz=0.0):
    """Um pirata parado numa pose. `quem` é o lugar na lista dos 15; CAPITAO é o do tricórnio."""
    b = Pirata(p, max(0, quem), chapeu=quem == CAPITAO)
    q = (x, y, chao(x, y) + dz)
    p.passos.append(lambda t: b.pose(q, rumo, pernas, **pose))
    return b


def espalha(p, n, lugar, r=0.25, semente=5, monte=0.0):
    """Moedas soltas. `lugar(sorte)` devolve (x, y, z)."""
    m, s = videos.Malha('espalhadas'), random.Random(semente)
    for _ in range(n):
        x, y, z = lugar(s)
        fino.moeda(m, (x, y, z + s.random() * monte), (s.gauss(0, 0.28), 0, s.uniform(0, 6)), r)
    return p.peca([m])


def barril(p, x, y, z, k=1.4, giro=0.0, deita=0.0):
    m = videos.Malha('barril')
    pecas.por_barril(m, Matrix.Translation((x, y, z)) @ Matrix.Rotation(giro, 4, 'Z') @ Matrix.Rotation(deita, 4, 'X') @ Matrix.Scale(k, 4))
    return p.peca([m])


def tesouro_dobroes():
    """Baú de dobrões: a bucaneira de martelo na mão, o cadeado partido e as moedas que escorrem."""
    p, mar, nev = cena('tarde', astro=(-0.35, 1, 0.16), luz=0.25)
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    _, tampa = p.peca(pecas.bau(), 0.6, 0, z - 0.2, -0.18, 0.44)
    tampa.rotation_euler = (-1.0, 0, 0)
    p.peca(pecas.ouro(), 0.6, 0, z + 0.1, -0.18, 0.44)
    espalha(p, 210, lambda s: (lambda x, y: (x, y, c.altura(x, y) + 0.05 + 1.1 * math.exp(-((x - 0.5) / 1.5) ** 2 - ((y + 1.9) / 0.5) ** 2) * s.random()))(0.5 + s.gauss(0, 1.7), -1.8 - abs(s.gauss(0, 0.9))), 0.27)
    m = videos.Malha('cadeado')
    m.caixa((0, 0, 0.18), (0.8, 0.9, 0.34), pecas.FERRO)
    m.tubo([(-0.26, 0.4, 0.18), (-0.3, 1.0, 0.2), (0.1, 1.25, 0.25), (0.45, 1.0, 0.45)], 0.09, '#93a4b2')
    p.peca([m], 3.1, -2.6, c.altura(3.1, -2.6), 0.6)
    b = gente(p, c.altura, 12, -3.0, -0.6, -0.55, GOLPE)
    fino.na_mao(p, b, fino.martelo(), giro=(-1.2, 0, 0), k=1.15)
    p.camera(lambda t: ((0.8, -11.5, z + 4.4), (-0.35, -0.3, z + 1.95)), 37)
    neblina(nev, 900)
    return p, 0


def tesouro_deriva():
    """Madeira à deriva: o que restou de um galeão boia ao sol, com uma gaivota de vigia."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5), ondas=0.45, centro=(0, 0), rumo=0.6)
    s = random.Random(4)
    for i, (x, y, comp, giro) in enumerate(((0, 0, 15, 0.35), (-1.5, -3.2, 12, 0.1), (3.8, -6.2, 9, -0.35), (-7, 4.5, 11, 0.8), (8, 3.5, 10, -0.5), (1.5, 3.4, 13, 0.45), (-9.5, -4.2, 6, -0.7))):
        m = videos.Malha(f'tabua{i}', semente=i)
        if i in (0, 5): m.tubo([(-comp / 2, 0, 0), (comp / 2, 0, 0)], [0.95, 0.75], pecas.MADEIRA[i % 4], lados=10)
        else:
            m.caixa((0, 0, 0), (comp, 1.9, 0.5), pecas.MADEIRA[i % 4])
            for k in range(4): m.pedra((-comp * 0.42 + comp * 0.28 * k, 0.5 * (-1) ** k, 0.25), (0.13, 0.13, 0.08), pecas.FERRO, rugas=0, detalhe=1)
        mar.boia(p, p.peca([m])[0], x, y, 0.05, giro, 0, i)
        mar.anel(x, y, 1.5, 1.5, 0.5)
    b = videos.Malha('barril')
    cenario.por_barril_deitado(b, Matrix.Rotation(1.2, 4, 'Y') @ Matrix.Scale(0.95, 4) @ Matrix.Translation((0, 0, -2.6)))
    mar.boia(p, p.peca([b])[0], 9.5, -3, 0.5, 0.9, 0)
    g = p.peca(cenario.gaivota(), 2.6, 0.9, 1.75, -2.5, 1.05)
    for o in g[1:]: o.rotation_euler = ((0.75 if o.name.startswith('asa_e') else -0.75), 0, 0)
    d = p.peca(pecas.destrocos(), -12, 27, -1.5, 0.5, 1)[0]
    p.camera(lambda t: ((3, -23, 9.5), (0.3, 0, 1.2)), 36)
    neblina(nev, 900)
    return p, 0.4


def tesouro_forja():
    """Forja do náufrago: à noite, na praia, ele bate o ferro em brasa e as faíscas voam."""
    p, mar, nev = cena('noite', astro=(0.45, 1, 0.34), luz=0.75)
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    p.peca(fino.bigorna(), 0.9, -0.6, z - 0.1, 0.15, 0.85)
    barra = videos.Malha('barra')
    barra.caixa((0, 0, 0), (2.2, 0.3, 0.2), '#ff8a2a')
    o = p.peca([barra], 0.5, -0.6, z + 2.1, 0.15)[0]
    fino.pinta(o, videos.material('quente', '#ff6a1c', 2.2))
    b = gente(p, c.altura, 5, -1.5, -0.2, -0.45, dict(GOLPE, braco_e=(-0.95, 0.1, 0), antebraco_e=(-0.3, 0, 0)))
    fino.na_mao(p, b, fino.martelo(), giro=(-1.2, 0, 0), k=1.1)
    s = random.Random(3)
    riscos = []
    for _ in range(70):
        a, v, k = s.uniform(0, 2 * PI), s.uniform(1, 4.2), s.uniform(0.3, 1)
        f = lambda q: Vector((0.9 + math.cos(a) * v * q, -0.6 + math.sin(a) * v * q, z + 2.25 + s_alto * q - 2.6 * q * q))
        s_alto = s.uniform(1, 4.4)
        riscos.append([f(k), f(k + 0.05), f(k + 0.1)])
    fino.vento(p, riscos, '#ff9a3a', 0.022, 1)
    fino.principal(fino.bpy.data.materials['vento']).inputs['Emission Strength'].default_value = 2.4
    p.ponto((0.9, -1.4, z + 3.0), '#ff8a3a', 420, 0.5)
    # fogueira de tábuas ao lado
    f = videos.Malha('fogueira')
    for i in range(7): f.tubo([(4.3 + math.cos(i * 0.9) * 1.1, 0.8 + math.sin(i * 0.9) * 1.1, z), (4.3 - math.cos(i * 0.9) * 0.12, 0.8, z + 1.5)], 0.16, pecas.MADEIRA[i % 4])
    p.peca([f])
    for i in range(6):
        l = videos.Malha('lingua')
        l.torno([(0, 0), (0.42, 0.35), (0.34, 0.9), (0.12, 1.6), (0, 2.1)], '#ffb04a')
        o = p.peca([l], 4.3 + math.cos(i * 2.1) * 0.35, 0.8 + math.sin(i * 2.1) * 0.35, z + 0.25, i, 0.7 + 0.12 * (i % 3))[0]
        fino.pinta(o, videos.material(f'chama{i % 2}', ('#ff5a14', '#ff9c2c')[i % 2], 1.8))
    p.ponto((4.3, -0.4, z + 1.8), '#ff7a30', 260, 0.8)
    p.peca(pecas.ferro(), -4.6, 0.6, z - 0.05, 0.4, 0.3)
    p.camera(lambda t: ((1.2, -10.8, z + 2.9), (0.4, 0, z + 1.9)), 37)
    neblina(nev, 900)
    return p, 0


def tesouro_barris():
    """Barris perdidos: três barris de rum trazidos pela maré."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5))
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    barril(p, -2.6, 0.6, z - 0.15, 1.75, 0.4)
    barril(p, 2.3, 1.0, z - 0.1, 1.75, 1.9)
    barril(p, -1.2, -3.0, z + 1.5, 1.6, 0.9, PI / 2)
    p.peca(fino.caneca(), 3.1, -2.5, c.altura(3.1, -2.5), -0.4, 0.62)
    p.peca(pecas.rum(), 4.7, -1.5, c.altura(4.7, -1.5) - 0.05, 0.3, 0.36)
    p.camera(lambda t: ((2.5, -15.5, z + 5), (0.5, -0.3, z + 1.8)), 37)
    neblina(nev, 900)
    return p, 0


def tesouro_contrabando():
    """Contrabando: o caixote aberto com um pouco de tudo, à luz da lanterna, e a mística de vigia."""
    p, mar, nev = cena('noite', astro=(-0.5, 1, 0.34), luz=0.8)
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    m = videos.Malha('caixote')
    fino.caixote(m, (0.4, -0.6, z - 0.1), (4.6, 3.0, 1.9), 0.15, aberto=True)
    p.peca([m])
    p.peca(pecas.ferro(), -0.9, -0.4, z + 1.0, 0.5, 0.24)
    p.peca(pecas.rum(), 1.1, -0.2, z + 0.9, 0.4, 0.3)
    p.peca(pecas.rum(), 1.9, 0.1, z + 0.8, 1.4, 0.3)
    t = videos.Malha('toras')
    for i in range(4): t.tubo([(0.1 + i * 0.16, 0.5, z + 0.4), (-0.3 + i * 0.42, 1.0, z + 3.3 - (i % 2) * 0.4)], 0.2, pecas.MADEIRA[i % 4])
    p.peca([t])
    p.peca(pecas.ouro(), 0.9, -1.1, z + 0.35, 0.15, 0.27)
    espalha(p, 46, lambda s: (lambda x, y: (x, y, c.altura(x, y) + 0.05))(1 + s.gauss(0, 1.5), -2.6 - abs(s.gauss(0, 0.5))))
    gente(p, c.altura, 9, -3.4, 0.2, -1.0, dict(braco_d=(-1.1, 0.1, 0), antebraco_d=(-0.6, 0, 0), braco_e=(-0.3, -0.2, 0), antebraco_e=(-0.8, 0, 0)))
    p.peca(cenario.lanterna(), 3.9, -1.5, c.altura(3.9, -1.5), 0.2, 0.13)
    p.ponto((3.4, -2.8, z + 2.2), '#ffb050', 330, 0.6)
    p.ponto((-1.5, -4.5, z + 4.5), '#ffc98a', 260, 1.2)
    p.camera(lambda t: ((0.8, -11, z + 4.2), (-0.1, 0, z + 1.75)), 38)
    neblina(nev, 900)
    return p, 0


def navio_em(hora, nome, rumo=0.6, olho=(10, -44, 6), alvo=(0, 0, 12), lente=32, astro=(-0.4, 1, 0.3), ondas=0.55, luz=0.1, anda=6.0, **mais):
    """Um navio sozinho no mar, andando a `anda` para abrir espuma."""
    p, mar, nev = cena(hora, astro=astro, ondas=ondas, centro=(0, 0), rumo=0.5, luz=luz, crista=1.3)
    d = (math.cos(rumo), math.sin(rumo))
    n = NavioFigura(p, mar, lambda t: dict(x=d[0] * anda * (t - 1), y=d[1] * anda * (t - 1), rumo=rumo, **{'balanco': 1.2, **mais.get('estado', {})}), nome, **{k: v for k, v in mais.items() if k != 'estado'})
    p.camera(lambda t: (olho, alvo), lente)
    return p, mar, nev, n


def tesouro_vela():
    """Vela de seda: o pano carmim de barra dourada, aberto de frente e cheio de vento, com o grumete segurando o cabo."""
    p, mar, nev = cena('dia', astro=(0.8, 1, 0.5), luz=0.1)
    L, A, N, M, H = 15.5, 12.5, 120, 96, 5  # largura, altura e malha do pano; altura do convés sobre o mar
    def pano(u, v):  # u de -1 a 1, v de 0 (verga) a 1 (barra)
        cheio = (1 - abs(u) ** 2.4) * math.sin(PI * min(1, v * 0.86 + 0.04)) ** 0.8
        prega = 0.24 * math.sin(u * 17 + 2.2 * math.sin(v * 3)) * (0.35 + (1 - v) ** 2 + 0.6 * v ** 3)
        return Vector((u * L / 2 * (0.9 + 0.1 * v), -4.0 * cheio + prega, 16.2 - A * v + 1.1 * v ** 3 * (1 - u * u)))
    m = videos.Malha('seda')
    fino._grade(m, [[pano(2 * i / N - 1, k / M) for i in range(N + 1)] for k in range(M + 1)], '#ffffff', fora=lambda c: c + Vector((0, 50, 0)), varia=0)
    o = p.peca([m], 0, 0, H)[0]
    o.data.materials.clear()
    for nome, cor in (('seda', '#c2184a'), ('barra', '#f2b53a')):
        mat = videos.material(nome, cor, 0.1, 0.36)
        q = fino.principal(mat)
        q.inputs['Sheen Weight'].default_value, q.inputs['Sheen Roughness'].default_value, q.inputs['Coat Weight'].default_value = 1.0, 0.3, 0.0
        o.data.materials.append(mat)
    def barra(f):  # faixa dourada rente à borda
        k, i = divmod(f, N)
        b = min(i, N - 1 - i, k, M - 1 - k)
        return b < 5 or b == 7
    o.data.polygons.foreach_set('material_index', [int(barra(f)) for f in range(len(o.data.polygons))])
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    m = fino.Malha('mastro')
    m.tubo([(0, 0.9, 0), (0, 0.9, 19)], [0.55, 0.4], pecas.MADEIRA[1], lados=16)
    m.tubo([(-9.2, 0.3, 16.5), (0, 0.3, 16.6), (9.2, 0.3, 16.5)], [0.2, 0.42, 0.2], pecas.MADEIRA[2], lados=16)
    for s in (-1, 1): m.pedra((s * 9.3, 0.3, 16.5), (0.36,) * 3, pecas.OURO, rugas=0)
    for i in range(13): m.torno([(0.47, -0.14), (0.58, 0), (0.47, 0.14)], '#e9d3a0', m=Matrix.Translation(((i - 6) * 1.25, 0.3, 16.5)) @ Matrix.Rotation(PI / 2, 4, 'Y'))
    for s in (-1, 1): m.tubo([pano(s, 1), (s * 11, 4.9, 1.6)], 0.08, '#e9d3a0', lados=8)
    fino.tabuas(m, -16, 16, -9, 5, larg=1.3)
    m.caixa((0, -2, -0.6), (32, 14, 0.6), pecas.ESCURA)
    m.caixa((0, 5, 1.5), (32, 0.5, 0.35), pecas.MADEIRA[0])
    for i in range(21): m.tubo([(-15 + i * 1.5, 5, 0), (-15 + i * 1.5, 5, 1.4)], 0.13, pecas.MADEIRA[2], lados=8)
    p.peca([m], 0, 0, H)
    gente(p, lambda x, y: H, 10, -7.2, -2.6, -1.0, dict(ALEGRE, braco_d=(-0.4, 0.5, 0), cabeca=(-0.25, 0, -0.2)))
    p.sol(Vector((0.5, -0.9, 0.35)), '#ffe6c4', 1.5, 0.2)
    p.camera(lambda t: ((3.5, -27, H + 7), (-0.1, 0, H + 8.5)), 37)
    neblina(nev, 900)
    return p, 0


def tesouro_bronze():
    """Canhão de bronze: ainda quente, com fumaça na boca, no meio da praia."""
    p, mar, nev = cena('tarde', astro=(-0.35, 1, 0.16), luz=0.3)
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    troca = {malha.rgb(a): malha.rgb(b) for a, b in (('#3d464f', '#d99a22'), ('#4a545e', pecas.OURO), ('#5b6670', '#ffd66b'))}
    m = cenario.canhao_mesa()[0]
    m.cor = [troca.get(min(troca, key=lambda q: sum(abs(a - b) for a, b in zip(q, x))), x) if min(sum(abs(a - b) for a, b in zip(q, x)) for q in troca) < 0.004 else x for x in m.cor]
    p.peca([m], 0, 0, z - 0.1, -0.55, 0.33)
    boca = Vector((math.cos(-0.55) * 5.2, math.sin(-0.55) * 5.2, z + 3.6))
    f = videos.Malha('g')
    videos.Particulas(p, videos.gota(3), videos.nevoa('fumaca', 0.25, 0.5), videos.fumaca(0, boca, (0.8, -0.35, 0.9), 34, 5.5, (0.3, 0.75), (2, 3.5), sorte=random.Random(4)))
    espalha(p, 30, lambda s: (lambda x, y: (x, y, c.altura(x, y) + 0.05))(s.gauss(-1, 3), -3.6 - abs(s.gauss(0, 0.6))))
    p.camera(lambda t: ((3.4, -14.5, z + 3.4), (0.7, 0, z + 2.3)), 36)
    neblina(nev, 900)
    return p, 1.2


def conves(hora, **k):
    """Convés do galeão desenhado, com o navio parado. Devolve também a altura do piso."""
    p, mar, nev = cena(hora, centro=(0, 0), ondas=0.45, **k)
    n = Navio(p, mar, lambda t: dict(x=0, y=0, rumo=0.0, balanco=0), rastro=False, recolhidas=True, bandeira=(8, 5))
    p.passos.append(lambda t: setattr(n.raiz, 'matrix_world', Matrix()))
    return p, nev, videos.CHAO


def tesouro_carpinteiro():
    """Carpinteiro fantasma: a figura de luz azulada que conserta o navio de madrugada."""
    p, nev, z = conves('noite', astro=(-0.35, 1, 0.3), luz=0.9)
    b = gente(p, lambda x, y: z, 11, 1.4, 0.2, -0.75, dict(GOLPE, braco_e=(-1.0, 0.1, 0), antebraco_e=(-0.3, 0, 0)))
    fino.fantasma(b)
    fino.na_mao(p, b, fino.martelo(), giro=(-1.9, 0, 0), k=0.8)
    m = videos.Malha('bancada')
    for i in range(3): m.caixa((3.4, -1.1 + i * 0.45, z + 1.42), (3.0, 0.42, 0.14), pecas.TABUA[i], giro=(0, 0, 0.1))
    for x in (2.3, 4.5):
        for s in (-1, 1): m.tubo([(x, -0.7 + s * 0.55, z), (x, -0.7 + s * 0.15, z + 1.4)], 0.09, pecas.MADEIRA[1])
    for i in range(5): m.caixa((-0.3 + i * 0.1, -1.9 + i * 0.1, z + 0.08 + i * 0.15), (2.6, 0.5, 0.13), pecas.MADEIRA[i % 4], giro=(0, 0, 0.3 + 0.12 * (i % 2)))
    p.peca([m])
    p.ponto((1.9, -1.2, z + 2.6), '#5fd8ff', 200, 0.8)
    p.ponto((-2.5, -4.2, z + 4.5), '#8fb2ff', 200, 1.5)
    p.camera(lambda t: ((1.6, -4.5, z + 2.5), (1.95, 0.6, z + 2.0)), 17)
    neblina(nev, 900)
    return p, 0


def tesouro_vento():
    """Vento de popa: o brigue voa sobre a água, velas cheias e espuma na proa."""
    p, mar, nev, n = navio_em('dia', '03_brigue', -0.5, (26, -40, 4.5), (1, 0, 11.5), 30, astro=(-0.7, 1, 0.5), ondas=0.8, anda=11, estado={'arfa': 0.07, 'aderna': -0.08})
    videos.Particulas(p, videos.gota(), videos.material('agua_solta', None, 0.1, 0.4), sum((videos.respingo(0.3 + i * 0.1, tuple(n.matriz(1) @ Vector((12, s, 0.5))), 60, 11, 0.8, random.Random(i), (0.1, 0.34)) for i, s in enumerate((-2, 2, -2.5, 2.5))), []))
    fino.vento(p, [[(-44, 10 + i, 7 + i * 5), (-26, 4, 9 + i * 5), (-8, -7, 7 + i * 5), (12, -14, 10 + i * 4.6), (24, -16, 8 + i * 5)] for i in (0, 2, 3)], raio=0.11, forca=0.4)
    neblina(nev, 900)
    return p, 1


def tesouro_dedos():
    """Dedos leves: o ladino sai na ponta dos pés com o saco de moedas; o dono ronca."""
    p, mar, nev = cena('noite', astro=(-0.4, 1, 0.34), luz=0.95)
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    b = gente(p, c.altura, 14, 0.5, -2.6, -1.0, dict(tronco=(0.25, 0, 0), cabeca=(-0.1, 0, 0.35), braco_d=(-1.5, 0.3, 0), antebraco_d=(-1.1, 0, 0), braco_e=(-1.5, -0.5, 0), antebraco_e=(-1.4, 0, 0)), (0.75, -0.4))
    p.peca(fino.saco(0.66), 1.0, -3.5, z + 0.8, 0.4)
    d = Pirata(p, 8)
    p.passos.append(lambda t: d.pose((0.6, 0.6, z + 0.5), -0.12, (0.12, -0.12), inclina=-PI / 2, cabeca=(0, 0, 0.5), braco_d=(-0.55, 0.15, 0), antebraco_d=(-1.3, 0, 0), braco_e=(-0.1, -0.5, 0)))
    espalha(p, 34, lambda s: (lambda x, y: (x, y, c.altura(x, y) + 0.05))(s.uniform(-2.4, 0.3), -2.4 - abs(s.gauss(0, 0.5))))
    p.peca(pecas.rum(), 2.9, -0.2, c.altura(2.9, -0.2) - 0.05, 0.4, 0.2)
    p.ponto((0.5, -5, z + 5), '#ffd0a0', 420, 1.4)
    p.camera(lambda t: ((0.2, -9.6, z + 3.2), (0.0, -1.5, z + 1.62)), 50)
    neblina(nev, 900)
    return p, 0


def tesouro_tributo():
    """Tributo dos mares: a rainha pirata de braços abertos e os rivais, curvados, entregando ouro."""
    p, mar, nev = cena('tarde', astro=(-0.2, 1, 0.2), luz=0.35)
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    m = videos.Malha('estrado')
    fino.caixote(m, (0, 1.2, z - 0.1), (3.6, 2.8, 1.3), 0.0)
    p.peca([m])
    gente(p, c.altura, 12, 0, 1.0, -PI / 2, dict(braco_d=(-0.7, 1.0, 0), antebraco_d=(-0.5, 0, 0), braco_e=(-0.7, -1.0, 0), antebraco_e=(-0.5, 0, 0), cabeca=(-0.05, 0, 0)), dz=1.25)
    oferta = dict(tronco=(0.5, 0, 0), cabeca=(0.15, 0, 0), braco_d=(-1.5, -0.1, 0), antebraco_d=(-0.3, 0, 0), braco_e=(-1.5, 0.1, 0), antebraco_e=(-0.3, 0, 0))
    for s, quem in ((-1, 6), (1, 3)):
        gente(p, c.altura, quem, s * 3.6, -0.9, PI - 0.25 if s > 0 else 0.25, oferta, (0.35, -0.2))
        p.peca(fino.saco(0.72), s * 2.05, -0.75, z + 0.95, s)
    espalha(p, 220, lambda s: (lambda x, y: (x, y, c.altura(x, y) + 0.05 + 0.7 * math.exp(-(x / 1.2) ** 2 - ((y + 1.5) / 0.6) ** 2) * s.random()))(s.gauss(0, 1.2), -1.4 - abs(s.gauss(0, 0.7))), 0.26)
    p.camera(lambda t: ((0.4, -12.2, z + 3.1), (0, 0, z + 2.35)), 36)
    neblina(nev, 900)
    return p, 0


def tesouro_perdida():
    """Bala perdida: a bala vem na direção de quem olha; ao longe, o clarão do navio que atirou."""
    p, mar, nev = cena('tarde', astro=(-0.5, 1, 0.2), ondas=0.5, centro=(0, 0), rumo=0.5, luz=0.1)
    n = NavioFigura(p, mar, lambda t: dict(x=-9, y=34, rumo=0.1, balanco=1), '06_fantasma', rastro=False)
    b = videos.Malha('bala')
    b.pedra((0, 0, 0), (2.3,) * 3, pecas.FERRO, rugas=0.02, detalhe=3)
    alvo = Vector((4.2, -8, 9.2))
    p.peca([b], *alvo)
    boca = n.matriz(1) @ n.canos[0][1]
    d = alvo - boca
    s = random.Random(3)
    rasto = [dict(t0=0, vida=3, p=boca + d * q + Vector((0, 0, 1.5 * math.sin(PI * q))) + Vector([s.gauss(0, 0.3 + 0.5 * (1 - q)) for _ in range(3)]), v=(0, 0, 0.1), r=s.uniform(0.35, 0.8) * (1.5 - 0.7 * q), cor=s.choice(('#f2ede4', '#d9d2c6', '#ffd9a8'))) for q in (i / 210 for i in range(206))]
    videos.Particulas(p, videos.gota(3), videos.nevoa('fumaca', 0.2, 0.5), rasto + videos.fumaca(0, boca, (0.1, -1, 0.2), 60, 10, (0.6, 1.6), (2, 3.5), sorte=s))
    videos.Particulas(p, videos.gota(2), videos.nevoa('chama', 5, 1.1), videos.fogo(0.85, boca, (0, -1, 0.06), s, 70))
    p.ponto(boca + Vector((0, -3, 1)), '#ffa040', 9000, 1)
    p.camera(lambda t: ((1.5, -25, 7), (0, 0, 9)), 30)
    neblina(nev, 900)
    return p, 1


def tesouro_vazia():
    """Caixa vazia: só um bilhete no fundo do baú, e o capitão de mãos na cabeça."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5))
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    _, tampa = p.peca(pecas.bau(), 1.1, -0.9, z - 0.3, -0.25, 0.4)
    tampa.rotation_euler = (-1.75, 0, 0)
    m = videos.Malha('bilhete')
    m.grade([[(x, y, 0.1 * math.sin(x * 3) + 0.12 * y * y) for x in np.linspace(-0.7, 0.7, 12)] for y in np.linspace(-0.5, 0.5, 8)], '#f2dfae')
    for g in (PI / 4, -PI / 4): m.caixa((0, 0, 0.12), (0.7, 0.13, 0.05), '#c9241c', giro=(0, 0, g))
    o = p.peca([m])[0]
    o.matrix_world = Matrix.Translation((1.05, -1.0, z + 1.75)) @ Matrix.Rotation(-0.25, 4, 'Z') @ Matrix.Rotation(0.85, 4, 'X') @ Matrix.Scale(1.3, 4)
    gente(p, c.altura, CAPITAO, -2.7, 0.1, -0.75, dict(tronco=(0.2, 0, 0), cabeca=(0.18, 0, 0), braco_d=(-2.2, 0.75, 0), antebraco_d=(-1.7, 0, 0), braco_e=(-2.2, -0.75, 0), antebraco_e=(-1.7, 0, 0)))
    o = videos.Malha('pa')
    o.tubo([(0, 0, 0), (0.2, 0, 2.6)], 0.07, pecas.MADEIRA[3])
    o.tubo([(0.2, -0.3, 2.6), (0.2, 0.3, 2.6)], 0.07, pecas.MADEIRA[3])
    p.peca([o], 4.3, 0.6, c.altura(4.3, 0.6) - 0.2)
    p.camera(lambda t: ((0.7, -10.8, z + 5.2), (-0.2, -0.3, z + 1.7)), 36)
    neblina(nev, 900)
    return p, 0


def tesouro_casco():
    """Casco podre: a chalupa presa nas pedras do recife, aberta e adernada."""
    p, mar, nev, n = navio_em('tarde', '01_chalupa', 0.5, (8, -50, 9), (0.5, 0, 13.5), 29, astro=(-0.5, 1, 0.2), ondas=0.6, anda=0, luz=0.2, dano=2, rastro=False, estado={'balanco': 0, 'aderna': 0.3, 'arfa': 0.12, 'afunda': -0.4})
    s = random.Random(8)
    for i, (x, y, k) in enumerate(((7, -7.5, 4.2), (13, -3, 5), (1.5, -9.5, 3.0), (-6, -9, 2.6), (17, 4, 3.6), (-12, -5, 3.0), (10, -12, 2.2))):
        m = videos.Malha(f'rocha{i}')
        m.pedra((0, 0, 0), (k, k * 0.85, k * 0.95), pecas.ROCHA, semente=i, rugas=0.5, topo='#a59c8e', detalhe=3)
        p.peca([m], x, y, 0)
        mar.anel(x, y, k * 0.95, 1.3, 0.95)
    for i in range(9):
        m = videos.Malha(f'lasca{i}')
        m.caixa((0, 0, 0), (s.uniform(2, 4), 0.7, 0.25), pecas.MADEIRA[i % 4])
        mar.boia(p, p.peca([m])[0], s.uniform(-14, 12), s.uniform(-19, -11), 0, s.uniform(0, 3), 0, i)
    neblina(nev, 900)
    return p, 1


def tesouro_motim():
    """Motim: a tripulação encurrala o capitão no convés, sabres apontados, e ele de mãos para o alto."""
    p = Palco(luz=0.85)
    p.ceu([(0, '#ffb070'), (0.1, '#e8805c'), (0.35, '#8a5a86'), (0.7, '#3d3f78'), (1, '#24285a')], Vector((-0.9, 0.4, 0.1)), halo=0.9, disco=12)
    p.sol(Vector((-0.8, -0.3, 0.4)), '#ffb27a', 3.0)
    p.sol(Vector((0.7, -0.6, 0.5)), '#8fa4e6', 1.3, 0.5)
    mar = Mar(p, 0.45, '#1b2f5a', '#6a6f9c', centro=(0, 0), rumo=0.4)
    n = Navio(p, mar, lambda t: dict(x=0, y=0, rumo=0.0, balanco=0.6), rastro=False, recolhidas=True, bandeira=(8, 5))
    z = videos.CHAO
    p.ponto((-2.5, -4.6, z + 5), '#ffd9b0', 420, 1.5)
    cap = Pirata(p, chapeu=True, pai=n.raiz)
    p.passos.append(lambda t: cap.pose((4.3, 0, z), PI + 0.45, (0.12, -0.25), tronco=(-0.2, 0, 0), cabeca=(0.1, 0, 0),
                                       braco_e=(0, -2.3, 0), braco_d=(0, 2.3, 0), antebraco_e=(-0.6, 0, 0), antebraco_d=(-0.6, 0, 0)))
    for x, y, quem, ergue in ((2.0, -0.6, 2, -1.45), (1.9, 1.5, 12, -2.5), (0.5, 0.4, 14, -2.7), (0.4, 2.3, 7, -1.6), (-0.9, 1.2, 0, -2.5)):
        b = Pirata(p, quem, pai=n.raiz)
        p.passos.append(lambda t, b=b, q=(x, y, z), e=ergue, a=math.atan2(-y, 4.3 - x) - 0.3: b.pose(q, a, (0.4, -0.35), tronco=(0.14, 0, 0.1), braco_d=(e, 0.15, 0), antebraco_d=(-0.25, 0, 0), braco_e=(0.3, -0.6, 0), antebraco_e=(-0.5, 0, 0)))
        fino.na_mao(p, b, fino.sabre(), giro=(-PI / 2 if ergue > -2 else -1.1, 0, 0))
    p.camera(lambda t: (n.matriz(t) @ Vector((1.2, -4.45, z + 2.35)), n.matriz(t) @ Vector((1.9, 0.6, z + 2.25))), 16.5)  # de lado: a tripulação à esquerda, o capitão à direita
    neblina('#e89a78', 900)
    return p, 1.0


def tesouro_ressaca():
    """Ressaca: o marujo estirado na areia, cercado de garrafas vazias."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5))
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    d = Pirata(p, 8)
    p.passos.append(lambda t: d.pose((1.9, -0.7, z + 0.5), 0.2, (0.3, -0.1), inclina=-PI / 2, cabeca=(0, 0, 0.5), braco_d=(-0.55, 0.15, 0), antebraco_d=(-1.3, 0, 0), braco_e=(-0.1, -0.5, 0)))
    barril(p, 2.3, 1.9, z - 0.1, 1.0, 0.5)
    for i, (x, y, deita, giro) in enumerate(((-2.1, 0.9, 0, 0), (1.5, -2.0, 1.5, 1.2), (-1.0, -2.3, 1.5, -1.2), (-2.8, 0.1, 0, 2))):
        o = p.peca(pecas.rum())[0]
        o.matrix_world = Matrix.Translation((x, y, c.altura(x, y) + (0.4 if deita else -0.05))) @ Matrix.Rotation(giro, 4, 'Z') @ Matrix.Rotation(deita, 4, 'X') @ Matrix.Scale(0.21, 4)
    p.camera(lambda t: ((-0.6, -6.6, z + 4.6), (-0.1, -0.7, z + 0.6)), 46)
    neblina(nev, 900)
    return p, 0


def tesouro_maldicao():
    """Maldição do ouro: a caveira de olhos verdes no baú e as moedas que viram areia."""
    p, mar, nev = cena('noite', astro=(0.5, 1, 0.34), luz=0.9)
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    _, tampa = p.peca(pecas.bau(), 0, 0.4, z - 0.2, 0, 0.5)
    tampa.rotation_euler = (-1.85, 0, 0)
    p.peca(pecas.ouro(), 0, 0.4, z - 0.25, 0, 0.5)
    p.por(fino.caveira(p, '#e9dcb8', False), 0, 0.3, z + 1.75, 0, 0.42)
    for s in (-1, 1):
        o = videos.Malha('olho')
        o.pedra((0, 0, 0), (0.15,) * 3, '#5dff9a', rugas=0)
        fino.pinta(p.peca([o], s * 0.4, -0.3, z + 1.75 + 1.57)[0], videos.material('olho', '#5dff9a', 14))
    p.ponto((0, -0.9, z + 3.3), '#4dff90', 150, 0.3)
    p.ponto((0, 0.9, z + 2.6), '#3dff80', 260, 0.5)
    s = random.Random(5)
    graos = []
    for _ in range(1500):  # o ouro escorre pela frente do baú e vira areia
        x = s.choice((-1.6, 0.2, 1.7)) + s.gauss(0, 0.2)
        q = s.random()
        graos.append(dict(t0=0, vida=3, p=(x + s.gauss(0, 0.1 + 0.3 * q), -1.45 - 0.5 * q ** 0.5 + s.gauss(0, 0.05), z + 2.3 * (1 - q * q)), r=s.uniform(0.03, 0.07), cor=s.choice(('#f2c04a', '#e2c388', '#d1ad6e'))))
    videos.Particulas(p, videos.gota(), videos.material('areia_solta', None, 0.15, 0.9), graos)
    m = videos.Malha('montes')
    for x in (-1.6, 0.2, 1.7): m.torno([(0, 0.55), (0.25, 0.45), (0.9, 0.08), (1.2, -0.1)], '#e2c388', m=Matrix.Translation((x, -2.1, z)))
    p.peca([m])
    espalha(p, 26, lambda s: (s.gauss(0, 1.9), -2.5 - abs(s.gauss(0, 0.4)), z + 0.08))
    p.camera(lambda t: ((0.9, -12, z + 4.1), (0, 0, z + 2.35)), 39)
    neblina(nev, 900)
    return p, 1


def funil(mar, fundo=15, r0=9, voltas=3.2):
    """Abre um redemoinho no centro do mar: cava a água e pinta a espuma em espiral."""
    cava = lambda x, y: fundo / (1 + (np.hypot(x, y) / r0) ** 2.4)
    altura, atualizar = mar.altura, mar.atualizar
    mar.altura = lambda x, y, t: altura(x, y, t) * (1 - np.exp(-np.hypot(x, y) / 30)) - cava(x, y)
    def espiral(x, y, t):
        r = np.hypot(x, y)
        f = np.sin(np.arctan2(y, x) * 3 + voltas * 5 * np.log(r + 2)) * 0.5 + 0.5
        return 1.05 * f ** 3 * np.exp(-(r / 42) ** 2) + 0.8 * np.exp(-(r / 3.5) ** 2)
    mar.marcas.append(espiral)
    def passo(t):
        atualizar(t)
        n = len(mar.me.vertices)
        co = np.empty(n * 3, 'f4')
        mar.me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        co[:, 2] -= cava(co[:, 0], co[:, 1])
        mar.me.vertices.foreach_set('co', co.ravel())
        mar.me.update()
    return passo


def tesouro_redemoinho():
    """Redemoinho: o navio desce a espiral de água."""
    p, mar, nev = cena('dia', astro=(0.5, 1, 0.5), ondas=0.7, centro=(0, 0), rumo=0.5, luz=0.1)
    p.passos.remove(mar.atualizar)
    p.passos.insert(0, funil(mar))
    a = -2.35
    NavioFigura(p, mar, lambda t: dict(x=math.cos(a) * 19, y=math.sin(a) * 19, rumo=a + PI / 2 + 0.25, balanco=1, aderna=0.16), '03_brigue', rastro=False)
    for i, (r, b) in enumerate(((11, 0.6), (15, 1.7), (24, 0.2), (12, 2.9))):
        x, y = math.cos(b) * r, math.sin(b) * r
        o = videos.Malha(f'resto{i}')
        if i % 2: o.caixa((0, 0, 0), (5, 1.3, 0.4), pecas.MADEIRA[i])
        else: cenario.por_barril_deitado(o, Matrix.Translation((0, 0, -1)) @ Matrix.Rotation(1.3, 4, 'Y'))
        p.peca([o], x, y, float(mar.altura(x, y, 1)) + 0.3, b + 1.5)
    p.camera(lambda t: ((6, -62, 40), (-1.5, -3, 0)), 31)
    neblina(nev, 900)
    return p, 1


def tesouro_netuno():
    """Sopro de Netuno: o rei do mar ergue-se das ondas e empurra a tempestade com o tridente."""
    p, mar, nev = cena('noite', astro=(0.25, 1, 0.42), ondas=1.0, centro=(0, 0), rumo=0.5, luz=1.0, crista=1.5)
    K = 8.5
    corpo = p.vazio()
    corpo.matrix_local = Matrix.Translation((0, 0, -12)) @ Matrix.Scale(K, 4)
    b = Pirata(p, 5, pai=corpo)
    p.passos.append(lambda t: b.pose((0, 0, 0), -PI / 2 - 0.3, tronco=(-0.05, 0, 0.1), braco_d=(-0.9, 0.9, 0), antebraco_d=(-1.2, 0, 0), braco_e=(-1.5, -0.7, 0), antebraco_e=(-0.15, 0, 0)))
    for o in b.arm.children_recursive:
        if o.type == 'MESH':
            for s in o.material_slots:
                q = fino.principal(s.material)
                if q.inputs['Base Color'].links:
                    de = q.inputs['Base Color'].links[0].from_socket
                    s.material.node_tree.links.new(fino.palco.mistura(s.material.node_tree, 0.3, de, '#3fb4c0'), q.inputs['Base Color'])
                q.inputs['Roughness'].default_value, q.inputs['Coat Weight'].default_value = 0.45, 0.25
    tri, cor = p.peca(fino.tridente())[0], p.peca(fino.coroa())[0]
    def segue(t):
        fino.bpy.context.view_layer.update()
        q = b.arm.pose.bones
        mao = b.arm.matrix_world @ q['antebraco_d'].tail
        tri.matrix_world = Matrix.Translation(mao) @ Matrix.Rotation(-0.1, 4, 'Y') @ Matrix.Scale(3.6, 4)
        topo = b.arm.matrix_world @ q['cabeca'].tail
        cor.matrix_world = Matrix.Translation(topo + Vector((0, 0.2, 0.1))) @ Matrix.Rotation(0.1, 4, 'X') @ Matrix.Scale(6.2, 4)
    p.passos.append(segue)
    mar.anel(0, 0, 9, 2.6, 1.0)
    fino.vento(p, [[(8 + i, -7, 9 + i * 1.8), (15, -8 - i, 11 + i * 1.8), (21, -6, 9 + i * 2), (28, -3, 12 + i * 2.2), (38, 0, 10 + i * 2.5)] for i in range(4)], '#dff6ff', 0.14, 0.45)
    p.nuvens([(-60, 130, 40, 15), (46, 140, 44, 17), (-10, 170, 58, 20)], '#8fa6c8', 0.1)
    NavioFigura(p, mar, lambda t: dict(x=26, y=14, rumo=0.3, balanco=1.4, aderna=0.2), '01_chalupa', rastro=False)
    p.ponto((6, -22, 20), '#c8f2ff', 14000, 4)
    p.camera(lambda t: ((3, -54, 7), (5.5, 0, 12)), 33)
    neblina(nev, 700)
    return p, 1


def evento_kraken():
    """Evento Kraken: tentáculos erguem-se do mar escuro e fecham sobre o navio."""
    p = Palco(luz=0.75)
    p.ceu([(0, '#7fb0a8'), (0.12, '#4a7f86'), (0.4, '#24485c'), (1, '#0e2236')], Vector((0.2, 1, 0.5)), cor_sol='#dff5ee', halo=0.7, disco=9)
    p.sol(Vector((0.3, 0.8, 0.6)), '#cfeee6', 2.4)
    p.sol(Vector((-0.6, -0.8, 0.5)), '#6fa0c8', 1.6, 0.5)
    mar = Mar(p, 0.9, '#04242f', '#1f6f78', centro=(0, 0), rumo=0.5, crista=1.5)
    NavioFigura(p, mar, lambda t: dict(x=0, y=0, rumo=0.5, balanco=1.4, aderna=0.22, arfa=0.12), '04_fragata', rastro=False, dano=1)
    for (i, x, y, giro, k) in ((0, 13, 5, 2.9, 0.78), (1, -12, -6, 0.5, 0.7), (1, 3, -13, 1.7, 0.5), (0, -6, 15, -0.9, 0.6)):
        p.peca(cenario.krakens()[i], x, y, 0, giro, k)
    p.camera(lambda t: ((6, -50, 7), (0, 0, 14)), 27)
    neblina('#3f6f78', 500)
    return p, 1.3


def nave(p, mar, nome, x, y, rumo, anda=5.0, **k):
    """Mais um navio na cena, andando para abrir espuma."""
    d, e = (math.cos(rumo), math.sin(rumo)), k.pop('estado', {})
    return NavioFigura(p, mar, lambda t: dict(x=x + d[0] * anda * (t - 1), y=y + d[1] * anda * (t - 1), rumo=rumo, **{'balanco': 1.1, **e}), nome, **k)


def gaivotas(p, lugares, k=1.0):
    for i, (x, y, z) in enumerate(lugares):
        g = p.peca(cenario.gaivota(), x, y, z, 2.5 + i * 0.5, k)
        for o in g[1:]: o.rotation_euler = ((0.3 if o.name.startswith('asa_e') else -0.3) * (-1) ** i, 0, 0)


def chuva(p, caixa=(60, 50, 40), canto=(-30, -40, -2), n=1100, comp=1.6, fio=0.02):
    m, s = fino.Malha('chuva'), random.Random(2)
    for _ in range(n): m.caixa([canto[i] + caixa[i] * s.random() for i in range(3)], (fio, fio, comp), '#ffffff', giro=(0, 0.28, 0))
    o = p.peca([m])[0]
    fino.pinta(o, videos.material('chuva', '#b9d4dc', 0.5))
    o.visible_shadow = False


def pluma(p, x, y, z, alto=8, r=0.5, vento=0.35, cores=('#6b625c', '#8b8078', '#4a4441'), semente=1):
    """Coluna de fumaça que abre e se inclina com o vento."""
    s = random.Random(semente)
    videos.Particulas(p, videos.gota(3), videos.nevoa('fumaca', 0.15, 0.55), [dict(t0=0, vida=3, v=(0, 0, 0.1), r=r * (0.7 + 1.9 * q) * s.uniform(0.7, 1.2), cor=s.choice(cores), p=(x + alto * vento * q ** 1.5 + s.gauss(0, r * (0.3 + q)), y + s.gauss(0, r * (0.3 + q)), z + alto * q)) for q in (i / 90 for i in range(90))])


def evento_ventos():
    """Ventos alísios: o galeão de velas cheias corre com as gaivotas."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5), ondas=0.7, centro=(0, 0), rumo=0.3, luz=0.1, crista=1.3)
    nave(p, mar, '05_galeao', -2, 0, -0.3, 11, estado={'arfa': 0.05, 'aderna': -0.1}, vento=1.3)
    fino.vento(p, [[(-52, 2, 9 + i * 7), (-34, -6, 12 + i * 7), (-14, -13, 9 + i * 6.6), (8, -15, 12 + i * 6), (30, -12, 9 + i * 7), (44, -8, 13 + i * 7)] for i in range(4)], raio=0.16, forca=0.45)
    gaivotas(p, ((-15, -22, 19), (17, -20, 23), (22, -24, 13)), 0.75)
    p.camera(lambda t: ((12, -54, 7), (0, 0, 14)), 31)
    neblina(nev, 900)
    return p, 1


def evento_calmaria():
    """Calmaria: o mar vira espelho, as velas murcham e o navio não sai do lugar."""
    p, mar, nev = cena('tarde', astro=(0.35, 1, 0.3), ondas=0.03, centro=(0, 0), rumo=0.5, luz=0.15, crista=0.1, aspero=0.02)
    nave(p, mar, '02_escuna', 0, 0, 0.35, 0, rastro=False, vento=0.0, estado={'balanco': 0})
    p.camera(lambda t: ((3, -56, 8), (0, 0, 9)), 31)
    neblina(nev, 900)
    return p, 1


def evento_polvora():
    """Pólvora molhada: chove no convés, o barril de pólvora virou sopa e a artilheira se desespera."""
    p, nev, z = conves('noite', luz=1.0)
    gente(p, lambda x, y: z, 7, 0.4, 0.5, -1.1, dict(tronco=(0.12, 0, 0), cabeca=(0.05, 0, 0), braco_d=(-2.3, 0.8, 0), antebraco_d=(-1.5, 0, 0), braco_e=(-2.3, -0.8, 0), antebraco_e=(-1.5, 0, 0)))
    m = videos.Malha('barril_aberto')
    g = Matrix.Translation((2.5, -0.5, z)) @ Matrix.Scale(0.95, 4)
    fino.barril(m, g)
    m.torno([(0.86, 2.36), (0.6, 2.5), (0.25, 2.66), (0, 2.7)], '#23201f', m=g)
    p.peca([m])
    s = random.Random(4)
    po = videos.Malha('poca')
    po.pedra((2.4, -1.6, z + 0.02), (1.5, 0.75, 0.07), '#23201f', rugas=0.25)
    for _ in range(40): po.pedra((2.4 + s.gauss(0, 1), -1.7 + s.gauss(0, 0.45), z + 0.05), (s.uniform(0.03, 0.09),) * 3, '#1b1918', rugas=0.2, detalhe=1)
    p.peca([po])
    agua = videos.Malha('agua')
    for x, y, r in ((0.6, -1.9, 0.8), (4.2, -1.3, 0.9), (1.5, -2.6, 0.7)): agua.pedra((x, y, z + 0.01), (r, r * 0.5, 0.03), '#5f86a8', rugas=0.12)
    o = p.peca([agua])[0]
    fino.pinta(o, videos.material('agua_poca', '#4f7390', 0.05, 0.03))
    for i, (x, y) in enumerate(((-1.6, -0.9), (-1.0, -1.3), (-1.3, -0.5))):
        k = videos.Malha(f'bola{i}')
        k.pedra((x, y, z + 0.32), (0.32,) * 3, pecas.FERRO, rugas=0)
        p.peca([k])
    chuva(p, (12, 7, 7), (-4, -3, z - 0.2), 520, 0.5, 0.009)
    p.ponto((0.4, -4, z + 3.6), '#ffd6a8', 260, 1.0)
    p.ponto((4, -3.5, z + 3.2), '#9fc4ff', 160, 1.2)
    p.camera(lambda t: ((1.3, -4.6, z + 2.5), (1.35, 0.6, z + 1.6)), 20)
    neblina(nev, 900)
    return p, 0


def evento_patrulha():
    """Patrulha da Coroa: o brigue de bandeira azul e branca guarda o forte."""
    p, mar, nev = cena('dia', astro=(-0.7, 1, 0.5), ondas=0.4, centro=(0, 0), rumo=0.5, luz=0.1)
    videos.ilha(p, 40, 62, 34, 24, 3, 5)
    p.peca([pecas.forte()[0]], 36, 58, 5.6, 0.2, 1.25)
    n = nave(p, mar, '03_brigue', -5, 0, -0.35, 6)
    me = n.bandeira.me
    me.materials.clear()
    for nome, cor in (('coroa', '#1f4fa0'), ('cruz', '#f6efe0'), ('ouro_pano', '#f0b93a')): me.materials.append(videos.material(nome, cor))
    me.polygons.foreach_set('material_index', [1 if i // 22 in (4, 5) or i % 22 in (9, 10, 11, 12) else 0 for i in range(len(me.polygons))])
    p.camera(lambda t: ((6, -52, 8), (1, 0, 14)), 31)
    neblina(nev, 900)
    return p, 1


def evento_feira():
    """Feira de contrabando: a tenda listrada na praia e a troca fechada no balcão."""
    p, mar, nev = cena('tarde', astro=(-0.35, 1, 0.2), luz=0.35)
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    p.peca(pecas.mercado(), 0, 2.6, z - 0.1, 0, 0.55)
    gente(p, c.altura, 2, 0.5, 2.2, -PI / 2 - 0.1, dict(braco_d=(-1.1, 0.5, 0), antebraco_d=(-0.6, 0, 0), braco_e=(-1.1, -0.5, 0), antebraco_e=(-0.6, 0, 0)), dz=0.05)
    gente(p, c.altura, 6, -3.0, -1.5, -0.35, dict(braco_d=(-1.3, 0, 0), antebraco_d=(-0.5, 0, 0), braco_e=(-0.3, -0.4, 0), antebraco_e=(-0.9, 0, 0)))
    gente(p, c.altura, 0, 3.0, -1.5, PI + 0.35, dict(braco_e=(-1.3, 0, 0), antebraco_e=(-0.5, 0, 0), braco_d=(-0.3, 0.4, 0), antebraco_d=(-0.9, 0, 0)))
    p.peca(fino.saco(0.55), -1.55, -2.1, z + 1.25, 0.3)
    p.peca(pecas.rum(), 1.55, -2.1, z + 1.2, 0.3, 0.2)
    p.ponto((0, -1.2, z + 4.2), '#ffcf8a', 260, 0.8)
    espalha(p, 30, lambda s: (lambda x, y: (x, y, c.altura(x, y) + 0.05))(s.gauss(0, 1.2), -3 - abs(s.gauss(0, 0.4))), 0.22)
    p.camera(lambda t: ((0.3, -12.5, z + 3.4), (0.1, 0, z + 2.55)), 33)
    neblina(nev, 900)
    return p, 0


def evento_generosa():
    """Maré generosa: a onda recua e deixa baú, barril, garrafa e toras na areia."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5), luz=0.05)
    c = praia(p, mar, fundo=-13)
    z = c.altura(0, 0)
    mar.marcas.append(lambda x, y, t: 0.9 * (np.abs(y - 6 - 1.4 * np.sin(x * 0.4)) < 1.1))
    videos.palmeiras(p, c, ((-20, 0, 1.0), (21, 1, 1.05)))
    _, tampa = p.peca(pecas.bau(), 0, -4.5, c.altura(0, -4.5) - 0.5, 0.2, 0.5)
    tampa.rotation_euler = (-1.3, 0, 0)
    p.peca(pecas.ouro(), 0, -4.5, c.altura(0, -4.5) - 0.2, 0.2, 0.5)
    barril(p, 5.0, -3.6, c.altura(5, -3.6) - 0.2, 1.5, 0.4)
    barril(p, -6.2, -5.4, c.altura(-6.2, -5.4) + 1.2, 1.4, 1.1, PI / 2)
    p.peca(pecas.rum(), 4.4, -7.2, c.altura(4.4, -7.2) - 0.1, 0.3, 0.36)
    p.peca(pecas.ferro(), 7.8, -5.6, c.altura(7.8, -5.6) - 0.1, 0.5, 0.33)
    espalha(p, 60, lambda s: (lambda x, y: (x, y, c.altura(x, y) + 0.05))(s.gauss(0, 2.8), -7.3 - abs(s.gauss(0, 0.7))), 0.3)
    p.camera(lambda t: ((1.5, -21, z + 5), (0.6, -4, z + 3.5)), 38)
    neblina(nev, 900)
    return p, 0.5


def evento_mares():
    """Mapas trocados: o mapa do capitão cheio de X vermelhos, com a bússola doida ao lado."""
    p = Palco('AgX', 1.3)
    p.ceu([(0, '#3a2a20'), (1, '#8a6a4a')])
    m = fino.Malha('mesa')
    m.caixa((0, 0, -2), (240, 200, 1), '#1d120c')
    fino.tabuas(m, -90, 90, -70, 80, larg=9)
    p.peca([m])
    p.peca(cenario.mapa_pergaminho(), 0, 0, 0.2, 0.08, 1)
    for i, (x, y, r) in enumerate(((-13, 7, 0.3), (-12, -11, 0.1), (12, 11, -0.2), (1, -2, 0.5))):
        o = videos.Malha(f'x{i}')
        for g in (PI / 4, -PI / 4): o.caixa((0, 0, 1.6), (7.5, 1.5, 0.7), '#d4261c', giro=(0, 0, g + r))
        p.peca([o], x, y, 0)
    p.peca(cenario.rosa_ventos(), 25, -17, 1.2, 0.7, 0.17)
    p.peca(cenario.luneta(), -19, -22, 1.2, 0.35, 1.0)
    espalha(p, 26, lambda s: (28 + s.gauss(0, 4), 13 + s.gauss(0, 4), 0.4), 1.6, monte=1.5)
    p.sol(Vector((-0.5, 0.3, 0.8)), '#ffd9a0', 3.0, 0.08)
    p.ponto((20, -20, 30), '#ffb765', 30000, 4)
    p.camera(lambda t: ((3, -50, 47), (0.5, -2.5, 0)), 36)
    return p, 0


def evento_tormenta():
    """Tormenta: a tromba d'água do vídeo, num relâmpago, com o navio na frente."""
    antigo, videos.Navio = videos.Navio, lambda p, mar, andar, mastros=0, **k: NavioFigura(p, mar, andar, '02_escuna', rastro=False, **k)
    p = videos.tempestade()
    videos.Navio = antigo
    p.camera(lambda t: ((-9, -38, 10), (-7, 40, 23)), 21)
    return p, 0.62


def missao_frota():
    """Almirante: três navios em formação vindo para quem olha."""
    p, mar, nev = cena('dia', astro=(0.2, 1, 0.5), ondas=0.5, centro=(0, 0), rumo=0.5, luz=0.1, crista=1.2)
    nave(p, mar, '05_galeao', 0, 2, -1.05, 7)
    nave(p, mar, '03_brigue', -25, 24, -1.0, 7)
    nave(p, mar, '04_fragata', 27, 24, -1.15, 7)
    gaivotas(p, ((-15, -14, 21), (15, -12, 25)), 0.7)
    p.camera(lambda t: ((4, -58, 11), (0, 0, 13)), 31)
    neblina(nev, 900)
    return p, 1


def missao_armada():
    """Nau capitânia: o couraçado de perto, canhões à mostra, no fim da tarde."""
    p, mar, nev = cena('tarde', astro=(0.35, 1, 0.22), ondas=0.55, centro=(0, 0), rumo=0.5, luz=0.25, crista=1.2)
    nave(p, mar, '08_couracado', 0, 0, -0.35, 7)
    p.ponto((10, -34, 16), '#ffe0b0', 22000, 5)
    p.camera(lambda t: ((12, -48, 5), (0, 0, 13.5)), 33)
    neblina(nev, 900)
    return p, 1


def missao_imperio():
    """Império de areia: três ilhas, cada uma com a bandeira do capitão."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5), ondas=0.25, centro=(0, 0), rumo=0.5, luz=0.1)
    for i, (x, y, rx, ry) in enumerate(((1, -14, 15, 10), (-25, 17, 14, 10), (27, 19, 14, 10))):
        videos.ilha(p, x, y, rx, ry, i + 2, 3.2)
        mar.anel(x, y, (rx + ry) / 2 * 1.06, 1.8, 0.9)
        h = 4.1
        m = fino.Malha(f'mastro{i}')
        m.tubo([(x, y, h - 1), (x, y, h + 13)], [0.42, 0.28], pecas.ESCURA, lados=12)
        m.pedra((x, y, h + 13.3), (0.7,) * 3, pecas.OURO, rugas=0)
        p.peca([m])
        videos.Bandeira(p, None, x, y, h + 12.6, 10.5, 6.6)
        for dx, dy, k in ((6.5, 2, 0.62), (-7.5, 2.5, 0.55), (4.2, 4.5, 0.5)): p.peca([pecas.palmeira_a, pecas.palmeira_b][i % 2](), x + dx, y + dy, h - 1.4, i + dx, k)
        p.peca([pecas.cabana, pecas.cabana, pecas.farol][i](), x + 4.4 if i < 2 else x + 5, y - 2.4, h - 0.9, 0.25, 0.42 if i < 2 else 0.5)
        for dx, dy in ((-4, -3), (-2, 4)): p.peca(pecas.arbusto(), x + dx, y + dy, h - 0.9, dx, 0.5)
    p.camera(lambda t: ((3, -68, 36), (1, 0, 4)), 33)
    neblina(nev, 900)
    return p, 1


def missao_fortaleza():
    """Toma-fortaleza: o forte da caveira em chamas e a capitã à frente, de sabre erguido."""
    p, mar, nev = cena('tarde', astro=(-0.5, 1, 0.16), luz=0.25)
    c = praia(p, mar, fundo=20)
    z = c.altura(0, 0)
    p.peca([pecas.forte()[0]], 3, 15, z - 0.4, 0.0, 0.62)
    videos.Bandeira(p, None, 2.1, 15.9, z + 15, 6, 3.8)
    videos.palmeiras(p, c, ((-16, 12, 0.85), (20, 12, 0.9)))
    s = random.Random(2)
    for x, y, h in ((-2.5, 9.6, 5.6), (8.5, 9.6, 5.6)):
        pluma(p, x, y, z + h + 0.6, 8, 0.5, semente=int(x))
        videos.Particulas(p, videos.gota(2), videos.nevoa('chama', 5, 1.1), videos.fogo(0.9, (x, y, z + h), (0, 0, 1), s, 40, 9, (0.25, 0.7)))
        p.ponto((x, y - 1.5, z + h + 0.5), '#ff8a3a', 700, 0.8)
    gente(p, c.altura, 0, -2.5, -3.6, -1.05, dict(ALEGRE, braco_e=(-0.5, -0.5, 0), antebraco_e=(-0.8, 0, 0)))
    gente(p, c.altura, 3, 4.0, -2.6, -1.8, ALEGRE)
    p.ponto((-2, -8, z + 4.5), '#ffe0b8', 420, 1.4)
    p.camera(lambda t: ((-0.6, -13.5, z + 2.3), (0.4, 0, z + 3.5)), 30)
    neblina(nev, 900)
    return p, 1.1


def missao_fartura():
    """Porão cheio: madeira, ferro, rum e ouro empilhados à luz da lanterna."""
    p = Palco('AgX', 2.7)
    fundo_escuro(p)
    m = fino.Malha('piso')
    fino.tabuas(m, -30, 30, -20, 14)
    p.peca([m])
    p.peca(pecas.madeira(), -6.6, 6.5, 0, 0.15, 0.95)
    barril(p, 4.2, 7.5, 0, 2.5, 0.3)
    barril(p, 10.2, 7.0, 0, 2.5, 1.2)
    barril(p, 7.2, 7.4, 6.0, 2.1, 0.8)
    p.peca(pecas.ferro(), -7.2, -1.6, 0, 0.4, 0.72)
    p.peca(pecas.rum(), 6.4, -0.8, 0, 0.2, 0.85)
    p.peca(pecas.rum(), 9.0, 0.6, 0, 1.2, 0.85)
    _, tampa = p.peca(pecas.bau(), 0, 0.2, 0, -0.08, 0.72)
    tampa.rotation_euler = (-1.5, 0, 0)
    p.peca(pecas.ouro(), 0, 0.2, 0.3, -0.08, 0.72)
    espalha(p, 90, lambda s: (s.gauss(0.3, 3.4), -4.2 - abs(s.gauss(0, 0.9)), 0.1), 0.45, monte=0.4)
    p.peca(cenario.lanterna(), -12, 2.5, 0, 0.2, 0.34)
    p.ponto((-9, -5, 9), '#ffb050', 2400, 1.0)
    p.ponto((7, -8, 11), '#ffc98a', 2200, 1.5)
    p.camera(lambda t: ((1, -27, 10.5), (0, 0, 4.9)), 39)
    return p, 0


def missao_cacador():
    """Pá incansável: o capitão ao lado da cova, com um baú desenterrado e outro ainda preso na areia."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5))
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    m = fino.Malha('montes')
    for x, y, r, h in ((-0.2, 2.9, 2.6, 1.3), (4.6, 1.4, 1.5, 0.8), (-4.9, 1.2, 1.5, 0.7)): m.pedra((x, y, z - 0.2), (r, r * 0.7, h), '#e6c47e', rugas=0.18, liso=True)
    m.pedra((1.5, -1.0, z - 0.12), (2.9, 1.7, 0.28), '#b98f52', rugas=0.1, liso=True)
    p.peca([m])
    _, tampa = p.peca(pecas.bau(), 1.9, 0.2, z - 0.5, -0.25, 0.36)
    tampa.rotation_euler = (-1.25, 0, 0)
    p.peca(pecas.ouro(), 1.9, 0.2, z - 0.3, -0.25, 0.36)
    o = p.peca(pecas.bau())
    o[0].matrix_world = Matrix.Translation((4.6, -1.6, z - 0.75)) @ Matrix.Rotation(-0.6, 4, 'Z') @ Matrix.Rotation(0.3, 4, 'Y') @ Matrix.Scale(0.24, 4)
    espalha(p, 46, lambda s: (lambda x, y: (x, y, c.altura(x, y) + 0.12))(1.2 + s.gauss(0, 1.2), -1.8 - abs(s.gauss(0, 0.5))), 0.22)
    b = gente(p, c.altura, CAPITAO, -2.2, -0.9, -0.95, dict(braco_d=(-1.15, 0.35, 0), antebraco_d=(-0.5, 0, 0), braco_e=(-0.5, -0.7, 0), antebraco_e=(-1.5, 0, 0)))
    pa = p.peca(fino.pa())[0]
    def segue(t):
        fino.bpy.context.view_layer.update()
        mao = b.arm.matrix_world @ b.arm.pose.bones['antebraco_d'].tail
        pa.matrix_world = Matrix.Translation((mao.x - 0.05, mao.y - 0.05, z + 0.1)) @ Matrix.Rotation(-0.06, 4, 'Y') @ Matrix.Scale(0.95, 4)
    p.passos.append(segue)
    p.camera(lambda t: ((0.9, -10.8, z + 3.7), (1.0, 0, z + 1.6)), 34)
    neblina(nev, 900)
    return p, 0


def missao_terror():
    """Terror dos mares: a proa do navio negro avança e, atrás, o rival afunda em chamas."""
    p, mar, nev = cena('noite', astro=(-0.45, 1, 0.34), ondas=0.7, centro=(0, 0), rumo=0.5, luz=0.9, crista=1.3)
    nave(p, mar, '06_fantasma', -9, 0, -0.75, 8)
    nave(p, mar, '03_brigue', 27, 34, 2.6, 0, rastro=False, dano=2, estado={'aderna': 0.5, 'arfa': -0.35, 'afunda': -5})
    s = random.Random(3)
    for x, y, h in ((22, 30, 5), (28, 31, 9), (33, 33, 4)):
        videos.Particulas(p, videos.gota(2), videos.nevoa('chama', 5, 1.1), videos.fogo(0.75, (x, y, h), (0, 0, 1), s, 70, 16, (0.5, 1.6)))
        videos.Particulas(p, videos.gota(3), videos.nevoa('fumaca', 0.1, 0.5), videos.fumaca(-1, (x, y, h + 4), (0.2, 0, 1), 40, 11, (1.2, 3), (3, 5), cores=('#4a4441', '#5d534c', '#35302e'), sorte=s))
    p.ponto((27, 24, 12), '#ff8a3a', 30000, 3)
    p.ponto((4, -26, 14), '#a8f0d8', 9000, 4)
    p.camera(lambda t: ((6, -50, 7), (3, 0, 13)), 30)
    neblina(nev, 700)
    return p, 1


def missao_feirante():
    """Bom de lábia: dois piratas fecham negócio sobre um barril, ouro de um lado e rum do outro."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5))
    c = praia(p, mar)
    mato(p, c)
    z = c.altura(0, 0)
    barril(p, 0, -0.6, z - 0.1, 0.72, 0.3)
    p.peca(pecas.rum(), 0.32, -0.7, z + 1.6, 0.4, 0.16)
    p.peca(fino.saco(0.34), -0.38, -0.75, z + 1.6, 0.4)
    gente(p, c.altura, 2, -1.75, -0.3, -0.35, dict(braco_d=(-1.25, -0.1, 0), antebraco_d=(-0.35, 0, 0), braco_e=(-0.4, -0.7, 0), antebraco_e=(-1.3, 0, 0), cabeca=(0, 0, -0.2)))
    gente(p, c.altura, 8, 1.75, -0.3, PI + 0.35, dict(braco_e=(-1.2, 0.1, 0), antebraco_e=(-0.4, 0, 0), braco_d=(-0.8, 0.9, 0), antebraco_d=(-0.9, 0, 0), cabeca=(0, 0, 0.2)))
    espalha(p, 24, lambda s: (lambda x, y: (x, y, c.altura(x, y) + 0.05))(s.gauss(-0.6, 0.8), -1.9 - abs(s.gauss(0, 0.3))), 0.16)
    m = videos.Malha('caixotes')
    fino.caixote(m, (4.2, 1.4, z - 0.1), (2, 1.8, 1.6), 0.3)
    fino.caixote(m, (-4.2, 1.5, z - 0.1), (1.9, 1.8, 1.5), -0.3)
    p.peca([m])
    p.camera(lambda t: ((0.2, -7.6, z + 2.9), (0, 0, z + 1.65)), 36)
    neblina(nev, 900)
    return p, 0


def missao_trovao():
    """Sem medo de trovão: o junco atravessa a borda da tempestade entre dois raios."""
    p = Palco('AgX', 0.9)
    p.ceu([(0, '#8fb0b4'), (0.08, '#5d7f8e'), (0.3, '#2c4356'), (1, '#131f2e')])
    p.sol(Vector((-0.5, -0.7, 0.6)), '#d8ecff', 2.6, 0.3)
    p.sol(Vector((0.4, 0.8, 0.5)), '#ffe0a8', 2.2, 0.2)
    mar = Mar(p, 1.5, '#04242f', '#2a8a8a', centro=(0, 0), rumo=-0.4, crista=1.5)
    nave(p, mar, '07_junco', 0, 0, -0.4, 9, estado={'balanco': 1.5, 'aderna': -0.14, 'arfa': 0.12})
    p.nuvens([(-70, 130, 62, 26), (10, 150, 70, 30), (80, 140, 60, 26), (-130, 190, 80, 34), (140, 190, 76, 34)], '#3a4a5a', 0.05)
    luz = videos.material('raio', '#dcecff', 14)
    for i, (x, y, k) in enumerate(((-25, 60, 3), (29, 55, 5))):
        o = videos.raio((x + 6, y, 52), (x, y, 0), k).objeto()
        fino.pinta(o, luz)
        o.visible_shadow = False
        p.ponto((x, y - 8, 24), '#cfe4ff', 60000, 4)
    chuva(p, (80, 50, 44), (-40, -36, -2), 900, 1.5, 0.018)
    p.camera(lambda t: ((8, -50, 6), (0, 0, 14)), 30)
    neblina('#5d7f8e', 600)
    return p, 1
