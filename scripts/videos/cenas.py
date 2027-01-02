"""As cenas dos vídeos. Cada função monta tudo e devolve o Palco; o tempo vai de 0 a 5 segundos."""
import math
import random

import numpy as np
from mathutils import Matrix, Vector

import malha
import navio as galeao
import pecas
from malha import Malha
from palco import (PI, Bandeira, Cabo, Chao, Mar, Navio, NavioFigura, Palco, Particulas, Pirata, catenaria, entre, fumaca, gota, lasca, material, moeda, neblina,
                   nevoa, respingo, suave, tricornio)

CHAO = galeao.CONVES + 0.05  # altura do convés


def ilha(palco, x, y, rx, ry, semente=1, alto=3.0):
    """Ilha de areia com miolo verde e pedras na beira."""
    m = Malha('ilha', semente=semente)
    m.pedra((x, y, -alto * 0.25), (rx, ry, alto), pecas.AREIA, semente=semente, rugas=0.22, detalhe=5, liso=True, varia=0.03)
    m.pedra((x, y + ry * 0.12, 0), (rx * 0.8, ry * 0.74, alto * 1.35), '#6fae4c', semente=semente + 3, rugas=0.3, detalhe=5, liso=True, varia=0.08)
    s = random.Random(semente)
    for i in range(16):
        a = s.uniform(PI, 2 * PI) if i < 11 else s.uniform(0, PI)
        k = s.uniform(1.2, 3.4)
        m.pedra((x + math.cos(a) * rx * 1.0, y + math.sin(a) * ry * 1.0, 0.2), (k, k * 0.9, k * 0.9), pecas.ROCHA, semente=i, topo='#a59c8e', detalhe=2)
    return m.objeto()


# ------------------------------------------------------------------ vitória

def abertura():
    """Ao nascer do sol, o capitão aponta o sabre na proa; a câmera abre até o galeão inteiro e a tripulação vibra."""
    p = Palco()
    dir_sol = Vector((0.9, 0.5, 0.16))
    p.ceu([(0, '#ffdfa0'), (0.06, '#ffc98a'), (0.2, '#f2b3a0'), (0.45, '#8fb4d6'), (1, '#3f78b8')], dir_sol, halo=1.1, disco=12)
    p.sol(Vector((0.8, 0.45, 0.4)), '#ffd598', 2.7)
    p.sol(Vector((-0.4, -0.9, 0.6)), '#ffe6cc', 2.2, 0.4)
    mar = Mar(p, 0.45, '#0a5c74', '#45b3ae', centro=(0, 0), rumo=0.3, aspero=0.09)
    p.nuvens([(520, 260, 120, 50), (640, -40, 150, 64), (560, -330, 110, 52), (760, 120, 80, 30), (420, 520, 90, 40)], '#fff0e0', 0.35)
    ilha(p, 150, 95, 40, 20, 3, 4)
    n = Navio(p, mar, lambda t: dict(x=-12 + 3.2 * t, y=0, rumo=0.0, balanco=1.1), bandeira=(9.6, 6))
    cap = Pirata(p, chapeu=True, pai=n.raiz)
    def capitao(t):
        g, sobe = math.sin(t * 2.2), suave(0.3, 1.3, t)  # ergue o sabre e aponta o rumo
        cap.pose((8.6, -1.7, 7.0), -0.3, (0.2, -0.2), tronco=(-0.1, 0, 0.18), cabeca=(-0.14 - 0.03 * g, 0, -0.14), quadril=(0, 0, 0.05),
                 braco_d=(entre(-0.3, -2.0, sobe) + 0.05 * g, 0.2, 0), antebraco_d=(entre(-0.8, -0.1, sobe), 0, 0), braco_e=(0.1, -0.75, 0), antebraco_e=(-1.5, 0, 0))
    p.passos.append(capitao)
    for i, (x, y, z, quem) in enumerate(((6.9, 2.0, 7.0, 2), (2.6, -3.4, CHAO, 0), (-1.2, -3.5, CHAO, 14), (-3.2, 1.6, CHAO, 8))):
        b = Pirata(p, quem, pai=n.raiz)
        p.passos.append(lambda t, b=b, q=(x, y, z), i=i: b.atuar('comemorar' if t > 2.5 + i * 0.12 else 'parado', q, 0.15 - 0.1 * i, t, i * 0.23))
    def cam(t):
        m, k = n.matriz(t), suave(0.9, 5, t)
        olho = Vector((entre(15.8, 31, k), entre(-4.1, -29, k), entre(8.6, 9.5, k)))  # começa à frente da proa, livre da vela de estai
        alvo = Vector((entre(8.6, 2.5, k), entre(-1.7, 0, k), entre(9.25, 13.0, k)))
        return m @ olho, m @ alvo, entre(52, 25, k)
    p.camera(cam)
    neblina('#ffdcae', 900)
    return p


def vitoria():
    """O navio entra no porto de manhã; no cais, o baú se abre e a tripulação festeja."""
    p = Palco()
    dir_sol = Vector((-0.75, 0.6, 0.3))
    p.ceu([(0, '#ffe3b0'), (0.06, '#ffd9a0'), (0.2, '#a9dbe6'), (0.55, '#4fa6d8'), (1, '#2f7fc0')], dir_sol, halo=0.9, disco=12)
    p.sol(Vector((-0.75, -0.35, 0.55)), '#ffe0ae', 3.3)
    mar = Mar(p, 0.32, '#06566a', '#2bb3ac', centro=(6, -10), rumo=-0.4, aspero=0.08)
    p.nuvens([(-260, 620, 110, 46), (40, 700, 150, 60), (330, 640, 105, 50), (-80, 800, 90, 34), (210, 820, 80, 30)], '#fff6ea', 0.35)
    # porto ao fundo
    ilha(p, 42, 74, 62, 26, 2, 4)
    ilha(p, -74, 96, 26, 15, 5, 3)
    for raio, x, y in ((1, -74, 96),): mar.anel(x, y, 27, 2.5, 0.5)
    p.peca(pecas.farol(), -72, 92, 3, 0.4, 1.35)
    p.peca([pecas.forte()[0]], 52, 76, 4.6, 0.25, 1.15)
    Bandeira(p, None, 50, 77.5, 33.5, 11, 6.4, cor='#cf3b33')
    p.peca(pecas.mercado(), 20, 62, 4.2, 0.15, 0.95)
    for x, y, g, k in ((80, 62, 0.5, 0.9), (70, 60, -0.4, 0.85), (4, 68, 0.2, 0.85)): p.peca(pecas.cabana(), x, y, 3.8, g, k)
    for i, (x, y, k) in enumerate(((-4, 60, 0.9), (10, 74, 1.1), (32, 58, 0.8), (37, 82, 1.15), (67, 76, 1.1), (88, 70, 1), (-82, 92, 0.8), (-64, 98, 0.9), (28, 84, 1.2))):
        p.peca([pecas.palmeira_a, pecas.palmeira_b][i % 2](), x, y, 3, i * 1.3, k)
    for i in range(3): p.peca(pecas.cais(), 24 - i * 0.2, 40 - i * 21, 0, -PI / 2, 1)
    # navio
    def anda(t):
        k = 1 - (1 - min(1, t / 5)) ** 2.0
        return dict(x=entre(-52, -3, k), y=entre(34, 12, k), rumo=-0.42 - 0.1 * k)
    n = Navio(p, mar, anda, bandeira=(9.6, 6))
    for i, (x, y) in enumerate(((7.5, -1.9), (2.6, -3.6), (-1.5, -3.5), (8.5, 1.6), (-3, 1.5))):
        z = 7.0 if x > 7 else CHAO
        b = Pirata(p, i, ('#f1e6d0', '#4f86a8', '#c9563c', '#e7d7a6', '#6f9a58')[i], pai=n.raiz)
        p.passos.append(lambda t, b=b, x=x, y=y, z=z, i=i: b.festejar((x, y, z), -1.1, t, i * 1.3))
    # cais da frente, com o baú
    cais = Malha('cais_frente', semente=9)
    for i in range(16): cais.caixa((4 + i * 1.5, -27, 2.2 + 0.04 * (i % 2)), (1.4, 15 - 0.5 * (i % 3), 0.45), pecas.TABUA[i * 3 % 4], giro=(0, 0, 0.012 * (i % 3 - 1)), varia=0.07)
    for x in (4, 11, 18, 26): cais.tubo([(x, -19.6, -3), (x, -19.6, 4.3)], [0.62, 0.55], pecas.MADEIRA[1], lados=9, liso=False)
    for x in (4, 11, 18, 26): cais.torno([(0.68, 0), (0.68, 0.35), (0, 0.5)], pecas.CORDA, lados=9, m=Matrix.Translation((x, -19.6, 4.2)))
    cais.objeto()
    bx, by, bk = 19.2, -22.6, 0.4
    bau, tampa = p.peca(pecas.bau(), bx, by, 2.45, 0.5, bk)
    p.peca(pecas.ouro(), bx, by, 2.35, 0.5, bk)
    abre = lambda t: suave(1.5, 2.5, t) + 0.08 * math.sin(max(0, t - 2.5) * 9) * math.exp(-max(0, t - 2.5) * 4)
    p.passos.append(lambda t: setattr(tampa, 'rotation_euler', (-1.75 * abre(t), 0, 0)))
    brilho = p.ponto((bx - 0.3, by - 0.9, 6.2), '#ffc24a', 0, 1)
    p.passos.append(lambda t: setattr(brilho.data, 'energy', 420 * abre(t) * (0.9 + 0.1 * math.sin(t * 20))))
    s = random.Random(4)
    ouro = [dict(t0=2.0 + 2.9 * s.random() ** 2, vida=s.uniform(1.3, 2.2), p=(bx + s.uniform(-1, 1), by, 4.8), v=(s.uniform(-3, 3), s.uniform(-2.5, 2), s.uniform(6, 11)), g=11, r=s.uniform(0.2, 0.32), gira=s.uniform(6, 14), cor=s.choice(('#ffc93c', '#ffdd70', '#f2a91e'))) for _ in range(64)]
    Particulas(p, moeda(), material('ouro_solto', None, 0.12, 0.35), ouro, liso=False)
    # fogos sobre o porto
    fogos = []
    for t0, x, y, z, cor in ((1.3, 20, 88, 62, '#ffd24a'), (2.0, -34, 96, 72, '#ff6a4a'), (2.7, 54, 90, 76, '#7fe0ff'), (3.3, 0, 92, 84, '#ffe9a0'), (3.9, 34, 88, 64, '#ff8a5a'), (4.3, -20, 92, 60, '#9affb0')):
        for i in range(70):
            d = Vector([s.gauss(0, 1) for _ in range(3)]).normalized()
            for eco in range(3): fogos.append(dict(t0=t0 + eco * 0.05, vida=1.5 - eco * 0.1, p=(x, y, z), v=d * s.uniform(25, 29), freio=2.1, g=3, r=0.55 - eco * 0.14, cor=cor))
    Particulas(p, gota(), material('fogos', None, 1.6), fogos)
    confete = [dict(t0=s.uniform(-2, 4), vida=3.5, p=(s.uniform(-16, 24), s.uniform(-20, 12), s.uniform(13, 24)), v=(s.uniform(-1, 2), s.uniform(-1, 1), -3.2), r=s.uniform(0.14, 0.26), gira=s.uniform(5, 10), cor=s.choice(('#ffd24a', '#e5533d', '#3fa7d6', '#fff3dc', '#58b368'))) for _ in range(320)]
    Particulas(p, lasca(), material('confete', None, 0.2), confete, liso=False)
    p.camera(lambda t: ((entre(24, 24.6, suave(0, 5, t)), entre(-38, -41.5, suave(0, 5, t)), entre(7.4, 9.6, suave(0, 5, t))), (entre(3, 4.5, suave(0, 5, t)), 4, entre(10, 11.6, suave(0, 5, t)))), 23)
    neblina('#ffe3b8', 900)
    return p


# ------------------------------------------------------------------ derrota

def derrota():
    """Pôr do sol. O navio afunda de popa; no fim restam o mastro e a bandeira."""
    p = Palco('AgX', 0.45)
    dir_sol = Vector((0.2, 1, 0.075))
    p.ceu([(0, '#ff9a4d'), (0.05, '#ff7e45'), (0.16, '#d4506a'), (0.38, '#6b3a78'), (0.75, '#2a2a5c'), (1, '#181d42')], dir_sol, '#ffc27a', halo=1.5, disco=22)
    p.sol(Vector((0.25, 1, 0.16)), '#ff9c5a', 4.0)
    p.sol(Vector((-0.5, -0.8, 0.5)), '#8f86d8', 1.1, 0.5)
    mar = Mar(p, 0.5, '#101b3c', '#53507e', centro=(0, -25), rumo=-1.2, aspero=0.14, espuma='#ffd9c0', crista=0.7)
    p.nuvens([(-240, 620, 64, 40), (150, 720, 96, 56), (330, 640, 60, 36), (-90, 760, 120, 44)], '#c86f7c', 0.12)
    def desce(t): return suave(0, 5, 0.35 + t * 0.95)
    def anda(t):
        k = desce(t)
        return dict(x=0, y=0, rumo=0.42, afunda=entre(0.6, 22.6, k), arfa=0.06 + 0.3 * math.sin(PI * min(1, k * 1.05)) * 0.9 + 0.1 * k, aderna=-0.08 - 0.14 * k, balanco=1 - 0.6 * k)
    n = Navio(p, mar, anda, dano=2, vento=lambda t: entre(0.9, 0.6, t / 5), rastro=False, bandeira=(9.6, 6))
    # redemoinho de espuma onde o casco entra na água
    mar.marcas.append(lambda x, y, t: 0.85 * desce(t) * np.exp(-((np.hypot(x * 0.8, y) - 5 - 6 * desce(t)) / 3.2) ** 2) * (1 - 0.55 * suave(3.6, 5, t)))
    s = random.Random(7)
    bolhas = []
    for i in range(150):
        t0 = s.uniform(-0.5, 4.4)
        a, r = s.uniform(0, 2 * PI), s.uniform(1, 11)
        bolhas.append(dict(t0=t0, vida=s.uniform(0.5, 1.1), p=(math.cos(a) * r, math.sin(a) * r * 0.7, 0), v=(0, 0, s.uniform(2, 6)), g=9, r=s.uniform(0.12, 0.38), cor=s.choice(('#ffe3cf', '#ffc9a8', '#f4b6a0'))))
    Particulas(p, gota(), material('agua_solta', None, 0.1, 0.3), bolhas)
    # o que sobrou, boiando
    for i, (f, x, y, k) in enumerate(((pecas.barril, 8, -24, 0.3), (pecas.barril, -13, -12, 0.32), (pecas.madeira, 12, -8, 0.35), (pecas.barril, 3.5, -31, 0.28))):
        o = p.peca(f(), 0, 0, 0, 0, k)[0]
        mar.boia(p, o, x, y, 3 * k, i * 1.1, 0.12, i * 2, (0.25 * (-1) ** i, -0.25))
        mar.anel(x, y, 1.4, 0.8, 0.5)
    for i in range(7):
        t = Malha('tabua', semente=i)
        t.caixa((0, 0, 0), (s.uniform(2.5, 5), 0.7, 0.25), pecas.TABUA[i % 4], chanfro=0.1)
        mar.boia(p, t.objeto(), s.uniform(-18, 16), s.uniform(-26, -5), 0, s.uniform(0, 3), 0.1, i, (s.uniform(-0.4, 0.4), -0.2))
    c = Malha('chapeu')
    tricornio(c, Matrix.Scale(1.25, 4))
    c.pedra((1.15, 0, 0.9), (0.1, 0.5, 0.6), '#f4ead2', rugas=0.1, detalhe=1, liso=True)
    mar.boia(p, c.objeto(), -4.6, -32, 0.1, 0.8, 0.14, 1, (0.5, 0.15))
    # gaivotas longe
    import cenario
    for i in range(4):
        g = p.peca(cenario.gaivota(), 0, 0, 0, 0, 0.55)
        def voa(t, g=g, i=i):
            a = t * 0.35 + i * 1.7
            g[0].location = (math.cos(a) * (16 + i * 4) + 4, 14 + math.sin(a) * 9, 27 + i * 2.4 + math.sin(t + i))
            g[0].rotation_euler = (0, 0, a + PI / 2)
            b = math.sin(t * 7 + i) * 0.5
            for o in g[1:]: o.rotation_euler = (b if o.name.startswith('asa_e') else -b, 0, 0)
        p.passos.append(voa)
    p.camera(lambda t: ((entre(-11, -6, suave(0, 5, t)), entre(-54, -45, suave(0, 5, t)), entre(6.5, 3.4, suave(0, 5, t))), (entre(1, 1.5, suave(0, 5, t)), 0, entre(14.5, 6.4, suave(0.2, 5, t)))), 30)
    neblina('#f08a58', 1100)
    return p


# ------------------------------------------------------------------ abordagem

def abordagem():
    """Dois navios lado a lado: voam os ganchos, a tripulação salta e começa a luta."""
    p = Palco(luz=0.3)
    p.ceu([(0, '#ffe2b4'), (0.08, '#f0c08c'), (0.3, '#7fa9b8'), (0.7, '#3f6f92'), (1, '#2c5277')], Vector((-1, 0.5, 0.3)), halo=0.8, disco=10)
    p.sol(Vector((-0.1, -0.75, 0.75)), '#ffe2b4', 3.2)
    p.sol(Vector((0.9, 0.5, 0.4)), '#8fb6dc', 1.2, 0.5)
    mar = Mar(p, 0.5, '#07404f', '#1f8f94', centro=(6, 5), rumo=0.2)
    p.nuvens([(-420, 160, 90, 46), (-460, -120, 120, 56), (-400, 330, 110, 40), (-500, 20, 150, 50)], '#ffeeda', 0.3)
    aperta = lambda t: suave(0.9, 3.0, t)  # os cabos puxam um casco contra o outro
    nosso = Navio(p, mar, lambda t: dict(x=-1, y=-7.2 + 0.7 * aperta(t), rumo=0.0, balanco=0.6), rastro=False, recolhidas=True, bandeira=(8, 5))
    deles = Navio(p, mar, lambda t: dict(x=2, y=7.6 - 1.1 * aperta(t), rumo=0.0, balanco=0.6, aderna=0.03 * aperta(t)), rastro=False, recolhidas=True, dano=1, bandeira=(8, 5))
    mar.marcas.append(lambda x, y, t: 0.9 * np.exp(-(y / 2.4) ** 2) * (np.abs(x) < 15))
    topo = galeao.borda(0.5) + 0.2
    # ganchos
    for i, (x0, x1, t0) in enumerate(((-4.5, -5.5, 0.25), (2.2, 0.5, 0.45), (7.0, 4.6, 0.7), (-0.8, -2.6, 0.95))):
        gancho = Malha('gancho')
        gancho.tubo([(0, 0, 0), (0, 0, -0.9)], 0.1, galeao.FERRO, lados=6)
        for a in range(3):
            d = Vector((math.cos(a * 2.1), math.sin(a * 2.1), 0))
            gancho.tubo([(0, 0, -0.9), d * 0.5 + Vector((0, 0, -0.95)), d * 0.75 + Vector((0, 0, -0.45))], [0.1, 0.09, 0.03], galeao.FERRO, lados=5)
        o = gancho.objeto()
        def voo(t, x0=x0, x1=x1, t0=t0):
            a = nosso.matriz(t) @ Vector((x0, 3.9, topo + 1.2))
            b = deles.matriz(t) @ Vector((x1, -4.6, topo + 0.25))
            k = (t - t0) / 0.75
            return a, b, k
        def cabo(t, voo=voo):
            a, b, k = voo(t)
            if k <= 0: return None
            k = min(1, k)
            return catenaria(a, a.lerp(b, k) + Vector((0, 0, math.sin(PI * k) * 4.2)), entre(1.2, 0.12, suave(0, 1, (voo(t)[2] - 1) * 0.9)))
        def ponta(t, voo=voo, o=o):
            a, b, k = voo(t)
            k2 = max(0, min(1, k))
            o.location = a.lerp(b, k2) + Vector((0, 0, math.sin(PI * k2) * 4.2))
            o.rotation_euler = (PI / 2 + k2 * 9 if k < 1 else 0.5, 0, 0)
            o.scale = (1.15,) * 3 if k > 0 else (0,) * 3
        Cabo(p, cabo)
        p.passos.append(ponta)
    # quem salta: corre, voa num arco e cai lutando
    roupas = (('#f1e6d0', '#a8352c'), ('#4f86a8', '#e0b13c'), ('#d9a441', '#31506b'), ('#e7d7c0', '#2f7a5a'), ('#7a9a58', '#a8352c'))
    for i, (x, t0) in enumerate(((3.4, 1.5), (-2.9, 1.9), (6.4, 2.35), (0.2, 2.8), (-5.0, 3.2))):
        b = Pirata(p, i, *roupas[i], chapeu=i == 0)
        def passo(t, b=b, x=x, t0=t0, i=i):
            ma, mb = nosso.matriz(t), deles.matriz(t)
            sai, chega = ma @ Vector((x + 1, 3.9, topo + 0.1)), mb @ Vector((x - 2.4, -2.3, CHAO))
            if t < t0 - 0.5: b.lutar(ma @ Vector((x + 1, -0.2, CHAO)), PI / 2, t, i)
            elif t < t0:
                k = (t - t0 + 0.5) / 0.5
                q = (ma @ Vector((x + 1, -0.2, CHAO))).lerp(sai, k)
                q.z = entre((ma @ Vector((0, 0, CHAO))).z, sai.z, suave(0.5, 1, k))
                b.correr(q, PI / 2, t, 16, i)
            elif t < t0 + 0.8:
                k = (t - t0) / 0.8
                q = sai.lerp(chega, k) + Vector((0, 0, 11 * k * (1 - k)))
                b.pose(q, PI / 2, (1.1 - k * 0.4, -0.8 + k * 0.5), (2.6 - k * 1.1, 1.4), 0.25 - k * 0.3, 0.45)
            else: b.lutar(chega, PI / 2, t, i)
        p.passos.append(passo)
    for i, (x, y) in enumerate(((3.0, 0.1), (-3.4, 0.2), (5.9, 0.3), (-0.4, 0.4), (-5.6, 0.5))):
        d = Pirata(p, i + 7, ('#39424f', '#5b3a3a', '#2f4a44', '#4b3c5c', '#39424f')[i], '#d8cdb4', '#1f2329', chapeu=i == 3)
        p.passos.append(lambda t, d=d, x=x, y=y, i=i: d.lutar(deles.matriz(t) @ Vector((x - 2, y, CHAO)), -PI / 2, t, i * 1.7 + 2))
    # um vem pendurado no cabo
    v = Pirata(p, 21, '#c9563c', '#f0c84a')
    def pendulo(t):
        a = entre(-0.62, 0.66, suave(1.9, 3.5, t)) + 0.1 * math.sin(max(0, t - 3.5) * 3) * math.exp(-max(0, t - 3.5))
        alto = Vector((8.6, -0.3, 21))
        return alto, alto + Vector((0, math.sin(a) * 11.6, -math.cos(a) * 11.6)), a
    SOLTA = 3.2
    Cabo(p, lambda t: catenaria(*pendulo(t)[:2], 0.05) if t < SOLTA + 0.25 else None, raio=0.06)
    def balanca(t):
        mao = pendulo(min(t, SOLTA))[1] - Vector((0, 0.2, 2.9))
        if t < SOLTA: return v.pose(mao, PI / 2, (0.9, 0.4), (3.0, 2.95), pendulo(t)[2] * -0.5, 0.05)
        k = min(1, (t - SOLTA) / 0.5)
        chao = deles.matriz(t) @ Vector((8.9, -0.6, 7.05))
        if k < 1: return v.pose(mao.lerp(chao, k) + Vector((0, 0, 3 * k * (1 - k))), PI / 2, (0.8 - k, -0.3), (2.8, 2.2), 0, 0.3)
        v.festejar(chao, -2.2, t)
    p.passos.append(balanca)
    # faíscas dos sabres e fumaça de pistola
    s = random.Random(3)
    faiscas = []
    for i in range(13):
        t0 = 2.4 + i * 0.2
        o = (s.choice((1.0, -5.2, 4.0, -2.2)), 5.1, 4.9)
        for _ in range(12): faiscas.append(dict(t0=t0, vida=s.uniform(0.2, 0.45), p=o, v=[s.uniform(-6, 6) for _ in range(3)], g=9, r=s.uniform(0.05, 0.11), cor=s.choice(('#fff2b0', '#ffc04a'))))
    Particulas(p, gota(), material('faisca', None, 4), faiscas)
    Particulas(p, gota(3), nevoa('fumaca', 0.12), sum((fumaca(t0, o, d, 26, 6, (0.12, 0.36), (0.8, 1.5)) for t0, o, d in ((1.2, (5, -4, 5.5), (0, 1, 0.1)), (2.0, (-6, 5, 5.5), (0, -1, 0.2)), (3.1, (7.5, 5, 5.5), (-0.3, -1, 0.1)))), []))
    p.camera(lambda t: ((entre(15, 10, suave(0, 4.6, t)), entre(-16, -2.5, suave(0, 4.6, t)), entre(17, 8.8, suave(0, 4.6, t))), (entre(-1, -0.5, suave(0, 4.6, t)), entre(0, 5.5, suave(0.5, 4, t)), entre(6, 5.8, suave(0, 4, t)))), 27)  # desce do alto até a altura do duelo
    neblina('#f2d3a4', 1000)
    return p


# ------------------------------------------------------------------ tempestade

def raio(inicio, fim, semente):
    """Raio em zigue-zague com galhos."""
    s = random.Random(semente)
    m = Malha('raio')
    def risco(a, b, grosso, galhos):
        a, b = Vector(a), Vector(b)
        n = 12
        d = (b - a).length * 0.07
        pts = [a.lerp(b, i / n) + (Vector((s.uniform(-d, d), s.uniform(-d, d), s.uniform(-d, d) * 0.4)) if 0 < i < n else Vector()) for i in range(n + 1)]
        m.tubo(pts, [grosso * (1 - 0.7 * i / n) for i in range(n + 1)], '#eaf4ff', lados=4)
        for _ in range(galhos):
            q = pts[s.randint(2, n - 3)]
            risco(q, q + Vector((s.uniform(-24, 24), s.uniform(-8, 8), -s.uniform(16, 34))), grosso * 0.4, 0)
    risco(inicio, fim, 0.75, 5)
    return m


def tempestade():
    """A tromba d'água cruza o mar entre raios, e um navio luta com as ondas."""
    p = Palco('Standard', 0.1)
    fundo = p.ceu([(0, '#a9c2b8'), (0.05, '#6f8d90'), (0.2, '#34474f'), (0.6, '#1a262e'), (1, '#10181f')])
    p.sol(Vector((-0.6, 0.5, 0.6)), '#c8e0e0', 2.6, 0.2)
    mar = Mar(p, 1.7, '#03222b', '#1f7f7b', centro=(0, 12), rumo=-0.5, aspero=0.12, crista=1.25)
    tx = lambda t: entre(52, 22, t / 5)  # a tempestade muda de lugar
    TY, ALTO = 78, 96
    # teto de nuvens girando
    teto = Malha('teto', semente=4)
    s = random.Random(9)
    for i in range(120):
        a, r = s.uniform(0, 2 * PI), 20 + 250 * s.random() ** 0.8
        k = s.uniform(16, 34) * (0.6 + r / 260)
        teto.pedra((math.cos(a) * r, math.sin(a) * r, s.uniform(-4, 12) + r * 0.05), (k * 1.3, k, k * 0.5), s.choice(('#303c46', '#242e37', '#3d4a53')), semente=i, rugas=0.35, detalhe=3, liso=True, varia=0.03)
    teto.torno([(0, 16), (420, 46)], '#2f3b45', lados=40)
    teto = teto.objeto()
    teto.data.materials[0] = material('nuvem_escura', None, 0.06, 1)
    teto.visible_shadow = False
    def gira_teto(t): teto.location, teto.rotation_euler = (tx(t), TY + 30, ALTO + 8), (0, 0, t * 0.12)
    p.passos.append(gira_teto)
    # tromba d'água
    nr, na = 60, 56
    import bpy
    me = bpy.data.meshes.new('tromba')
    me.from_pydata([(0, 0, 0)] * (nr * na), [], [(i * na + j, i * na + (j + 1) % na, (i + 1) * na + (j + 1) % na, (i + 1) * na + j) for i in range(nr - 1) for j in range(na)])
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    h, a0 = np.meshgrid(np.linspace(0, 1, nr), np.linspace(0, 2 * PI, na, endpoint=False), indexing='ij')
    tom = (0.5 + 0.5 * np.sin(a0 * 3 + h * 26)) ** 1.5 * 0.75 + 0.25 * (0.5 + 0.5 * np.sin(a0 * 7 + h * 47))
    a, b = (np.array(malha.rgb(c)) for c in ('#22363f', '#9fc0c2'))
    cor = np.concatenate([a + (b - a) * tom[..., None] * (1 - 0.45 * h[..., None]), np.ones((nr, na, 1))], -1)
    me.color_attributes.new('Cor', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', cor.astype('f4').ravel())
    me.materials.append(material('tromba', None, 0.08, 0.5))
    p.cena.collection.objects.link(bpy.data.objects.new('tromba', me))
    def eixo(h, t): return (tx(t) + 7 * np.sin(h * 3.4 + t * 1.5) * h ** 0.7 - 10 * (1 - h) ** 2, TY + 5 * np.cos(h * 2.8 + t * 1.2) * h)
    def funil(t):
        r = 3.2 + 2.4 * np.exp(-h * 16) + 7 * h + 30 * h ** 5
        r = r * (1 + 0.07 * np.sin(a0 * 3 + h * 26) + 0.04 * np.sin(h * 40 - t * 14))
        g = a0 - t * 7.5 * (1.15 - 0.4 * h)
        cx, cy = eixo(h, t)
        me.vertices.foreach_set('co', np.stack([cx + r * np.cos(g), cy + r * np.sin(g), -2 + (ALTO + 6) * h], -1).astype('f4').ravel())
        me.update()
    p.passos.append(funil)
    mar.marcas.append(lambda x, y, t: np.clip(1.25 - np.abs(np.hypot(x - eixo(0, t)[0], y - TY) - 8) / 9, 0, 1) * (0.75 + 0.25 * np.sin(np.arctan2(y - TY, x - eixo(0, t)[0]) * 5 + np.hypot(x - eixo(0, t)[0], y - TY) * 0.5 - t * 9)))
    # água arrancada na base, girando
    n = 1300
    g = np.random.default_rng(3)
    fase, raio0, sobe, tam = g.uniform(0, 6.28, n), g.uniform(3, 13, n), g.uniform(0, 1, n), g.uniform(0.12, 0.62, n)
    vapor = Particulas(p, gota(), material('agua_solta', None, 0.18, 0.5), [dict(t0=-1, vida=99, r=float(tam[i]), cor=('#e6f5f3', '#b9d8d8', '#94bcc0')[i % 3]) for i in range(n)])
    p.passos.remove(vapor.atualizar)
    def espirra(t):
        q = (sobe + t * 0.55) % 1
        ang = fase - t * (6 - raio0 * 0.22)
        r = raio0 * (1 + 0.55 * q)
        c = np.stack([eixo(0, t)[0] + r * np.cos(ang), TY + r * np.sin(ang), 15 * np.sin(q * PI * 0.62) * (1.2 - raio0 / 16)], -1)
        k = np.sin(q * PI) * tam
        vapor.me.vertices.foreach_set('co', (vapor.base[None] * k[:, None, None] + c[:, None]).astype('f4').ravel())
        vapor.me.update()
    p.passos.append(espirra)
    # raios: o clarão ilumina a cena inteira
    clarao = p.sol(Vector((0.3, 0.35, 0.9)), '#cfe4ff', 0, 0.1)
    relampagos = [(0.55, 78, 118, 3), (1.75, -58, 130, 5), (2.9, 34, 105, 8), (4.62, -12, 110, 12)]  # um por vez: piscar demais faz mal a quem é sensível à luz
    luz = material('raio', '#dcecff', 40)
    luz['limpo'] = 1
    riscos = []
    for t0, x, y, sem in relampagos:
        o = raio((x + 10, y, ALTO + 6), (x, y, 0), sem).objeto()
        o.data.materials[0] = luz
        o.visible_shadow = False
        riscos.append((t0, o))
    def pisca(t):
        f = 0
        for t0, o in riscos:
            d = t - t0
            k = 0 if d < 0 else math.exp(-d * 4.5)
            o.scale = (1, 1, 1) if k > 0.16 else (0, 0, 0)
            f = max(f, k)
        clarao.data.energy = 5.5 * f
        fundo.inputs[1].default_value = 1 + 2.2 * f
    p.passos.append(pisca)
    # navio nas ondas, com a vela reduzida
    n1 = Navio(p, mar, lambda t: dict(x=-25 + t * 1.6, y=22 + t * 0.6, rumo=0.5 - 0.05 * t, balanco=1.25, aderna=-0.16 + 0.09 * math.sin(t * 1.9)), mastros=0, vento=1.5, bandeira=(7, 4.4))
    Particulas(p, gota(), material('agua_solta'), sum((respingo(t0, (-25 + t0 * 1.6 + 11, 22 + t0 * 0.6 + 5, 1), 46, 12, 0.7, random.Random(i), (0.15, 0.5)) for i, t0 in enumerate((0.4, 1.9, 3.3, 4.2))), []))
    # chuva no vento
    m = Malha('g')
    m.caixa((0, 0, 0), (0.022, 0.022, 1.9), '#ffffff', giro=(0, 0.32, 0))
    chuva = Particulas(p, (m.v, m.f), material('chuva', '#a9c4cc', 0.35), [dict(vida=99, t0=-1)] * 1500, liso=False)
    p.passos.remove(chuva.atualizar)
    c0 = g.uniform(0, 1, (1500, 3))
    def chove(t):
        q = (c0 + np.array([-0.55, 0, -1.9]) * t) % 1
        c = q * np.array([70, 62, 42]) + np.array([-40, -24, -2])
        chuva.me.vertices.foreach_set('co', (chuva.base[None] + c[:, None]).astype('f4').ravel())
        chuva.me.update()
    p.passos.append(chove)
    p.camera(lambda t: ((entre(-9, -6, t / 5), -33 + t * 0.8, 9 + 0.9 * math.sin(t * 1.4)), (entre(2, -3, suave(0, 5, t)), 40, entre(21, 23, t / 5))), 21)  # larga o bastante para o navio inteiro e a tromba d'água
    neblina('#6d898c', 900)
    return p


# ------------------------------------------------------------------ canhões

def fogo(t0, p, dire, sorte, n=34, forca=34, r=(0.2, 0.6)):
    """Língua de fogo na boca do canhão ou no lugar do tiro."""
    d = Vector(dire).normalized()
    s = []
    for _ in range(n):
        v = (d + Vector([sorte.uniform(-1, 1) * 0.28 for _ in range(3)])) * forca * sorte.uniform(0.1, 1)
        s.append(dict(t0=t0 + sorte.uniform(0, 0.03), vida=sorte.uniform(0.12, 0.34), p=p, v=v, freio=4, r=sorte.uniform(*r), cresce=0.8, cor=sorte.choice(('#fff0b0', '#ffc23d', '#ff8a24', '#ff5a1c'))))
    return s


def clarao(p, lugares, forca=9000, cor='#ffb04a'):
    """Uma luz por estouro: (t0, lugar). Apaga depressa."""
    for t0, lugar in lugares:
        l = p.ponto(lugar, cor, 0, 1.2)
        p.passos.append(lambda t, l=l, t0=t0: setattr(l.data, 'energy', forca * math.exp(-(t - t0) * 11) if t >= t0 else 0))


def tremor(t, tiros, forca=0.35):
    """Balanço da câmera depois de cada estouro."""
    k = sum(math.exp(-(t - t0) * 6) for t0 in tiros if t >= t0) * forca
    return Vector((math.sin(t * 61) * k, 0, math.cos(t * 53) * k))


def canhoes(navio=None):
    """O costado inteiro dispara em sequência; os canos recuam e a fumaça cobre o navio."""
    p = Palco()
    p.ceu([(0, '#ffe6bd'), (0.07, '#f3cf9f'), (0.25, '#8fc4cf'), (0.6, '#3f8fbd'), (1, '#2a6da3')], Vector((0.8, 0.9, 0.35)), halo=0.8, disco=10)
    p.sol(Vector((0.55, -0.7, 0.6)), '#ffe3b6', 2.05)
    p.sol(Vector((-0.6, 0.8, 0.4)), '#8fc0e6', 1.0, 0.5)
    mar = Mar(p, 0.5, '#06495a', '#25a3a4', centro=(0, -8), rumo=0.3)
    p.nuvens([(-260, 560, 80, 46), (60, 640, 110, 60), (330, 560, 74, 42), (-80, 760, 60, 34)], '#fff4e2', 0.35)
    tiros = [(1.1, 0), (1.55, 1), (2.75, 0), (3.2, 1)] if navio else [(1.1, -9.0), (1.38, -3.0), (1.66, 3.0), (1.94, 8.6)]
    anda = lambda t: dict(x=-3 + 1.5 * t, y=4, rumo=0.06, aderna=-0.10 * sum(math.exp(-(t - a) * 2.2) * math.sin(min(PI, (t - a) * 5)) for a, _ in tiros if t > a))
    def coice(t, o, q, t0s):
        sai = suave(0.15, 0.8, t)  # antes do tiro, os canos saem das portinholas
        r = sum(min(1, (t - t0) / 0.05) * (1 - suave(0.2, 1.0, t - t0)) for t0 in t0s if t > t0)
        o.location = q + Vector((0, 2.1 * (1 - sai) + 1.7 * min(1, r), 0.15 * r))
    bocas = []
    if navio:
        n = NavioFigura(p, mar, anda, navio)
        for k, (o, _) in enumerate(n.canos): p.passos.append(lambda t, o=o, q=o.location.copy(), t0s=[a for a, c in tiros if c == k]: coice(t, o, q, t0s))
        bocas = [(t0, n.matriz(t0) @ n.canos[k][1]) for t0, k in tiros]
    else:
        n = Navio(p, mar, anda, canhoes=0, bandeira=(9.6, 6))
        portas = Malha('portas')
        for t0, x in tiros:
            q = galeao.ponto(galeao.convem(x), 0.66, -1, 0.1)
            galeao.portinhola(portas, q, -1)
            c = Malha('cano')
            galeao.cano(c, Matrix.Rotation(PI / 2, 4, 'X'), 14)
            o = c.objeto()
            o.parent = n.raiz
            p.passos.append(lambda t, o=o, q=q + Vector((0, 0.5, 0)), t0=t0: coice(t, o, q, [t0]))
            bocas.append((t0, n.matriz(t0) @ Vector((q.x, q.y - 2.9, q.z))))
        o = portas.objeto()
        o.parent = n.raiz
    s = random.Random(5)
    Particulas(p, gota(2), nevoa('chama', 5, 1.1), sum((fogo(t0, b, (0, -1, 0.06), s, 60) for t0, b in bocas), []))
    clarao(p, [(t0, b + Vector((0, -2, 0.6))) for t0, b in bocas])
    Particulas(p, gota(3), nevoa('fumaca', 0.14), sum((fumaca(t0, b, (0.1, -1, 0.14), 60, 17, (0.4, 1.3), (1.5, 3.1), sorte=s) for t0, b in bocas), []))
    balas = [dict(t0=t0, vida=2, p=b, v=(-7 - 2 * i, -62, 5), g=9, r=0.5, cor='#23282e') for i, (t0, b) in enumerate(bocas)]
    Particulas(p, gota(2), material('ferro_solto', None, 0, 0.4), balas)
    # a água recua com o sopro dos tiros
    for t0, b in bocas: mar.marcas.append(lambda x, y, t, t0=t0, b=b: (0 if t < t0 else 0.9 * math.exp(-(t - t0) * 0.9)) * np.exp(-((x - b.x) / 2.2) ** 2 - ((y - b.y + 4 + 3 * min(1, max(0, t - t0))) / 4.5) ** 2))
    for i, (x, y) in enumerate(((-3.2, -3.1), (1.2, -3.2), (7.6, -2.2), (-9, -2.6))):
        z = 7.0 if x > 7 else 10.05 if x < -8 else CHAO
        if navio: x, y, z = n.chao((n.pontos['conves'].x - 4.5, n.pontos['conves'].x + 1.2, 8.5, n.pontos['tombadilho'].x)[i])
        b = Pirata(p, i, ('#f1e6d0', '#4f86a8', '#c9563c', '#39424f')[i], chapeu=i == 3, pai=n.raiz)
        p.passos.append(lambda t, b=b, x=x, y=y, z=z, i=i: b.festejar((x, y, z), -PI / 2, t, i) if t > 2.5 else b.pose((x, y, z), -PI / 2, (0.2, -0.2), (1.5 if i == 3 else 0.5, 0.3)))
    def cam(t):
        k = suave(0, 5, t)
        return Vector((entre(20, 13, k), entre(-32 if navio else -25, -51 if navio else -49, k), entre(3.2, 8.5, k))) + tremor(t, [a for a, _ in tiros], 0.28), (entre(0, 2.5, k), 0, entre(4.5, 17.5, k))
    p.camera(cam, 25)
    neblina('#ffe0b4', 900)
    return p


# ------------------------------------------------------------------ avaria

def avaria(navio=None):
    """Três tiros acertam o navio: voam tábuas, abrem-se rombos e o fogo começa."""
    p = Palco()
    p.ceu([(0, '#f2d3ae'), (0.08, '#d9ab8a'), (0.3, '#8c98a8'), (0.7, '#4b6480'), (1, '#33485f')], Vector((-0.7, 0.9, 0.25)), halo=0.7, disco=8)
    p.sol(Vector((-0.5, -0.75, 0.6)), '#ffdcb0', 3.0)
    p.sol(Vector((0.8, 0.6, 0.4)), '#93b4dc', 1.0, 0.5)
    mar = Mar(p, 0.75, '#083845', '#1f8489', centro=(0, -8), rumo=0.9)
    p.nuvens([(-300, 560, 90, 52), (20, 640, 130, 66), (320, 600, 90, 50), (150, 800, 70, 40)], '#f0d9c8', 0.22)
    golpes = [(0.9, 0.36, 0.58), (1.85, 0.70, 0.72), (2.0, 0.55, 0.50)]
    sofre = lambda t: sum(math.exp(-(t - a[0]) * 1.5) * math.sin((t - a[0]) * 5.5) for a in golpes if t > a[0])
    anda = lambda t: dict(x=-1 + 0.9 * t * math.exp(-t * 0.12), y=3, rumo=-0.12, aderna=0.085 * sofre(t) - 0.07 * suave(2, 5, t), afunda=0.7 * suave(1.9, 5, t))
    if navio:
        n = NavioFigura(p, mar, anda, navio, vento=0.9)
        rombos, lugar = n.rombos, lambda a, v: n.costado(-13.5 + 26 * a, 0.8 + 4.5 * v) + Vector((0, -0.3, 0))
    else:
        n = Navio(p, mar, anda, bandeira=(9.6, 6), vento=0.9)
        rombos, lugar = [objeto_de_dano(n, k) for k in (1, 2)], lambda a, v: galeao.ponto(a, v, -1, 0.3)
    def mostra(t):
        for o, ve in zip(rombos, (0.9 <= t < 1.85, t >= 1.85)): o.scale = (1, 1, 1) if ve else (0, 0, 0)
    p.passos.append(mostra)
    s = random.Random(8)
    chamas, fumos, tabuas, balas, luzes, brasas = [], [], [], [], [], []
    for t0, a, v in golpes:
        q = n.matriz(t0) @ lugar(a, v)
        luzes.append((t0, q + Vector((0, -2.5, 1))))
        vem = Vector((6, 52, -3))
        balas.append(dict(t0=t0 - 0.55, vida=0.56, p=q - vem * 0.55, v=vem, r=0.55, cor='#1f2429'))
        chamas += fogo(t0, q, (0, -1, 0.5), s, 70, 24, (0.25, 0.8))
        fumos += fumaca(t0, q, (0, -1, 0.6), 22, 9, (0.5, 1.2), (1.2, 2.2), ('#4a4440', '#6d645c', '#2f2b29'), s, 0.6)
        for _ in range(42):
            tabuas.append(dict(t0=t0, vida=s.uniform(1.2, 2.3), p=q, v=(s.uniform(-9, 9), s.uniform(-15, -2), s.uniform(3, 15)), g=13, r=s.uniform(0.18, 0.6), gira=s.uniform(5, 16), cor=s.choice(pecas.TABUA + [galeao.ESCURA, '#d8ccb2'])))
    # o fogo que fica, colado ao navio
    for a, v, quando, k in ((0.36, 0.72, 1.3, 0.8), (0.55, 0.62, 2.1, 1.15), (0.70, 0.85, 2.2, 0.9)):
        for i in range(70):
            t0 = quando + i * (5 - quando) / 70
            q = n.matriz(t0) @ (lugar(a, v) + Vector((s.uniform(-0.9, 0.9), 0, s.uniform(-0.2, 0.4))))
            chamas.append(dict(t0=t0, vida=s.uniform(0.4, 0.75), p=q, v=(s.uniform(-0.8, 0.8) - 1, s.uniform(-0.6, 0.2), s.uniform(3, 6)), r=s.uniform(0.25, 0.62) * k, cor=s.choice(('#ffd35a', '#ff9a2a', '#ff6a1f', '#ff4a18'))))
            fumos.append(dict(t0=t0 + 0.3, vida=s.uniform(1.6, 2.6), p=q + Vector((-0.5, 0, 2)), v=(s.uniform(-3, -1), s.uniform(-0.6, 0.8), s.uniform(4, 6.5)), r=s.uniform(0.35, 0.7) * k, cresce=2.0, gira=0.5, cor=s.choice(('#3b3633', '#514943', '#2a2725'))))
            if i % 3 == 0: brasas.append(dict(t0=t0, vida=1.3, p=q, v=(s.uniform(-4, 1), s.uniform(-2, 2), s.uniform(5, 9)), r=s.uniform(0.05, 0.1), cor='#ffb43a'))
    brasa = p.ponto((1, -6, 5), '#ff7a2a', 0, 2, n.raiz)
    p.passos.append(lambda t: setattr(brasa.data, 'energy', 1400 * suave(1.9, 3, t) * (0.85 + 0.15 * math.sin(t * 23) * math.sin(t * 9))))
    clarao(p, luzes, 12000)
    Particulas(p, gota(2), nevoa('chama', 4, 1.1), chamas)
    Particulas(p, gota(), material('brasa', None, 8), brasas)
    Particulas(p, gota(3), nevoa('fumaca_preta', 0.02, 0.9), fumos)
    Particulas(p, lasca(), material('tabuas', None, 0, 0.9), tabuas, liso=False)
    Particulas(p, gota(2), material('ferro_solto', None, 0, 0.4), balas)
    # os tiros que erraram
    Particulas(p, gota(), material('agua_solta', None, 0.1, 0.4), sum((respingo(t0, q, 320, 21, 0.26, s, (0.07, 0.26)) for t0, q in ((0.35, (-15, -7, 0)), (1.35, (14, -9, 0)), (3.0, (-9, -12, 0)))), []))
    for t0, x, y in ((0.35, -15, -7), (1.35, 14, -9), (3.0, -9, -12)):
        mar.marcas.append(lambda px, py, t, t0=t0, x=x, y=y: np.zeros_like(px) if t < t0 else np.exp(-((np.hypot(px - x, py - y) - 5 * (t - t0) ** 0.6) / 1.6) ** 2) * math.exp(-(t - t0) * 0.8))
    for i, (x, y) in enumerate(((1.0, 1.5), (-2.6, -1.5), (2.8, -2.2))):
        b = Pirata(p, i, ('#f1e6d0', '#4f86a8', '#c9563c')[i], pai=n.raiz, sabre=False)
        z = n.chao(x, y).z if navio else CHAO
        p.passos.append(lambda t, b=b, x=x, y=y, z=z, i=i: b.correr((x + 2.0 * math.sin(t * 1.9 + i * 2), y, z), 0 if math.cos(t * 1.9 + i * 2) > 0 else PI, t, 15, i))
    def cam(t):
        k = suave(0, 5, t)
        return Vector((entre(-16, -9, k), entre(-31, -46, k), entre(5, 8.5, k))) + tremor(t, [a[0] for a in golpes], 0.5), (entre(1, 1.0, k), 0, entre(7, 17, k))
    p.camera(cam, 25)
    neblina('#e6c3a0', 900)
    return p


def objeto_de_dano(n, k):
    o = galeao.dano(k, 2).objeto()
    o.parent = n.raiz
    return o


# ------------------------------------------------------------------ naufrágio

def naufragio(navio=None):
    """Noite de lua. O navio empina a proa e desce; a tripulação escapa no bote."""
    import cenario
    p = Palco('Standard', 0.35)
    lua = Vector((0.42, 1, 0.42))
    p.ceu([(0, '#8fb3c9'), (0.06, '#5f88a8'), (0.25, '#2b4a72'), (0.6, '#172c52'), (1, '#0d1a38')], lua, '#e4efff', halo=0.55, disco=5)
    p.sol(lua, '#c4dcff', 3.2)
    p.sol(Vector((-0.6, -0.9, 0.6)), '#7f9fd8', 1.3, 0.5)
    mar = Mar(p, 0.55, '#08203a', '#24688a', centro=(0, -14), rumo=-0.8, aspero=0.13)
    p.nuvens([(-330, 620, 90, 54), (-40, 720, 70, 46), (470, 700, 110, 60)], '#7f9cc4', 0.10)
    estrelas = Malha('estrelas', semente=2)
    s = random.Random(12)
    for _ in range(170):
        a, h = s.uniform(-0.95, 0.95), s.uniform(0.16, 0.8)
        d = Vector((math.sin(a), math.cos(a), h)).normalized() * 2400
        k = s.uniform(1.6, 4.2)
        estrelas.pedra(d, (k, k, k), '#ffffff', rugas=0, detalhe=1)
    o = estrelas.objeto()
    luz = material('estrela', '#e6efff', 2.5)
    luz['limpo'] = 1
    o.data.materials.clear()
    o.data.materials.append(luz)
    o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
    desce = lambda t: suave(0, 5.2, t + 0.4)
    anda = lambda t: dict(x=2 - 3 * desce(t), y=8, rumo=0.3, arfa=0.14 + 0.95 * desce(t), afunda=0.8 + 19 * desce(t) ** 1.35, aderna=0.12 + 0.12 * desce(t), balanco=0.5)
    if navio: n = NavioFigura(p, mar, anda, navio, vento=0.8, rastro=False, dano=2)
    else: n = Navio(p, mar, anda, dano=2, vento=lambda t: 0.8, rastro=False, bandeira=(9.6, 6))
    # redemoinho
    def roda(x, y, t):
        r, a = np.hypot(x + 3, y - 7), np.arctan2(y - 7, x + 3)
        return desce(t) * np.exp(-((r - 9) / 7) ** 2) * (0.55 + 0.45 * np.sin(a * 3 + r * 0.55 + t * 3.2))
    mar.marcas.append(roda)
    agua = []
    for i in range(260):
        t0 = s.uniform(-0.5, 4.8)
        a, r = s.uniform(0, 2 * PI), s.uniform(2, 9)
        agua.append(dict(t0=t0, vida=s.uniform(0.6, 1.2), p=(-3 + math.cos(a) * r, 7 + math.sin(a) * r * 0.7, 0), v=(0, 0, s.uniform(3, 9)), g=10, r=s.uniform(0.1, 0.36), cor=s.choice(('#dcebff', '#b4d0ec', '#94b8dc'))))
    Particulas(p, gota(), material('agua_solta', None, 0.12, 0.3), agua)
    # bote com três marujos e lanterna
    barco = p.peca(cenario.bote(), 0, 0, 0, 0, 0.55)
    onde = lambda t: (-5.5 - 0.55 * t, -17.5 + 0.4 * t)
    def boia(t):
        x, y = onde(t)
        barco[0].location = (x, y, mar.altura(x, y, t) - 0.25)
        barco[0].rotation_euler = (0.08 * math.sin(t * 1.9), 0.07 * math.sin(t * 1.5 + 1), PI + 0.35)
    p.passos.append(boia)
    for i, d in enumerate((-2.3, 0.2, 2.6)):
        b = Pirata(p, i + 1, ('#c9563c', '#e7d7c0', '#4f86a8')[i], chapeu=i == 1, sabre=False)
        def senta(t, b=b, d=d, i=i):
            x, y = onde(t)
            q = Vector((x + math.cos(0.35) * d, y + math.sin(0.35) * d, mar.altura(x, y, t) - 0.35))
            rema = math.sin(t * 3.4)
            if i == 1: b.pose(q, 1.1, (0.1, -0.1), (0.3, 2.5 + 0.35 * math.sin(t * 7)), 0, 0.2)
            else: b.pose(q, 0.35, (1.3, 1.3), (1.1 + 0.4 * rema, 1.1 + 0.4 * rema), 0.2 * rema, 0.1)
        p.passos.append(senta)
    lampiao = p.ponto((0, 0, 0), '#ffb45a', 260, 0.4)
    def acende(t):
        x, y = onde(t)
        lampiao.location = (x - 0.6, y - 1.6, mar.altura(x, y, t) + 3.4)
    p.passos.append(acende)
    for i, (f, x, y, k) in enumerate(((pecas.barril, 9, -14, 0.32), (pecas.madeira, 14, -4, 0.33), (pecas.barril, -15, -6, 0.32))):
        mar.boia(p, p.peca(f(), 0, 0, 0, 0, k)[0], x, y, 3 * k, i * 1.1, 0.12, i * 2, (0.3, -0.2))
    p.camera(lambda t: ((entre(1, 3, t / 5), entre(-45, -40, suave(0, 5, t)), entre(5.6, 4.6, suave(0, 5, t))), (entre(1, 0, suave(0, 5, t)), 0, entre(14, 8, suave(0, 5, t)))), 26)
    neblina('#6f97b4', 900)
    return p


# ------------------------------------------------------------------ tesouro

def palmeiras(p, chao, lugares):
    for i, (x, y, k) in enumerate(lugares): p.peca([pecas.palmeira_a, pecas.palmeira_b][i % 2](), x, y, chao.altura(x, y) - 0.4, i * 1.9, k)


def tesouro():
    """Na praia, dois piratas cavam no X; o baú sobe da areia, abre e o ouro salta."""
    p = Palco()
    p.ceu([(0, '#ffeec9'), (0.07, '#cdeae6'), (0.25, '#7cc9e4'), (0.6, '#3c9bd6'), (1, '#2877bd')], Vector((0.7, 1, 0.5)), halo=0.7, disco=10)
    p.sol(Vector((-0.55, -0.6, 0.75)), '#ffe2b0', 3.9)
    p.sol(Vector((0.7, 0.6, 0.5)), '#a6d2ee', 0.9, 0.5)
    mar = Mar(p, 0.28, '#07788a', '#4fd0c0', centro=(0, 60), rumo=-1.4, aspero=0.08)
    p.nuvens([(-240, 560, 90, 46), (70, 660, 130, 60), (330, 600, 84, 44)], '#ffffff', 0.35)
    cava, sobe = (lambda t: suave(0.1, 1.9, t)), (lambda t: suave(1.7, 2.6, t))
    def areia(x, y, t):
        r = np.hypot(x, y * 1.15)
        z = 2.2 + 0.25 * np.sin(x * 0.31 + 1) * np.cos(y * 0.27) + 0.07 * np.sin(x * 1.3 + y * 0.9) - 5.2 * np.clip((y - 9) / 26, 0, 1) ** 1.3 + 2.2 * np.clip((np.abs(x + 2) - 13) / 20, 0, 1) * np.clip((24 - y) / 14, 0, 1)
        k = cava(t)
        return z - 2.6 * k * np.exp(-(r / 3.2) ** 4) + 0.85 * k * np.exp(-((r - 4.3) / 1.0) ** 2) * (1 + 0.3 * np.sin(np.arctan2(y, x) * 5))
    chao = Chao(p, areia, (-60, 60, -28, 44), (300, 190), '#f3d596', tom=lambda x, y, z: np.clip((np.abs(x + 2) - 20) / 7, 0, 1) * np.clip((18 - y) / 6, 0, 1))
    mar.marcas.append(lambda x, y, t: 0.95 * np.exp(-((y - 26.5 - 1.3 * math.sin(t * 1.3) - 0.8 * np.sin(x * 0.18 + 1)) / 1.5) ** 2) * (np.abs(x) < 62))
    palmeiras(p, chao, ((-19, 9, 0.95), (-26, 3, 1.15), (21, 11, 1.0), (28, 4, 1.2), (-33, 12, 0.9), (34, 13, 0.95)))
    for x, y, k in ((-15, 12, 0.45), (17, 7, 0.5), (24, 15, 0.4)): p.peca(pecas.pedra_a(), x, y, chao.altura(x, y) - 0.3, x, k)
    for x, y, k in ((-22, 7, 0.5), (24, 6, 0.55)): p.peca(pecas.arbusto(), x, y, chao.altura(x, y) - 0.2, x, k)
    Navio(p, mar, lambda t: dict(x=-22 + 0.5 * t, y=88, rumo=-0.25, balanco=1.5), rastro=False, bandeira=(9.6, 6))
    # X vermelho, que some com a areia cavada
    xis = p.peca(pecas.xis(), 0, 0, 0, 0.2, 0.42)[0]
    p.passos.append(lambda t: (setattr(xis, 'location', (0, 0, 2.25 - 2.8 * suave(0.25, 1.1, t))), setattr(xis, 'rotation_euler', (0.35 * suave(0.2, 0.9, t), 0.1, 0.2))))
    bk = 0.52
    bau, tampa = p.peca(pecas.bau(), 0, 0, 0, 0.12, bk)
    ouro = p.peca(pecas.ouro(), 0, 0, 0, 0.12, bk)[0]
    fundo = lambda t: entre(-2.9, 1.15, sobe(t)) + 0.35 * math.sin(PI * suave(2.4, 2.9, t))
    abre = lambda t: suave(2.9, 3.6, t) + 0.07 * math.sin(max(0, t - 3.6) * 9) * math.exp(-max(0, t - 3.6) * 4)
    def bau_sobe(t):
        treme = 0.05 * math.sin(t * 47) * (1.7 < t < 2.9)
        bau.location = (treme, 0, fundo(t))
        ouro.location = (treme, 0, fundo(t) - 0.05)
        tampa.rotation_euler = (-1.8 * abre(t), 0, 0)
    p.passos.append(bau_sobe)
    brilho = p.ponto((0, -1.0, 5.6), '#ffc24a', 0, 0.8)
    p.passos.append(lambda t: setattr(brilho.data, 'energy', 520 * abre(t) * (0.9 + 0.1 * math.sin(t * 20))))
    s = random.Random(6)
    Particulas(p, moeda(), material('ouro_solto', None, 0.12, 0.35), [dict(t0=3.15 + 1.7 * s.random() ** 1.6, vida=s.uniform(1.1, 1.9), p=(s.uniform(-1.6, 1.6), 0, 4.2), v=(s.uniform(-4, 4), s.uniform(-3.5, 2), s.uniform(6, 12)), g=12, r=s.uniform(0.2, 0.34), gira=s.uniform(6, 14), cor=s.choice(('#ffc93c', '#ffdd70', '#f2a91e'))) for _ in range(90)], liso=False)
    Particulas(p, gota(), material('cintila', None, 6), [dict(t0=3.0 + s.uniform(0, 2), vida=s.uniform(0.4, 0.9), p=(s.uniform(-2.6, 2.6), s.uniform(-1.6, 1.2), s.uniform(3.8, 7)), v=(0, 0, 0.8), r=s.uniform(0.05, 0.12), cor='#fff2b8') for _ in range(70)])
    # areia que voa das pás
    joga = []
    for lado in (-1, 1):
        for golpe in range(4):
            t0 = 0.28 + golpe * 0.45 + (0.22 if lado > 0 else 0)
            for _ in range(80): joga.append(dict(t0=t0 + s.uniform(0, 0.1), vida=s.uniform(0.6, 1.0), p=(lado * s.uniform(1, 2.4), s.uniform(-0.8, 0.8), 2), v=(lado * s.uniform(2, 7), s.uniform(-4, 1), s.uniform(5, 9)), g=14, r=s.uniform(0.04, 0.14), cor=s.choice(('#f3dca6', '#e2c388', '#d1ad6e'))))
    for _ in range(260):
        a = s.uniform(0, 2 * PI)
        joga.append(dict(t0=s.uniform(1.7, 2.5), vida=s.uniform(0.5, 1.0), p=(math.cos(a) * 3, math.sin(a) * 2.2, 2), v=(math.cos(a) * 4, math.sin(a) * 4, s.uniform(3, 8)), g=13, r=s.uniform(0.05, 0.17), cor=s.choice(('#f3dca6', '#e2c388'))))
    Particulas(p, gota(), material('areia_solta', None, 0, 1), joga)
    for i, lado in enumerate((-1, 1)):
        b = Pirata(p, i + 1, ('#4f86a8', '#c9563c')[i], ('#f0c84a', '#31506b')[i], sabre=False)
        pa = Malha('pa')
        pa.tubo([(0, 0, 1.5), (0, 0, -1.2)], 0.07, '#9a6b3c', lados=6)
        pa.tubo([(0, -0.3, 1.5), (0, 0.3, 1.5)], 0.07, '#9a6b3c', lados=6)
        pa.caixa((0, 0, -1.6), (0.12, 0.75, 0.95), '#8e9aa4', chanfro=0.2)
        o = pa.objeto()
        o.parent = b.raiz
        x = lado * 5.3
        def cavando(t, b=b, o=o, x=x, lado=lado, i=i):
            z, rumo = chao.altura(x, 0.2, t), PI if lado > 0 else 0
            g = math.sin((t - 0.28 - (0.22 if lado > 0 else 0)) * 2 * PI / 0.45)
            if t < 2.1:
                b.pose((x, 0.2, z), rumo, (0.35, -0.3), (0.95 + 0.4 * g, 0.75 + 0.4 * g), 0.34 - 0.16 * g, 0.05)
                o.location, o.rotation_euler = (1.15, 0, 1.25 + 0.3 * g), (0, -0.55 - 0.5 * g, 0)
            else:
                o.location, o.rotation_euler = (-0.9, 1.2, 1.5), (0.1, 0.12, 0)  # a pá fica fincada na areia
                if t < 3.1: b.pose((x + lado * 0.4 * suave(2.1, 2.5, t), 0.2, z), rumo, (0.1, -0.1), (0.5, 0.5), 0.1, 0.2)
                else: b.festejar((x + lado * 0.4, 0.2, z), rumo - lado * 0.6, t, i * 1.5)
        p.passos.append(cavando)
    c = Pirata(p, 3, '#f1e6d0', '#a8352c', chapeu=True)
    p.passos.append(lambda t: c.festejar((9.6, 2.6, chao.altura(9.6, 2.6, t)), -PI / 2 - 0.3, t, 0.8) if t > 3.1 else c.pose((9.6, 2.6, chao.altura(9.6, 2.6, t)), -PI / 2 - 0.3, (0, 0), (1.35 + 0.1 * math.sin(t * 3), 0), 0))
    p.camera(lambda t: ((entre(-6.5, -2.5, suave(0, 5, t)), entre(-12.5, -12, suave(0, 4.5, t)), entre(6.6, 5.6, suave(0, 5, t))), (0, 0, entre(3.2, 4.6, suave(0.5, 3.5, t)))), 26)
    neblina('#e2f1e6', 900)
    return p


# ------------------------------------------------------------------ conquista

def conquista():
    """No alto da ilha, a tripulação iça a bandeira enquanto o sol nasce."""
    import cenario
    p = Palco()
    dir_sol = Vector((0.45, 1, 0.2))
    p.ceu([(0, '#ffdfa0'), (0.06, '#ffc98a'), (0.2, '#f2b3a0'), (0.45, '#8fb4d6'), (1, '#3f78b8')], dir_sol, halo=1.1, disco=12)
    p.sol(Vector((0.5, 0.9, 0.45)), '#ffd598', 2.6)
    p.sol(Vector((-0.5, -0.9, 0.7)), '#ffe6cc', 2.1, 0.3)
    mar = Mar(p, 0.35, '#0a5c74', '#45b3ae', centro=(0, 60), rumo=-1.2, aspero=0.09)
    p.nuvens([(-280, 560, 110, 50), (-30, 680, 150, 64), (560, 660, 120, 52), (120, 820, 70, 30)], '#fff0e0', 0.35)
    def morro(x, y, t):
        r = np.hypot(x * 0.8, y)
        return 15.5 * np.exp(-(r / 17) ** 2) + 5.2 * np.exp(-(r / 42) ** 4) - 3 + 0.35 * np.sin(x * 0.4 + 1) * np.cos(y * 0.33)
    chao = Chao(p, morro, (-75, 75, -45, 65), (260, 200), '#efd79f', '#6bb04a', tom=lambda x, y, z: (z - 3.4) / 1.6, parado=True)
    ALTO = chao.altura(0, 0)
    mar.anel(0, 6, 45, 2.5, 0.0)
    mar.marcas.append(lambda x, y, t: 0.9 * np.exp(-((np.hypot(x * 0.8, y) - 41.5 - 0.9 * math.sin(t * 1.3)) / 1.8) ** 2))
    palmeiras(p, chao, ((-24, 10, 0.95), (-31, 2, 1.1), (27, 8, 1.0), (35, -2, 1.1), (-20, 24, 0.9), (22, 26, 0.9), (-38, 12, 0.8)))
    for x, y, k in ((-9, 4, 0.4), (10, 6, 0.45), (-14, -4, 0.35), (15, -3, 0.35)): p.peca(pecas.arbusto(), x, y, chao.altura(x, y) - 0.3, x, k)
    for x, y, k in ((-6.5, -3.5, 0.28), (7.5, -2.5, 0.34), (18, 3, 0.5)): p.peca(pecas.pedra_a(), x, y, chao.altura(x, y) - 0.3, x, k)
    Navio(p, mar, lambda t: dict(x=-58 + 0.7 * t, y=92, rumo=-0.3, balanco=1.4), rastro=False, bandeira=(9.6, 6))
    mastro = Malha('mastro')
    TOPO = ALTO + 15
    mastro.tubo([(0, 0, ALTO - 1), (0, 0, TOPO)], [0.3, 0.2], galeao.ESCURA, lados=10)
    mastro.pedra((0, 0, TOPO + 0.3), (0.5, 0.5, 0.5), galeao.OURO, rugas=0, detalhe=2, liso=True)
    for i in range(9): mastro.pedra((math.cos(i * 0.7) * 1.0, math.sin(i * 0.7) * 1.0, ALTO + 0.1), (0.55, 0.55, 0.5), pecas.ROCHA, semente=i, detalhe=2)
    mastro.objeto()
    ica = lambda t: suave(0.5, 3.0, t)
    pano = Bandeira(p, None, 0.25, 0, TOPO, 9.5, 6, vento=lambda t: entre(0.12, 1.15, suave(1.0, 3.4, t)))
    altura = lambda t: entre(ALTO + 7.0, TOPO - 0.3, ica(t))
    p.passos.append(lambda t: (setattr(pano.o, 'location', (-0.25, 0, altura(t))), setattr(pano.o, 'scale', (entre(0.5, 1, suave(0.6, 2.6, t)),) * 3)))
    for dx in (0.34, 0.46): Cabo(p, lambda t, dx=dx: [(dx, -0.1, entre(ALTO + 2.6, TOPO - 0.2, i / 15)) for i in range(16)], raio=0.045)
    # quem puxa a corda
    a = Pirata(p, 2, '#4f86a8', '#f0c84a', sabre=False)
    def puxa(t):
        g = math.sin(t * 9)
        if t < 3.05: a.pose((1.35, -0.2, ALTO), PI, (0.3, -0.3), (2.2 + 0.55 * g, 2.2 - 0.55 * g), -0.08 + 0.05 * g, 0.02)
        else: a.festejar((1.35 + 0.7 * suave(3.05, 3.4, t), -0.4, ALTO), -PI / 2 - 0.5, t, 0.4)
    p.passos.append(puxa)
    for i, (x, y, ch) in enumerate(((-3.4, -2.2, True), (4.6, -1.6, False), (-5.6, 1.4, False), (6.2, 2.4, False), (-1.6, -4.2, False))):
        b = Pirata(p, i + 3, ('#f1e6d0', '#c9563c', '#e7d7a6', '#6f9a58', '#a06a9a')[i], ('#a8352c', '#31506b', '#2f7a5a', '#e0b13c', '#39424f')[i], chapeu=ch)
        rumo = math.atan2(-y, -x)
        def olha(t, b=b, x=x, y=y, i=i, rumo=rumo):
            z = chao.altura(x, y)
            k = suave(2.9 + i * 0.1, 3.2 + i * 0.1, t)
            if k == 0: b.pose((x, y, z), rumo, (0.05, -0.05), (0.2, 0.1 + 0.05 * math.sin(t * 2 + i)), -0.06)
            else: b.festejar((x, y, z), rumo, t, i * 1.1)
        p.passos.append(olha)
    for i in range(5):
        g = p.peca(cenario.gaivota(), 0, 0, 0, 0, 0.5)
        def voa(t, g=g, i=i):
            a = t * 0.4 + i * 1.3
            g[0].location = (math.cos(a) * (17 + i * 3), 22 + math.sin(a) * 9, ALTO + 13 + i * 2 + math.sin(t + i))
            g[0].rotation_euler = (0, 0, a + PI / 2)
            q = math.sin(t * 7 + i) * 0.5
            for o in g[1:]: o.rotation_euler = (q if o.name.startswith('asa_e') else -q, 0, 0)
        p.passos.append(voa)
    p.camera(lambda t: ((entre(-9, 5, suave(0, 5, t)), entre(-18, -27, suave(0, 5, t)), ALTO + entre(2.2, 3.4, suave(0, 5, t))), (entre(0, -1.5, suave(0, 5, t)), 0, ALTO + entre(3.6, 6.6, suave(0.3, 3.8, t)))), 22)  # larga, para a tripulação caber junto com a bandeira
    neblina('#ffdcae', 900)
    return p
