"""Vídeos dos acontecimentos e eventos da rodada, com os cenários das cartas em movimento. Mesmo trato de cenas.py: cada função devolve o Palco."""
import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import cartas  # traz o acabamento fino das peças; precisa vir antes de montar a cena
import cenario
import cenas
import fino
import pecas
from cartas import CAPITAO, barril, cena, chuva, espalha, mato, nave, praia
from cenas import clarao, fogo, ilha, palmeiras, tremor
from malha import Malha, rgb
from palco import PI, Bandeira, Cabo, Chao, Mar, NavioFigura, Palco, Particulas, Pirata, catenaria, entre, fumaca, gota, lasca, material, neblina, nevoa, respingo, suave
from personagens import posar

OURO = ('#ffc93c', '#ffdd70', '#f2a91e')
V = Vector


# ------------------------------------------------------------------ ajudas

def pirata(p, quem, pai=None): return Pirata(p, max(0, quem), chapeu=quem == CAPITAO, pai=pai)


def gesto(b, q, rumo, t, alvo, k=1.0, base='parado', fase=0.0):
    """A animação `base` do pirata, com os ossos de `alvo` levados até a pose dada conforme k vai de 0 a 1."""
    f, dura, laco = b.animacoes[base]
    u = t / dura + fase
    d = dict(f(u % 1 if laco else min(1, max(0, u))))
    for o, v in alvo.items():
        a = d.get(o, (0, 0, 0) if isinstance(v, tuple) else 0)
        d[o] = tuple(entre(x, y, k) for x, y in zip(a, v)) if isinstance(v, tuple) else entre(a, v, k)
    b.raiz.matrix_local = Matrix.Translation(q) @ Matrix.Rotation(rumo, 4, 'Z')
    posar(b.arm, d)


def mao(b, lado='d'):
    bpy.context.view_layer.update()
    return b.arm.matrix_world @ b.arm.pose.bones[f'antebraco_{lado}'].tail


def desarma(b):
    """Tira o que o pirata leva na mão, para a cena ser de paz."""
    for o in b.arm.children:
        if o.parent_type == 'BONE': o.scale = (0, 0, 0)
    return b


def jorro(t0, p, n, forca, aberto, s, r=(0.06, 0.24), largo=1.0):
    """Coluna d'água que já nasce espalhada, sem a bola de gotas do começo."""
    l = respingo(t0, p, n, forca, aberto, s, r)
    for g in l:
        g['p'] = V(p) + V((s.gauss(0, largo), s.gauss(0, largo), s.uniform(-1, 0.3)))
        g['t0'] += s.uniform(0, 0.25)
    return l


def brilhos(p, onde, t0, t1, n=90, abre=1.4, cor='#ffd873', s=random.Random(8)):
    Particulas(p, gota(), material('cintila', None, 3), [dict(t0=s.uniform(t0, t1), vida=s.uniform(0.4, 0.9), p=V(onde) + V([s.gauss(0, abre * 0.5) for _ in range(3)]), v=(0, 0, 0.8), r=s.uniform(0.012, 0.04), cor=cor) for _ in range(n)])


def moedas(p, onde, t0, t1, n=60, forca=(5, 9), r=(0.14, 0.24), chao=None, s=None):
    s = s or random.Random(6)
    Particulas(p, cenas.moeda(), material('ouro_solto', None, 0.12, 0.35), [dict(t0=entre(t0, t1, s.random() ** 1.4), vida=s.uniform(1, 1.7), p=V(onde) + V((s.uniform(-0.3, 0.3), 0, 0)), v=(s.uniform(-3, 3), s.uniform(-3, 1.5), s.uniform(*forca)), g=12, r=s.uniform(*r), gira=s.uniform(6, 14), cor=s.choice(OURO)) for _ in range(n)], liso=False)


def voam(p, lugares, k=0.6, vel=2.0):
    """Gaivotas batendo asas: (x, y, z, rumo)."""
    for i, (x, y, z, r) in enumerate(lugares):
        g = p.peca(cenario.gaivota(), 0, 0, 0, 0, k)
        def voa(t, g=g, i=i, x=x, y=y, z=z, r=r):
            g[0].location = (x + math.cos(r) * vel * t, y + math.sin(r) * vel * t, z + 0.6 * math.sin(t * 1.3 + i))
            g[0].rotation_euler = (0, 0, r)
            q = math.sin(t * 8 + i * 1.7) * 0.5
            for o in g[1:]: o.rotation_euler = (q if o.name.startswith('asa_e') else -q, 0, 0)
        p.passos.append(voa)


def pronto(p, cor, alcance=900, noite=False):
    fino.areia()
    p.cena.eevee.taa_render_samples = 20  # com 48 a imagem é a mesma e demora mais que o dobro
    for o in bpy.data.objects:  # de noite, a sombra das palmeiras e pedras de fora do quadro vira uma mancha no chão
        if o.name.startswith('chao') or noite and o.name.startswith(('palmeira', 'pedra')): o.visible_shadow = False
    neblina(cor, alcance)
    return p


# ------------------------------------------------------------------ kraken

class Tentaculo:
    """Braço do kraken que dobra de verdade: nasce reto e, a cada quadro, segue uma curva. O ventre olha para -X local."""

    def __init__(self, p, x, y, k, alto, grosso, jeito, semente, rumo=None):
        """jeito(t) devolve (quanto saiu da água, inclinação da base, curva do corpo, rolo da ponta, balanço de lado)."""
        m = fino.tentaculo('tentaculo', [(0, 0, alto * i / 16) for i in range(17)], grosso, semente)
        lados = 48
        for i in range(16 * 8 * lados):  # o ventre é claro do lado das ventosas
            q = sum((m.v[j] for j in m.f[i]), Vector()) / len(m.f[i])
            a = -q.x / max(1e-3, math.hypot(q.x, q.y))
            m.cor[i] = (*rgb('#f0b39a' if a > 0.72 else '#a33a55' if a > 0.45 else '#8c2c4a'), *m.cor[i][3:])
        self.o = p.peca([m], x, y, 0, math.atan2(y, x) if rumo is None else rumo, k)[0]
        self.o.modifiers.clear()
        me = self.me = self.o.data
        co = np.empty(len(me.vertices) * 3, 'f4')
        me.vertices.foreach_get('co', co)
        self.base, self.alto, self.jeito, self.k = co.reshape(-1, 3), alto, jeito, k
        p.passos.append(self.passo)

    def passo(self, t):
        sai, deita, curva, rolo, lado = self.jeito(t)
        n, L = 160, self.alto
        s = np.linspace(0, 1, n)
        a = deita + curva * s ** 1.3 + rolo * np.clip((s - 0.45) / 0.55, 0, 1) ** 2.2
        px, pz = np.concatenate([[0], np.cumsum(-np.sin(a) * L / n)[:-1]]), np.concatenate([[0], np.cumsum(np.cos(a) * L / n)[:-1]])
        u = np.clip(self.base[:, 2] / L, 0, 1)
        sen, co = np.interp(u, s, np.sin(a)), np.interp(u, s, np.cos(a))
        x, y = self.base[:, 0], self.base[:, 1]
        sobra = self.base[:, 2] - u * L
        self.me.vertices.foreach_set('co', np.stack([np.interp(u, s, px) + x * co - sobra * sen, y + lado * u ** 1.6 * L * 0.16, np.interp(u, s, pz) + x * sen + sobra * co], -1).astype('f4').ravel())
        self.me.update()
        self.o.location.z = -(1 - sai) * L * self.k * 1.04 - 2.5 * self.k


def cabeca_do_kraken(p, onde, sobe):
    """O corpo atrás do navio: manto enrugado e dois olhos amarelos."""
    m = Malha('kraken', semente=4)
    m.pedra((0, 0, 0), (11, 9.5, 15), '#8c2c4a', rugas=0.2, detalhe=5)
    m.pedra((0, -2, -7), (14, 11, 8), '#a33a55', rugas=0.22, detalhe=5, semente=3)
    for s in (-1, 1): m.pedra((s * 5.6, -8.8, -2.2), (3.5, 2.2, 3.1), '#8c2c4a', rugas=0.12, detalhe=4, semente=7)
    o = p.peca([m])[0]
    o.modifiers.clear()
    for s in (-1, 1):
        q = Malha('olho')
        q.pedra((0, 0, 0), (2.3, 1.5, 2.0), '#ffc42e', rugas=0)
        e = p.peca([q], s * 5.7, -10.1, -2.3, 0, 1, o)[0]
        fino.pinta(e, material('olho_kraken', '#ffb31f', 2.2))
        f = Malha('pupila')
        f.pedra((0, 0, 0), (0.42, 0.4, 1.55), '#0a0508', rugas=0)
        p.peca([f], s * 5.5, -11.5, -2.3, 0, 1, o)
    def passo(t):
        x, y, z = onde
        o.location = (x, y, entre(-26, z, sobe(t)) + 0.5 * math.sin(t * 1.7))
        o.rotation_euler = (0.06, 0.04 * math.sin(t * 1.2), math.atan2(5 - x, y + 60))  # encara a câmera
    p.passos.append(passo)


def kraken(navio='04_fragata'):
    """O mar ferve, os braços do Kraken sobem em volta do navio e o primeiro desce sobre o convés."""
    p = Palco(luz=0.8)
    p.ceu([(0, '#8fbdb2'), (0.12, '#4f868c'), (0.4, '#24485c'), (1, '#0e2236')], V((0.2, 1, 0.5)), cor_sol='#dff5ee', halo=0.7, disco=9)
    p.sol(V((0.3, 0.8, 0.6)), '#cfeee6', 2.4)
    p.sol(V((-0.5, -0.9, 0.5)), '#9cc4dc', 2.3, 0.5)
    mar = Mar(p, 0.85, '#04242f', '#1f6f78', centro=(0, 0), rumo=0.5, crista=1.5)
    p.nuvens([(-240, 560, 110, 50), (70, 660, 150, 64), (330, 600, 100, 48)], '#5f8b90', 0.12)
    bate = (2.75, 3.75)
    sofre = lambda t: sum(math.exp(-(t - a) * 1.6) * math.sin(min(t - a, 3) * 5) for a in bate if t > a)
    n = NavioFigura(p, mar, lambda t: dict(x=-5 + 5 * (1 - math.exp(-t * 1.1)), y=0, rumo=0.3, balanco=1.4, aderna=0.14 * suave(1.2, 3, t) + 0.16 * sofre(t), arfa=0.05 * suave(1.5, 3, t) + 0.07 * sofre(t), afunda=0.9 * suave(2.7, 4.5, t)), navio, dano=1)
    n.avariar(0)
    p.passos.append(lambda t: n.avariar(0 if t < bate[0] else 1))
    def golpe(t0, a, b):
        """Recua, desce com força e fica enroscado."""
        return lambda t: entre(entre(0, -0.3, suave(t0 - 0.75, t0 - 0.3, t)), 0, suave(t0 - 0.25, t0, t)) + a * suave(t0 - 0.25, t0 + 0.02, t) ** 1.6 + b * math.exp(-max(0, t - t0) * 5) * math.sin(max(0, t - t0) * 16)
    onda = lambda t, f: math.sin(t * 1.5 + f)
    g1, g2 = golpe(bate[0], 1, 0.07), golpe(bate[1], 1, 0.07)
    bracos = [  # x, y, tamanho, nasce, jeito
        (14.5, -6.5, 0.74, 0.55, lambda t: (0.16 + 0.1 * onda(t, 0) + 0.18 * g1(t), 0.25 + 1.55 * g1(t), 3.4 - 1.6 * g1(t) + 0.3 * onda(t, 1), 0.3 * onda(t, 2))),
        (-17, 6, 0.78, 0.95, lambda t: (0.14 + 0.1 * onda(t, 2) + 0.15 * g2(t), 0.3 + 1.45 * g2(t), 3.6 - 1.4 * g2(t), 0.3 * onda(t, 4))),
        (21, 15, 0.86, 1.25, lambda t: (-0.1 + 0.09 * onda(t, 3), 0.55 + 0.2 * onda(t, 1), 5.0 + 0.5 * onda(t, 2), 0.5 * onda(t, 5))),
        (-50, 16, 0.72, 1.5, lambda t: (-0.12 + 0.1 * onda(t, 5), 0.6 + 0.2 * onda(t, 0), 4.8 + 0.5 * onda(t, 4), 0.5 * onda(t, 1))),
        (27, -12, 0.46, 1.75, lambda t: (-0.05 + 0.12 * onda(t, 1), 0.5 + 0.2 * onda(t, 3), 4.9 + 0.5 * onda(t, 0), 0.5 * onda(t, 2)))]
    s, agua = random.Random(7), []
    for i, (x, y, k, t0, j) in enumerate(bracos):
        nasce = lambda t, t0=t0: suave(t0, t0 + 1.25, t) ** 0.8
        Tentaculo(p, x, y, k, 46, 4.6, lambda t, j=j, nasce=nasce: (nasce(t), *j(t)), i + 2)
        mar.marcas.append(lambda px, py, t, x=x, y=y, k=k, t0=t0: 1.0 * suave(t0 - 0.5, t0 + 0.2, t) * np.exp(-((np.hypot(px - x, py - y) - 5.2 * k - 1.5 * suave(t0, t0 + 2, t)) / 2.2) ** 2))
        agua += jorro(t0 - 0.05, (x, y, 0), 420, 19 * k + 4, 0.35, s, (0.07, 0.3), 3.4 * k)
        for _ in range(170):  # o que escorre do braço
            q = s.uniform(0, 1)
            agua.append(dict(t0=t0 + 0.35 + q * 0.9 + s.uniform(0, 1.0), vida=s.uniform(0.5, 1.1), p=(x + s.gauss(0, 2.2 * k), y + s.gauss(0, 2.2 * k), q * 34 * k), v=(s.uniform(-1, 1), s.uniform(-1, 1), 0), g=13, r=s.uniform(0.06, 0.2), cor=s.choice(('#f4fffc', '#d8f3f0', '#bfe6e6'))))
    for _ in range(420):  # o mar ferve antes
        a, r = s.uniform(0, 2 * PI), 20 * s.random() ** 0.5
        agua.append(dict(t0=s.uniform(-0.4, 1.9), vida=s.uniform(0.4, 0.8), p=(math.cos(a) * r, math.sin(a) * r * 0.7, 0), v=(0, 0, s.uniform(2, 6)), g=12, r=s.uniform(0.08, 0.26), cor='#dff6f2'))
    conv = lambda t, x: n.matriz(t) @ n.chao(x, 0)
    tabuas, po = [], []
    for t0, x in zip(bate, (8.5, -9)):
        q = conv(t0, x) + V((0, -1, 1))
        for _ in range(70): tabuas.append(dict(t0=t0, vida=s.uniform(1.1, 2.2), p=q + V((s.gauss(0, 1.5), 0, 0)), v=(s.uniform(-10, 10), s.uniform(-14, 2), s.uniform(4, 15)), g=13, r=s.uniform(0.14, 0.5), gira=s.uniform(5, 16), cor=s.choice(pecas.TABUA)))
        agua += jorro(t0 + 0.05, (q.x, q.y - 7, 0), 420, 17, 0.5, s, (0.06, 0.26), 2)
        po += fumaca(t0, q, (0, -0.4, 1), 20, 7, (0.4, 1.1), (0.7, 1.4), ('#cdd8d4', '#a9bcb8'), s, 0.9)
    Particulas(p, gota(), material('agua_solta', None, 0.15, 0.3), agua)
    Particulas(p, lasca(), material('tabuas', None, 0, 0.9), tabuas, liso=False)
    Particulas(p, gota(3), nevoa('borrifo', 0.1, 0.5), po)
    cabeca_do_kraken(p, (-33, 27, 13), lambda t: suave(2.2, 4.2, t))
    mar.marcas.append(lambda px, py, t: suave(2.2, 3.2, t) * np.exp(-((np.hypot(px + 33, py - 27) - 14) / 3.5) ** 2))
    for i, (x, quem) in enumerate(((3.6, CAPITAO), (0.6, 4), (-3.2, 8), (-5.6, 1))):
        b, q = pirata(p, quem, n.raiz), n.chao(x)
        def passo(t, b=b, q=q, i=i):
            corre = 1.6 * math.sin(t * 2.1 + i * 1.7)
            if t < 0.9 + 0.1 * i: b.atuar('parado', q, -PI / 2, t, i * 0.2)
            elif i % 2: b.correr(q + V((corre, 0.5, 0)), 0 if math.cos(t * 2.1 + i * 1.7) > 0 else PI, t, 15, i)
            else: b.lutar(q, -PI / 2 + 0.5, t, i * 2)
        p.passos.append(passo)
    p.ponto((6, -32, 16), '#cfeaf0', 15000, 5)
    def cam(t):
        k = suave(0.3, 4.2, t)
        return V((entre(15, 5, k), entre(-33, -60, k), entre(3.5, 9, k))) + tremor(t, bate, 0.6), (entre(2, -3, k), 0, entre(8, 15.5, k))
    p.camera(cam, 26)
    return pronto(p, '#3f6f78', 480)


# ------------------------------------------------------------------ erupção

def vulcao_vivo(p, X, Y, raio, alto):
    """Montanha de verdade: encostas com sulcos, boca funda e rios de lava que acendem. Devolve a força da lava."""
    rios = ((-1.35, 1.0), (-2.15, 0.7), (-0.55, 0.62), (0.9, 0.5))
    def forma(x, y):
        dx, dy = x - X, y - Y
        r, a = np.hypot(dx, dy) / raio, np.arctan2(dy, dx)
        sulco = 0.5 * np.sin(a * 9 + 2.2 * np.sin(a * 3) + r * 5) + 0.3 * np.sin(a * 21 + 4 * r) + 0.25 * np.sin(dx * 0.9 + 2 * np.sin(dy * 0.5)) * np.sin(dy * 0.8)
        z = alto * np.clip(1 - r, 0, 1) ** 1.75 * 1.72 + 3 * np.clip(1.35 - r, 0, 1) - 1.2
        boca = alto * 0.93
        z = np.where(z > boca, boca - 1.3 * (z - boca), z)
        return z + sulco * 1.5 * np.clip(r * 4, 0.3, 1) * np.clip((1.25 - r) * 4, 0, 1), r, a
    c = Chao(p, lambda x, y, t: forma(x, y)[0], (X - raio * 1.5, X + raio * 1.5, Y - raio * 1.5, Y + raio * 1.5), (420, 420), '#4a3a36', '#5f7d3c', tom=lambda x, y, z: np.clip((7 - z) / 4, 0, 1) * 0.85, parado=True)
    _, r, a = forma(c.x, c.y)
    lava = np.clip((0.235 - r) / 0.03, 0, 1)
    for a0, ate in rios:
        centro = a0 + 0.16 * np.sin(r * 15 + a0 * 4) + 0.06 * np.sin(r * 37)
        d = np.abs((a - centro + PI) % (2 * PI) - PI) * r * raio
        lava = np.maximum(lava, np.clip((1.0 + 0.8 * r - d) / 0.55, 0, 1) * (r > 0.2) * np.clip((ate - r) * 9, 0, 1))
    c.me.attributes.new('Lava', 'FLOAT', 'POINT').data.foreach_set('value', lava.astype('f4'))
    m = c.me.materials[0] = c.me.materials[0].copy()
    m.name = 'vulcao'
    bpy.data.objects['chao'].name = 'vulcao'
    t, b = m.node_tree, fino.principal(m)
    at = t.nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'Lava'
    lugar = t.nodes.new('ShaderNodeTexCoord').outputs['Object']
    casca = fino.ruido(t, lugar, 0.55, 6)
    viva = fino.conta(t, 'MULTIPLY', at.outputs['Fac'], fino.conta(t, 'MULTIPLY', fino.conta(t, 'SUBTRACT', casca, 0.3), 3.2, prende=True))
    forca = fino.conta(t, 'MULTIPLY', viva, 1.0)
    e = b.inputs['Emission Color']
    for l in list(e.links): t.links.remove(l)
    t.links.new(fino.palco.mistura(t, viva, '#c41f06', '#ff8a1e'), e)
    t.links.new(forca, b.inputs['Emission Strength'])
    cor = b.inputs['Base Color'].links[0].from_socket
    t.links.new(fino.escurece(t, cor, fino.ruido(t, lugar, 0.25, 9), 0.45, 1.6), b.inputs['Base Color'])
    fino.relevo(t, b, fino.ruido(t, lugar, 0.7, 10), 0.9, 1.2)
    return forca.node.inputs[1]


def erupcao():
    """O vulcão explode: lava, cinza e pedras em brasa caem no mar, e a escuna foge."""
    p = Palco(luz=0.5)
    p.ceu([(0, '#ffb877'), (0.08, '#e3805a'), (0.3, '#8a4a52'), (0.65, '#43304a'), (1, '#1f1b33')], V((-0.7, 1, 0.15)), cor_sol='#ffd9a0', halo=0.8, disco=9)
    p.sol(V((-0.7, -0.35, 0.45)), '#ffc08a', 2.6)
    p.sol(V((0.7, -0.6, 0.5)), '#8f8fc8', 1.3, 0.5)
    mar = Mar(p, 0.55, '#14303f', '#3d7f86', centro=(0, 0), rumo=0.5, crista=1.2)
    X, Y, T0 = 26, 92, 1.0
    lava = vulcao_vivo(p, X, Y, 50, 47)
    boca = V((X, Y, 41))
    mar.anel(X, Y, 50, 3, 0.9)
    p.passos.append(lambda t: setattr(lava, 'default_value', 0.9 + 1.5 * suave(0.4, 1.2, t) + 0.25 * math.sin(t * 13)))
    fogareu = p.ponto(boca + V((0, -14, 9)), '#ff6a24', 0, 5)
    p.passos.append(lambda t: setattr(fogareu.data, 'energy', 420000 * suave(T0 - 0.1, T0 + 0.1, t) * (0.55 + 0.45 * math.exp(-max(0, t - T0) * 1.2)) * (0.9 + 0.1 * math.sin(t * 27))))
    s = random.Random(5)
    chama, cinza, brasas = [], [], []
    for i in range(520):
        t0 = T0 + 4 * (i / 520) ** 1.5
        forca = 1.0 if t0 < T0 + 0.5 else 0.72
        chama.append(dict(t0=t0, vida=s.uniform(0.7, 1.7), p=boca + V((s.gauss(0, 2.4), s.gauss(0, 2.4), 0)), v=(s.gauss(0, 7), s.gauss(0, 7), s.uniform(18, 46) * forca), g=22, r=s.uniform(0.25, 0.85), cor=s.choice(('#ffe08a', '#ffb13a', '#ff7a22', '#ff4a18'))))
    for i in range(340):
        t0 = -1.5 + 6.5 * i / 340
        forte = t0 > T0
        cinza.append(dict(t0=t0, vida=s.uniform(3, 4.6), p=boca + V((s.gauss(0, 2), s.gauss(0, 2), 2)), v=(s.uniform(-3, 9), s.gauss(0, 4), s.uniform(14, 34) if forte else s.uniform(5, 9)), freio=0.55, r=s.uniform(2.6, 5.2) if forte else s.uniform(1, 2), cresce=1.5, gira=s.uniform(-0.4, 0.4), cor=s.choice(('#2e2628', '#4a3d3c', '#6b5148', '#8a5a44'))))
    Particulas(p, gota(2), nevoa('chama', 5, 1.2), chama)
    Particulas(p, gota(3), nevoa('cinza', 0.06, 0.95), cinza)
    # pedras em brasa: deixam rastro e caem no mar
    quedas, agua, rastro = [], [], []
    for x, y, voo, t1 in ((-26, 24, 2.4, 1.1), (29, 8, 2.5, 1.15), (-13, -6, 2.9, 1.25), (16, -14, 3.1, 1.4), (-34, 2, 2.9, 1.6), (34, 30, 2.3, 1.9), (2, 34, 2.1, 2.1)):
        v = (V((x, y, 0)) - boca) / voo
        v.z += 0.5 * 20 * voo
        r = s.uniform(1.0, 1.7)
        quedas.append(dict(t0=t1, vida=voo + 0.12, p=boca, v=v, g=20, r=r, gira=5, cor='#ff8a2e'))
        for i in range(46):
            q = voo * i / 46
            rastro.append(dict(t0=t1 + q, vida=s.uniform(0.7, 1.3), p=boca + v * q - V((0, 0, 10 * q * q)), v=(s.gauss(0, 0.8), s.gauss(0, 0.8), 1), r=r * s.uniform(0.5, 0.9), cresce=0.9, cor=s.choice(('#5a4640', '#7b5a4a', '#3c3230'))))
            brasas.append(dict(t0=t1 + q, vida=s.uniform(0.25, 0.5), p=boca + v * q - V((0, 0, 10 * q * q)), v=(s.gauss(0, 2), s.gauss(0, 2), 0), r=r * s.uniform(0.3, 0.6), cor=s.choice(('#ffb13a', '#ff6a1f'))))
        if t1 + voo < 4.9:
            agua += jorro(t1 + voo, (x, y, 0), 700, 22, 0.3, s, (0.07, 0.24), 1.6)
            mar.marcas.append(lambda px, py, t, t0=t1 + voo, x=x, y=y: np.zeros_like(px) if t < t0 else np.exp(-((np.hypot(px - x, py - y) - 7 * (t - t0) ** 0.6) / 2) ** 2) * math.exp(-(t - t0) * 0.7))
    Particulas(p, gota(2), material('brasa_solta', None, 3.5), quedas)
    Particulas(p, gota(2), nevoa('chama', 5, 1.1), brasas)
    Particulas(p, gota(2), nevoa('cinza', 0.06, 0.7), rastro)
    Particulas(p, gota(), material('agua_solta', None, 0.12, 0.4), agua)
    n = nave(p, mar, '02_escuna', -3, 0, PI + 0.3, 3.6, vento=1.3, estado={'aderna': -0.06, 'arfa': 0.04})
    for i, (x, quem) in enumerate(((3, 1), (-1.5, 10), (-5, 7))):
        b, q = pirata(p, quem, n.raiz), n.chao(x)
        p.passos.append(lambda t, b=b, q=q, i=i: b.atuar('parado', q, -PI / 2, t, i * 0.3) if t < T0 + 0.15 * i else b.correr(q + V((1.5 * math.sin(t * 2 + i * 2), 0.5, 0)), 0 if math.cos(t * 2 + i * 2) > 0 else PI, t, 15, i))
    p.camera(lambda t: (V((entre(-4, 2, t / 5), entre(-50, -58, suave(0, 5, t)), 7)) + tremor(t, (T0, T0 + 0.25, T0 + 0.5), 0.55), (entre(3, 1, t / 5), 0, entre(13, 18.5, suave(0.6, 2.4, t)))), 24)
    return pronto(p, '#c9785c', 620)


# ------------------------------------------------------------------ tratos entre capitães

def tratado():
    """Dois capitães se encontram na praia, apertam as mãos e as tripulações comemoram; os navios saúdam ao longe."""
    p, mar, nev = cena('tarde', astro=(-0.1, 1, 0.14), luz=0.4)
    c = praia(p, mar)
    mato(p, c, ((-15, 8, 0.95), (-22, 3, 1.1), (16, 9, 1.0), (23, 3, 1.15)))
    z = c.altura(0, 0)
    navios = [nave(p, mar, nome, x, y, r, 0, rastro=False) for nome, x, y, r in (('03_brigue', -24, 62, 0.25), ('05_galeao', 25, 66, PI - 0.3))]
    _, tampa = p.peca(pecas.bau(), 0, 2.5, z - 0.1, 0.05, 0.3)
    tampa.rotation_euler = (-1.5, 0, 0)
    p.peca(pecas.ouro(), 0, 2.5, z - 0.05, 0.05, 0.3)
    AP = 1.95  # quando as mãos se encontram
    lados = []
    for s, quem in ((-1, CAPITAO), (1, 12)):
        b = desarma(pirata(p, quem))
        lados.append(b)
        def passo(t, b=b, s=s):
            k = suave(0, 1.55, t)
            x = s * entre(5.0, 1.02, k)
            q, rumo = (x, 0, c.altura(x, 0)), 0 if s < 0 else PI
            if t < 1.45: return b.atuar('andar', q, rumo, t)
            vai = suave(1.45, AP, t)
            bala = 0.16 * math.sin((t - AP) * 9) * (AP < t < 3.6) * suave(AP, AP + 0.2, t)
            gesto(b, q, rumo, t, dict(braco_d=(-1.12 + bala, -0.16, 0), antebraco_d=(-0.32 + bala, 0, 0), cabeca=(0.02, 0, 0), tronco=(0.06, 0, 0.1), braco_e=(-0.5, -0.5, 0) if s < 0 else (0.1, -0.75, 0), antebraco_e=(-1.0, 0, 0) if s < 0 else (-1.5, 0, 0)), vai)
        p.passos.append(passo)
    for i, (x, y, quem) in enumerate(((-3.6, 2.9, 3), (-5.7, 2.0, 11), (3.7, 2.9, 5), (5.8, 1.9, 13))):
        b = pirata(p, quem)
        rumo = math.atan2(-y - 1, -x)
        p.passos.append(lambda t, b=b, q=(x, y, c.altura(x, y)), i=i, rumo=rumo: b.atuar('comemorar' if t > AP + 0.3 + i * 0.12 else 'parado', q, rumo, t - (AP if t > AP + 0.3 + i * 0.12 else 0), i * 0.17))
    brilhos(p, (0, -0.2, z + 2.3), AP, AP + 0.9, 110, 1.0)
    moedas(p, (0, 2.2, z + 1.8), AP + 0.2, 4.6, 60, (6, 10), (0.1, 0.17))
    s, tiros = random.Random(3), []
    for t0, i, k in ((2.4, 0, 0), (2.75, 1, 0), (3.2, 0, 1), (3.6, 1, 1)):
        n = navios[i]
        q = n.matriz(t0) @ n.canos[k][1]
        q.y = min(q.y, n.matriz(t0).translation.y - 6)
        tiros.append((t0, q))
    Particulas(p, gota(2), nevoa('chama', 5, 1.1), sum((fogo(t0, q, (0, -1, 0.1), s, 30, 20) for t0, q in tiros), []))
    Particulas(p, gota(3), nevoa('fumaca', 0.14), sum((fumaca(t0, q, (0, -1, 0.3), 26, 10, (0.5, 1.3), (1.5, 3), sorte=s) for t0, q in tiros), []))
    p.ponto((0, -6, z + 5), '#ffe0b8', 380, 1.5)
    p.camera(lambda t: ((entre(2.6, 0.6, suave(0, 4, t)), entre(-8.2, -11.2, suave(1.9, 4.6, t)), z + entre(2.6, 3.1, suave(0, 5, t))), (0, 0, z + entre(1.9, 2.5, suave(1.6, 4.5, t)))), 31)
    return pronto(p, nev)


def suborno():
    """De noite, o ladino olha para os lados e passa um saco de moedas; o corsário pesa na mão e aceita."""
    p, mar, nev = cena('noite', astro=(-0.4, 1, 0.34), luz=1.0)
    c = praia(p, mar)
    mato(p, c, ((-14, 9, 0.95), (-21, 3, 1.1), (15, 10, 1.0), (22, 4, 1.15)))
    z = c.altura(0, 0)
    barril(p, 3.4, 1.9, z - 0.1, 1.0, 0.4)
    barril(p, 5.3, 2.5, z - 0.1, 1.05, 1.4)
    barril(p, -4.6, 2.5, z - 0.1, 1.05, 0.9)
    p.peca(cenario.lanterna(), 3.4, 1.9, z + 2.3, 0.3, 0.11)
    luz = p.ponto((2.6, 0.2, z + 4.0), '#ffb050', 340, 0.4)
    p.passos.append(lambda t: setattr(luz.data, 'energy', 340 * (0.93 + 0.05 * math.sin(t * 17) + 0.04 * math.sin(t * 29))))
    p.ponto((-3, -6, z + 4.5), '#a8c4ff', 260, 1.5)
    la, co = desarma(pirata(p, 14)), desarma(pirata(p, 6))
    PASSA = 2.2
    def ladino(t):
        olha = math.sin(t * 4.2) * (1 - suave(0.9, 1.3, t))
        da, solta = suave(1.1, 1.8, t), suave(PASSA + 0.1, PASSA + 0.7, t)
        q = (-1.45 + 0.25 * da, -0.1, c.altura(-1.3, 0))
        if t > 3.5: return la.atuar('comemorar', q, -0.5, t - 3.5)
        gesto(la, q, 0, t, dict(tronco=(0.16, 0, 0), cabeca=(-0.05, 0, 0.75 * olha), braco_d=(entre(-0.5, -1.2, da - 0.6 * solta), -0.1, 0), antebraco_d=(entre(-1.7, -0.35, da - 0.6 * solta), 0, 0), braco_e=(-0.25, 0.1, 0), antebraco_e=(-1.3, 0, 0)))
    def corsario(t):
        pega, pesa = suave(1.7, PASSA, t), suave(PASSA + 0.05, 2.7, t)
        g = math.sin((t - 2.7) * 10) * suave(2.7, 2.8, t) * (1 - suave(3.7, 4.0, t))
        gesto(co, (1.45 - 0.2 * pega, 0, c.altura(1.3, 0)), PI + 0.85 * suave(2.5, 3.1, t), t, dict(braco_d=(entre(-1.2, -0.5, pesa) - 0.12 * g, entre(-0.1, 0.35, pesa), 0), antebraco_d=(entre(-0.35, -1.25, pesa) - 0.2 * g, 0, 0), cabeca=(0.12 * pesa - 0.1 * suave(3.7, 4.2, t), 0, -0.1), tronco=(-0.1 * suave(3.7, 4.2, t), 0, 0)), max(pega, pesa))
    p.passos += [ladino, corsario]
    saco = p.peca(fino.saco(0.36))[0]
    def leva(t):
        k = suave(PASSA - 0.05, PASSA + 0.1, t)
        pulo = 0.28 * abs(math.sin((t - 2.7) * 5)) * (2.7 < t < 3.8)
        saco.location = mao(la).lerp(mao(co), k) + V((0, -0.06, entre(-0.5, 0.0, suave(PASSA, 2.7, t)) + pulo))
        saco.rotation_euler = (0, 0.2 * math.sin(t * 6), 0.4)
    p.passos.append(leva)
    moedas(p, (1.2, -0.5, z + 2.5), 2.75, 4.4, 34, (2.5, 5), (0.08, 0.13))
    brilhos(p, (1.2, -0.6, z + 2.6), 2.7, 4.8, 80, 0.8)
    p.camera(lambda t: ((entre(-1.6, 0.9, suave(0.5, 4.5, t)), entre(-7.6, -6.9, suave(0, 4.5, t)), z + 2.5), (entre(-0.5, 0.1, suave(0.5, 3, t)), 0, z + 1.9)), 32)
    return pronto(p, nev, noite=True)


def missao():
    """O capitão ergue a caveira de ouro sobre a cabeça e a tripulação explode em festa."""
    p, mar, nev = cena('tarde', astro=(0.05, 1, 0.16), luz=0.35)
    c = praia(p, mar)
    mato(p, c, ((-15, 8, 0.95), (-22, 3, 1.1), (16, 9, 1.0), (23, 3, 1.15)))
    z = c.altura(0, 0)
    m = fino.Malha('palanque')
    fino.caixote(m, (0, 0.6, z - 0.1), (2.7, 2.2, 1.1), 0.08)
    p.peca([m])
    nave(p, mar, '05_galeao', 22, 62, PI - 0.35, 1.5, rastro=False)
    cap, SOBE = pirata(p, CAPITAO), 1.5
    cav = fino.caveira(p)
    cav.scale = (0.235,) * 3
    def ergue(t):
        k = suave(0.55, SOBE, t)
        g = 0.07 * math.sin(t * 7) * suave(SOBE, SOBE + 0.3, t)
        bra, ant, ab = entre(-0.95, -2.75, k) + g, entre(-0.85, -0.15, k), entre(0.0, 0.18, k)
        gesto(cap, (0, 0.55, z + 1.02), -PI / 2, t, dict(braco_d=(bra, ab, 0), braco_e=(bra, -ab, 0), antebraco_d=(ant, 0, 0), antebraco_e=(ant, 0, 0), cabeca=(entre(0.15, -0.28, k), 0, 0), tronco=(-0.07 * k, 0, 0)))
        meio = (mao(cap, 'd') + mao(cap, 'e')) / 2
        cav.location = meio + V((0, entre(-0.28, 0, k), entre(-0.25, 0.02, k)))
        cav.rotation_euler = (0, 0, 0.16 * math.sin(t * 2.2) * k)
    p.passos.append(ergue)
    for i, (x, y, quem) in enumerate(((-2.9, -0.3, 0), (2.9, -0.4, 3), (-5.0, 0.9, 4), (5.0, 0.8, 7), (-3.4, 2.7, 10), (3.5, 2.8, 2))):
        b = pirata(p, quem)
        rumo = -PI * (0.7 if x > 0 else 0.3)
        t0 = SOBE - 0.1 + i * 0.09
        p.passos.append(lambda t, b=b, q=(x, y, c.altura(x, y)), i=i, rumo=rumo, t0=t0: b.atuar('comemorar' if t > t0 else 'parado', q, rumo, t - t0 if t > t0 else t, i * 0.13 * (t <= t0)))
    # raios de luz atrás da caveira
    topo = V((0, 16, z + 9.5))
    raios = Malha('raios')
    for i in range(14):
        a = 2 * PI * i / 14
        d, l = V((math.cos(a), 0, math.sin(a))), V((-math.sin(a), 0, math.cos(a)))
        raios.grade([[d * 2 - l * 0.2, d * 2 + l * 0.2], [d * 26 - l * 2.8, d * 26 + l * 2.8]], '#ffe7a0', fora=lambda q: V((q.x, -50, q.z)))
    r = Malha.objeto(raios)
    r.modifiers.clear()
    mat = material('raio', '#ffdf8a', 1.6, 1)
    mat.surface_render_method = 'BLENDED'
    fino.principal(mat).inputs['Alpha'].default_value = 0.0
    fino.pinta(r, mat)
    r.visible_shadow = False
    def gira(t):
        r.location, r.rotation_euler = topo, (0, t * 0.35, 0)
        fino.principal(mat).inputs['Alpha'].default_value = 0.22 * suave(SOBE - 0.1, SOBE + 0.5, t)
    p.passos.append(gira)
    brilho = p.ponto((0, -1.6, z + 6), '#ffc85a', 0, 0.8)
    p.passos.append(lambda t: setattr(brilho.data, 'energy', 330 * suave(0.9, SOBE + 0.1, t) * (0.92 + 0.08 * math.sin(t * 19))))
    brilhos(p, (0, 0, z + 5.9), SOBE - 0.2, 4.7, 190, 2.2)
    s = random.Random(9)
    Particulas(p, cenas.moeda(), material('ouro_solto', None, 0.12, 0.35), [dict(t0=s.uniform(SOBE, 4.4), vida=2.4, p=(s.uniform(-6.5, 6.5), s.uniform(-2, 3), z + 10), v=(0, 0, -s.uniform(0, 2)), g=5, r=s.uniform(0.11, 0.2), gira=s.uniform(5, 12), cor=s.choice(OURO)) for _ in range(130)], liso=False)
    p.ponto((0, -7, z + 4), '#ffe0b8', 420, 1.5)
    p.camera(lambda t: ((entre(-2.6, 0.5, suave(0, 4.5, t)), entre(-7.4, -12.6, suave(0.7, 3.2, t)), z + entre(2.7, 2.9, suave(0.5, 3, t))), (0, 0, z + entre(3.0, 3.75, suave(0.6, 2.2, t)))), 31)
    return pronto(p, nev)


# ------------------------------------------------------------------ estaleiro

def estaleiro(navio='03_brigue'):
    """Navio novo: desce a rampa de madeira, entra na água com estrondo e a turma festeja."""
    p, mar, nev = cena('dia', astro=(0.9, 0.7, 0.4), luz=0.05, ondas=0.3, centro=(8, 0), rumo=-2.8)
    alto = lambda x, y=0, t=0: 4.6 - 11.5 * np.clip((x + 9) / 42, 0, 1) ** 1.15 + 0.3 * np.sin(x * 0.3 + y * 0.2) * np.clip((np.abs(y) - 7) / 5, 0, 1) + 2.2 * np.clip((np.abs(y) - 16) / 16, 0, 1) * np.clip((6 - x) / 20, 0, 1)
    c = Chao(p, alto, (-80, 50, -46, 80), (260, 240), '#f0d497', tom=lambda x, y, z: np.clip((z - 4.7) / 1.0, 0, 1) * np.clip((4 - x) / 10, 0, 1), parado=True)
    mar.marcas.append(lambda x, y, t: 0.9 * np.exp(-((alto(x, y) + 0.35 + 0.25 * math.sin(t * 1.4)) / 0.5) ** 2) * (x < 48) * (np.abs(y) < 60))
    palmeiras(p, c, ((-30, 26, 1.1), (-16, 34, 1.0), (-44, 20, 1.2), (-4, 30, 0.9), (-52, 34, 1.1)))
    for x, y, g in ((-34, 36, 0.2), (-22, 42, -0.3)): p.peca(pecas.cabana(), x, y, c.altura(x, y), g, 1.0)
    rampa = lambda x: 4.9 - 11.5 * max(0, min(1, (x + 9) / 42)) ** 1.15
    m = fino.Malha('rampa')
    for i in range(26):
        x = -34 + i * 2.6
        m.tubo([(x, -6.4, rampa(x) + 0.1), (x, 6.4, rampa(x) + 0.1)], 0.42, pecas.MADEIRA[i % 4], lados=8)
    for s in (-1, 1):
        for i in range(12):
            a, b = -36 + i * 5.6, -36 + (i + 1) * 5.6
            m.tubo([(a, s * 3, rampa(a) + 0.75), (b, s * 3, rampa(b) + 0.75)], 0.34, pecas.TABUA[i % 4], lados=6)
    for s in (-1, 1):  # andaimes
        for i in range(4):
            x = -32 + i * 7
            m.tubo([(x, s * 9.5, c.altura(x, s * 9.5) - 1), (x, s * 9.5, 17)], 0.3, pecas.MADEIRA[i % 4], lados=6)
        for h in (9, 14): m.caixa((-21.5, s * 9.5, h), (24, 1.8, 0.35), pecas.TABUA[h % 4])
    p.peca([m])
    p.peca(pecas.madeira(), -2, -15.5, c.altura(-2, -15.5), 0.5, 0.45)
    SAI, CAI = 0.85, 2.35
    fundo = 3.1  # do fundo do casco à linha d'água
    def anda(t):
        u = max(0, t - SAI)
        x = -19 + (15.0 * u ** 2 / 2 if u < 1.9 else 27.1 + (28.5 * (1 - math.exp(-(u - 1.9) * 1.0))) * 0.55)
        agua = suave(1, 11, x)
        h = entre(rampa(x - 4) + fundo + 0.7, 0, agua)
        incl = -math.atan2(rampa(x - 5) - rampa(x + 5), 10) * (1 - suave(3, 13, x))
        pulo = math.exp(-max(0, t - CAI) * 1.5) * math.sin(max(0, t - CAI) * 4.2) if t > CAI else 0
        treme = 0.012 * math.sin(t * 50) * (0.2 < t < SAI)
        return dict(x=x, y=0, rumo=0, balanco=agua, arfa=incl - 0.1 * pulo, aderna=treme + 0.05 * pulo, afunda=-h + 1.1 * pulo)
    n = NavioFigura(p, mar, anda, navio)
    marca = n.espuma
    mar.marcas.remove(marca)
    mar.marcas.append(lambda x, y, t: marca(x, y, t) * suave(0, 8, anda(t)['x']))
    s, agua = random.Random(4), []
    for i in range(3000):
        t0 = CAI - 0.25 + 1.1 * s.random() ** 1.5
        x, lado = anda(t0)['x'] + s.uniform(0, 14), s.choice((-1, 1))
        f = math.exp(-(t0 - CAI + 0.25) * 1.2)
        agua.append(dict(t0=t0, vida=s.uniform(0.8, 1.6), p=(x, lado * s.uniform(2.5, 4.5), 0), v=(s.uniform(2, 12) * f, lado * s.uniform(3, 15) * f, s.uniform(5, 19) * f), g=13, r=s.uniform(0.05, 0.22), cor=s.choice(('#f4fffc', '#d8f3f0', '#bfe6e6'))))
    Particulas(p, gota(), material('agua_solta', None, 0.1, 0.4), agua)
    mar.marcas.append(lambda x, y, t: np.zeros_like(x) if t < CAI else np.exp(-((np.hypot((x - 12) * 0.7, y) - 9 * (t - CAI) ** 0.6) / 2.4) ** 2) * math.exp(-(t - CAI) * 0.55))
    Particulas(p, gota(3), nevoa('poeira', 0.05, 0.5), [dict(t0=SAI + i * 0.018, vida=s.uniform(0.9, 1.6), p=(anda(SAI + i * 0.018)['x'] - 8 + s.gauss(0, 3), s.choice((-1, 1)) * s.uniform(3, 5), rampa(anda(SAI + i * 0.018)['x'] - 8) + 0.5), v=(0, s.gauss(0, 2), s.uniform(1, 3)), freio=1, r=s.uniform(0.4, 1.0), cresce=1.4, cor=s.choice(('#e9d3a4', '#d8bf8c'))) for i in range(95)])
    # quem solta o calço e quem festeja
    calco = fino.Malha('calco')
    calco.caixa((0, 0, 0), (1.5, 1.2, 1.2), pecas.MADEIRA[3])
    cal = p.peca([calco])[0]
    def voa(t):
        u = max(0, t - 0.7)
        cal.location = (-4.6 + 3 * u, -5.6 - 6 * u, max(c.altura(-4.6, -7) + 0.5, rampa(-4.6) + 1.3 + 7 * u - 9 * u * u))
        cal.rotation_euler = (u * 5 * (u < 1), 0.1, 0)
    p.passos.append(voa)
    mestre = pirata(p, 11)
    q0 = V((-4.6, -8.2, c.altura(-4.6, -8.2)))
    bate = lambda t: (suave(0.1, 0.45, t) - suave(0.5, 0.7, t))
    p.passos.append(lambda t: mestre.atuar('comemorar', q0, -PI / 2 + 0.5, t - 1.2) if t > 1.2 else gesto(mestre, q0, PI / 2, t, dict(braco_d=(-0.6 - 1.9 * bate(t), 0.1, 0), antebraco_d=(-0.3 - 0.8 * bate(t), 0, 0), tronco=(0.3 - 0.35 * bate(t), 0, 0))))
    fino.na_mao(p, mestre, fino.martelo(), giro=(-PI / 2, 0, 0), k=0.95)
    for i, (x, y, quem) in enumerate(((1.0, -12.6, CAPITAO), (5.0, -11.4, 1), (-9, -11.5, 9), (8.4, -12.6, 10), (-13.5, -12, 5))):
        b = pirata(p, quem)
        q = (x, y, c.altura(x, y))
        p.passos.append(lambda t, b=b, q=q, i=i: gesto(b, q, math.atan2(-q[1], anda(t)['x'] - q[0]), t, {}, 0, fase=i * 0.2) if t < CAI + 0.15 * i else b.atuar('comemorar', q, entre(math.atan2(-q[1], 20 - q[0]), -PI / 2 + 0.3, 0.55), t - CAI - 0.15 * i))
    voam(p, ((-14, 30, 24, 0.2), (2, 40, 29, 0.1), (30, 34, 26, 2.9)), 0.8)
    def cam(t):
        k = suave(0.9, 3.6, t)
        return V((entre(4, 20, k), entre(-36, -42, k), entre(8, 9.5, k))) + tremor(t, (CAI,), 0.3), (entre(-13, 11, k), 0, entre(11.5, 12, k))
    p.camera(cam, 23)
    return pronto(p, nev)


# ------------------------------------------------------------------ golpes de mão leve e de pá

def roubo():
    """O ladino chega na ponta dos pés, leva o saco do dono que ronca e some; o dono acorda tarde demais."""
    p, mar, nev = cena('noite', astro=(-0.4, 1, 0.34), luz=1.0)
    c = praia(p, mar)
    mato(p, c, ((-14, 9, 0.95), (-21, 3, 1.1), (15, 10, 1.0), (22, 4, 1.15)))
    z = c.altura(0, 0)
    PEGA, ACORDA = 1.95, 3.35
    la, dono = desarma(pirata(p, 14)), desarma(pirata(p, 8))
    saco = p.peca(fino.saco(0.5))[0]
    def ladino(t):
        if t < 1.55:
            x = entre(5.6, 1.45, suave(0, 1.55, t))
            return gesto(la, (x, -1.5, c.altura(x, -1.5)), PI, t, dict(braco_d=(-1.25, 0.25, 0), antebraco_d=(-1.5, 0, 0), braco_e=(-1.25, -0.25, 0), antebraco_e=(-1.5, 0, 0), tronco=(0.3, 0, 0)), 0.8, 'andar')
        if t < 2.45:
            k = suave(1.55, PEGA, t) - suave(PEGA + 0.1, 2.45, t)
            return gesto(la, (1.45, -1.5, z), PI, t, dict(tronco=(0.25 + 0.55 * k, 0, 0), cabeca=(-0.3 * k, 0, 0), braco_d=(-1.25 - 0.1 * k, 0, 0), antebraco_d=(-0.9 + 0.6 * k, 0, 0), braco_e=(-1.25 - 0.1 * k, 0, 0), antebraco_e=(-0.9 + 0.6 * k, 0, 0)))
        foge = suave(2.45, 2.7, t)
        x = 1.45 + 0.9 * (t - 2.45) + 0.55 * max(0, t - ACORDA) ** 1.3
        g = math.sin(t * (9 if t < ACORDA else 17))
        la.pose((x, -1.5 - 0.3 * (t - 2.45), c.altura(x, -1.5) + 0.1 * abs(g)), entre(PI, 2 * PI - 0.25, foge), (0.85 * g, -0.85 * g), inclina=0.2, cabeca=(0, 0, 0.7 * (ACORDA - 0.9 < t < ACORDA + 0.1)), braco_d=(-2.4, 0.35, 0), antebraco_d=(-1.2, 0, 0), braco_e=(-0.9 * g, -0.15, 0), antebraco_e=(-1.1, 0, 0))
    p.passos.append(ladino)
    def leva(t):
        k = suave(PEGA - 0.05, PEGA + 0.12, t)
        ombro = suave(2.35, 2.7, t)
        meio = (mao(la, 'd') + mao(la, 'e')) / 2
        saco.location = V((0.0, -1.55, z - 0.05)).lerp(meio.lerp(mao(la, 'd'), ombro) + V((0, 0, entre(-0.8, -0.95, ombro))), k)
        saco.rotation_euler = (0, 0.12 * math.sin(t * 9) * k, 0.4)
    p.passos.append(leva)
    def dorme(t):
        k = suave(ACORDA, ACORDA + 0.35, t)
        ronco = math.sin(t * 3.2)
        g = 0.18 * k * math.sin(t * 14)
        dono.pose((-2.5, entre(-0.1, -0.5, k), z + entre(-0.95, 0.35 * math.sin(PI * min(1, (t - ACORDA) * 2.2)) * (t < ACORDA + 0.46), k)), entre(-PI / 2 + 0.25, -0.45, k), (entre(1.35, 0.25, k), entre(1.5, -0.2, k)), inclina=entre(-0.16, 0.05, k), tronco=(entre(0.05 * ronco, 0.1, k), 0, 0),
                  cabeca=(entre(0.28 + 0.1 * ronco, -0.1, k), entre(0.22, 0, k), 0), braco_d=(entre(-0.15, -1.55, k) + g, entre(0.25, 0.1, k), 0), antebraco_d=(entre(-0.9, -0.1, k), 0, 0), braco_e=(entre(-0.1, -0.3, k), entre(-0.35, -2.3, k) + g, 0), antebraco_e=(entre(-0.8, -0.9, k), 0, 0))
    p.passos.append(dorme)
    p.peca(pecas.rum(), -4.1, -0.9, c.altura(-4.1, -0.9) - 0.05, 0.4, 0.16)
    p.peca(pecas.bau(), -2.7, 1.9, z - 0.15, 0.12, 0.3)
    s = random.Random(2)
    Particulas(p, cenas.moeda(), material('ouro_solto', None, 0.12, 0.35), [dict(t0=(t0 := s.uniform(2.6, 4.8)), vida=6, p=(1.45 + 0.9 * (t0 - 2.45) + 0.55 * max(0, t0 - ACORDA) ** 1.3 - 0.6, -1.7 + s.gauss(0, 0.3), z + 1.6), v=(s.uniform(-1, 0), s.uniform(-1, 0.3), 1.2), g=9, r=s.uniform(0.1, 0.16), gira=8, cor=s.choice(OURO)) for _ in range(34)], liso=False)
    p.ponto((0.5, -5, z + 5), '#ffd0a0', 430, 1.4)
    fogueira(p, c, -6.3, 0.6)
    p.camera(lambda t: ((entre(1.4, 0.8, t / 5), -10.4, z + 3.1), (entre(0.3, 0.6, t / 5), 0, z + 1.7)), 31)
    return pronto(p, nev, noite=True)


def fogueira(p, c, x, y):
    z, s = c.altura(x, y), random.Random(3)
    m = fino.Malha('lenha')
    for i in range(5):
        a = i * 1.26
        m.tubo([(x + math.cos(a) * 0.9, y + math.sin(a) * 0.9, z), (x - math.cos(a) * 0.15, y - math.sin(a) * 0.15, z + 1.0)], 0.13, pecas.MADEIRA[i % 4], lados=8)
        for k in (0, 0.63): m.pedra((x + math.cos(a + k) * 1.25, y + math.sin(a + k) * 1.25, z + 0.05), (0.3, 0.3, 0.25), '#6b655e', semente=i)
    p.peca([m])
    Particulas(p, gota(2), nevoa('chama', 5, 1.1), [dict(t0=-0.6 + 5.6 * i / 230, vida=s.uniform(0.4, 0.75), p=(x + s.gauss(0, 0.25), y + s.gauss(0, 0.25), z + 0.3), v=(s.gauss(0, 0.4), s.gauss(0, 0.3), s.uniform(1.8, 3.6)), r=s.uniform(0.14, 0.34), cor=s.choice(('#ffd35a', '#ff9a2a', '#ff6a1f'))) for i in range(230)])
    l = p.ponto((x + 0.4, y - 0.8, z + 1.8), '#ff8a3a', 300, 0.4)
    p.passos.append(lambda t: setattr(l.data, 'energy', 300 * (0.9 + 0.1 * math.sin(t * 21) * math.sin(t * 8))))


def enterro():
    """Cinco de ouro viram ponto: o baú desce à cova, a areia cobre e o X vermelho marca o lugar."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5))
    cheia, FIM = (lambda t: suave(1.0, 3.2, t)), 3.35
    def areia(x, y, t):
        r = np.hypot(x, y * 1.15)
        z = 2.2 + 0.25 * np.sin(x * 0.31 + 1) * np.cos(y * 0.27) + 0.07 * np.sin(x * 1.3 + y * 0.9) - 5.2 * np.clip((y - 9) / 26, 0, 1) ** 1.3 + 2.2 * np.clip((np.abs(x + 2) - 13) / 20, 0, 1) * np.clip((24 - y) / 14, 0, 1)
        k = 1 - cheia(t)
        return z - 2.7 * k * np.exp(-(r / 3.2) ** 4) + 0.85 * k * np.exp(-((r - 4.3) / 1.0) ** 2) * (1 + 0.3 * np.sin(np.arctan2(y, x) * 5)) + 0.35 * (1 - k) * np.exp(-(r / 2.6) ** 2)
    c = Chao(p, areia, (-60, 60, -28, 44), (300, 190), '#f3d596', tom=lambda x, y, z: np.clip((np.abs(x + 2) - 20) / 7, 0, 1) * np.clip((18 - y) / 6, 0, 1))
    mar.marcas.append(lambda x, y, t: 0.95 * np.exp(-((y - 26.5 - 1.3 * math.sin(t * 1.3) - 0.8 * np.sin(x * 0.18 + 1)) / 1.5) ** 2) * (np.abs(x) < 62))
    mato(p, c, ((-19, 9, 0.95), (-26, 3, 1.15), (21, 11, 1.0), (28, 4, 1.2)))
    nave(p, mar, '02_escuna', -24, 74, 0.3, 1, rastro=False)
    bau, tampa = p.peca(pecas.bau(), 0, 0, 0, 0.12, 0.42)
    ouro = p.peca(pecas.ouro(), 0, 0, 0, 0.12, 0.42)[0]
    fecha = lambda t: suave(0.45, 0.85, t)
    def desce(t):
        z = entre(0.35, -0.6, suave(0.0, 0.45, t)) - 1.4 * suave(1.6, 3, t)
        bau.location = ouro.location = (0, 0, z)
        tampa.rotation_euler = (-1.7 * (1 - fecha(t)), 0, 0)
        ouro.scale = (0.42 * (fecha(t) < 1),) * 3
    p.passos.append(desce)
    luz = p.ponto((0, -1, 4), '#ffc24a', 0, 0.8)
    p.passos.append(lambda t: setattr(luz.data, 'energy', 420 * (1 - fecha(t))))
    brilhos(p, (0, -0.4, 3.0), -0.5, 0.6, 70, 2.2)
    s, joga = random.Random(6), []
    for i, (lado, quem) in enumerate(((-1, 7), (1, 3))):
        b = pirata(p, quem)
        x = lado * 5.0
        rumo = PI if lado > 0 else 0
        pa = p.peca(fino.pa())[0]
        pa.parent = b.raiz
        def cobre(t, b=b, pa=pa, x=x, lado=lado, rumo=rumo, i=i):
            q = (x, 0.2, c.altura(x, 0.2, t))
            if t > FIM - 0.1:
                pa.matrix_local = Matrix.Translation((-0.5, 1.15 * lado, 0.15)) @ Matrix.Rotation(0.12, 4, 'Y')
                return b.atuar('comemorar', q, -PI * (0.7 if lado > 0 else 0.3), t - FIM + 0.1)
            g = math.sin((t - 0.95 - 0.19 * i) * 2 * PI / 0.38) * (0.75 < t)
            b.pose(q, rumo, (0.35, -0.3), (0.95 + 0.4 * g, 0.75 + 0.4 * g), 0.34 - 0.16 * g, 0.05)
            pa.matrix_local = Matrix.Translation((1.1, 0, 1.3 + 0.3 * g)) @ Matrix.Rotation(-0.55 - 0.5 * g, 4, 'Y') @ Matrix.Translation((0, 0, -1.7)) @ Matrix.Rotation(PI / 2, 4, 'Z')
        p.passos.append(cobre)
        for g in range(6):
            t0 = 0.95 + g * 0.38 + 0.19 * i
            for _ in range(170): joga.append(dict(t0=t0 + s.uniform(0, 0.12), vida=s.uniform(0.55, 0.9), p=(lado * s.uniform(3.4, 4.4), s.uniform(-0.7, 0.7), 3.0), v=(-lado * s.uniform(3, 6.5), s.uniform(-1.5, 1.5), s.uniform(3, 6.5)), g=14, r=s.uniform(0.02, 0.075), cor=s.choice(('#f3dca6', '#e2c388', '#d1ad6e'))))
    for _ in range(200):
        a = s.uniform(0, 2 * PI)
        joga.append(dict(t0=FIM + 0.12, vida=s.uniform(0.4, 0.8), p=(math.cos(a) * 1.6, math.sin(a) * 1.4, 2.6), v=(math.cos(a) * 5, math.sin(a) * 4, s.uniform(1, 4)), g=10, r=s.uniform(0.03, 0.08), cor='#f3dca6'))
    Particulas(p, gota(), material('areia_solta', None, 0, 1), joga)
    xis = p.peca(pecas.xis(), 0, 0, 0, 0.2, 0.42)[0]
    def marca(t):
        k = suave(FIM - 0.15, FIM + 0.12, t)
        xis.location = (0, -0.2, entre(8.5, 2.62, k ** 2))
        xis.scale = (0.44 * (t > FIM - 0.15) * (1 + 0.25 * math.exp(-max(0, t - FIM - 0.1) * 6) * math.sin(max(0, t - FIM - 0.1) * 22)),) * 3
        xis.rotation_euler = (0.12, 0, 0.2 + 2 * (1 - k))
    p.passos.append(marca)
    brilhos(p, (0, -0.6, 3.6), FIM + 0.1, 4.8, 130, 2.6)
    cap = pirata(p, CAPITAO)
    qc = V((-2.2, 4.4, 0))
    p.passos.append(lambda t: cap.atuar('comemorar', V((qc.x, qc.y, c.altura(qc.x, qc.y, t))), -PI / 2 + 0.2, t - FIM) if t > FIM else gesto(cap, V((qc.x, qc.y, c.altura(qc.x, qc.y, t))), -PI / 2 + 0.35, t, dict(braco_d=(-1.2, 0.1, 0), antebraco_d=(-0.2 + 0.1 * math.sin(t * 5), 0, 0), braco_e=(0.1, -0.75, 0), antebraco_e=(-1.5, 0, 0), cabeca=(0.15, 0, 0))))
    p.camera(lambda t: ((entre(3, 0.8, suave(0, 4.5, t)), entre(-12.2, -14.2, suave(2.6, 4.6, t)), entre(8.6, 7.4, suave(0, 4.5, t))), (0, 0, entre(2.3, 3.4, suave(1, 4, t)))), 29)
    return pronto(p, nev)


# ------------------------------------------------------------------ eventos da rodada

def ventos():
    """Ventos alísios: a rajada enche as velas e o galeão dispara com as gaivotas."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5), ondas=0.75, centro=(0, 0), rumo=0.3, luz=0.1, crista=1.3)
    sopra = lambda t: suave(0.5, 1.7, t)
    anda = lambda t: -14 + 2.2 * t + 7.5 * max(0, t - 0.5) ** 2 / (1 + 0.45 * max(0, t - 0.5))
    R = -0.22
    n = NavioFigura(p, mar, lambda t: dict(x=anda(t) * math.cos(R), y=anda(t) * math.sin(R), rumo=R, balanco=1.1, arfa=0.07 * sopra(t), aderna=-0.12 * sopra(t)), '05_galeao', vento=lambda t: entre(0.5, 1.5, sopra(t)))
    linhas = []
    for i in range(9):  # riscos de vento que atravessam a cena
        s = random.Random(i)
        y, h, l = s.uniform(-16, 8), 5 + i * 3.1, s.uniform(16, 26)
        antes = set(bpy.data.objects)
        fino.vento(p, [[(0, 0, 0), (l * 0.3, 0.5, 1.2 * s.uniform(-1, 1)), (l * 0.65, 0, 1.4 * s.uniform(-1, 1)), (l, 0.4, 0)]], raio=0.13, forca=0.42)
        linhas.append((next(iter(set(bpy.data.objects) - antes)), y, h, 0.45 + 0.33 * (i % 5) + 0.12 * i))
    def corre(t):
        base = anda(t)
        for o, y, h, t0 in linhas:
            u = ((t - t0) / 1.5) % 1.15
            o.location = (base - 62 + 100 * u, y, h)
            o.scale = ((1, 1, 1) if t > t0 and u < 1 else (0, 0, 0))
    p.passos.append(corre)
    s, agua = random.Random(3), []
    for i in range(2200):
        t0 = 1.0 + 4 * s.random()
        m = n.matriz(t0)
        lado = s.choice((-1, 1))
        d = V((math.cos(R), math.sin(R), 0))
        v = d * s.uniform(4, 9) + V((-d.y, d.x, 0)) * lado * s.uniform(3, 9) + V((0, 0, s.uniform(3, 9)))
        agua.append(dict(t0=t0, vida=s.uniform(0.5, 1.0), p=m @ V((12.5, lado * 1.4, 0)), v=v * sopra(t0), g=12, r=s.uniform(0.04, 0.17), cor=s.choice(('#f4fffc', '#d8f3f0'))))
    Particulas(p, gota(), material('agua_solta', None, 0.1, 0.4), agua)
    for i, (x, quem) in enumerate(((4, CAPITAO), (0.5, 4), (-3.5, 10))):
        b, q = pirata(p, quem, n.raiz), n.chao(x)
        p.passos.append(lambda t, b=b, q=q, i=i: b.atuar('comemorar' if t > 1.5 + 0.2 * i else 'parado', q, -PI / 2 + 0.4, t, i * 0.2))
    gs = [p.peca(cenario.gaivota(), 0, 0, 0, 0, 0.75) for _ in range(4)]
    def voa(t):
        for i, g in enumerate(gs):
            g[0].location = (anda(t) + (-17, 15, 21, -9)[i] + 1.5 * math.sin(t + i), (-20, -18, -23, -14)[i], (17, 23, 11, 27)[i] + math.sin(t * 1.4 + i))
            g[0].rotation_euler = (0, 0, 0)
            q = math.sin(t * 9 + i * 1.7) * 0.45
            for o in g[1:]: o.rotation_euler = (q if o.name.startswith('asa_e') else -q, 0, 0)
    p.passos.append(voa)
    def cam(t):
        x = anda(t)
        return (x + entre(22, 12, suave(0, 4, t)), entre(-46, -55, suave(0.5, 4, t)), entre(4.5, 7, suave(0, 4, t))), (x + 1, 0, entre(11, 14, suave(0, 3, t)))
    p.camera(cam, 29)
    return pronto(p, nev)


def calmaria():
    """Calmaria: o mar vira espelho; a tripulação desce no bote e rema, mas o navio não sai do lugar."""
    p, mar, nev = cena('tarde', astro=(0.35, 1, 0.3), ondas=0.035, centro=(0, 0), rumo=0.5, luz=0.15, crista=0.1, aspero=0.03)
    n = NavioFigura(p, mar, lambda t: dict(x=-6 + 0.9 * (1 - math.exp(-t * 1.5)), y=3, rumo=-0.15, balanco=0.3), '03_brigue', rastro=False, vento=lambda t: 0.75 * math.exp(-t * 1.6))
    bote = p.peca(cenario.bote(), 0, 0, 0, 0, 0.5)
    puxa = lambda t: math.sin(t * 5.2)
    onde = lambda t: V((15.5 + 0.35 * puxa(t), -7.5, 0.05 * math.sin(t * 2)))
    G = -0.3
    d = V((math.cos(G), math.sin(G), 0))
    p.passos.append(lambda t: (setattr(bote[0], 'location', onde(t)), setattr(bote[0], 'rotation_euler', (0.03 * puxa(t), 0.04 * puxa(t), G))))
    for i, (a, quem) in enumerate(((1.9, 3), (0.2, 13), (-1.7, 12))):
        b = pirata(p, quem)
        def rema(t, b=b, a=a, i=i):
            q = onde(t) + d * a + V((0, 0, -0.15))
            r = puxa(t - 0.06 * i)
            if i == 2: b.pose(q, G, (0.1, -0.1), cabeca=(0, 0, 0.1), braco_d=(-1.5, 0.05, 0), antebraco_d=(-0.1 - 0.15 * r, 0, 0), braco_e=(0.1, -0.75, 0), antebraco_e=(-1.5, 0, 0))
            else: b.pose(q, G + PI, (1.35, 1.35), inclina=-0.05 + 0.3 * r, braco_d=(-1.15 - 0.3 * r, 0.1, 0), antebraco_d=(-0.5 + 0.4 * r, 0, 0), braco_e=(-1.15 - 0.3 * r, -0.1, 0), antebraco_e=(-0.5 + 0.4 * r, 0, 0))
        p.passos.append(rema)
    Cabo(p, lambda t: catenaria(n.matriz(t) @ V((12.5, 0, 6)), onde(t) - d * 3.9 + V((0, 0, 1.0)), entre(0.9, 0.25, 0.5 + 0.5 * puxa(t))), raio=0.07)
    for i in range(7):  # círculos dos remos na água parada
        t0 = i * 0.7 + 0.1
        for s in (-1, 1):
            c0 = onde(t0) + V((-d.y, d.x, 0)) * s * 4.1 - d * 0.6
            mar.marcas.append(lambda x, y, t, t0=t0, c0=c0: np.zeros_like(x) if t < t0 else 0.75 * np.exp(-((np.hypot(x - c0.x, y - c0.y) - 2.6 * (t - t0) ** 0.7) / 0.3) ** 2) * math.exp(-(t - t0) * 1.5))
    for i, (x, quem) in enumerate(((2.5, CAPITAO), (-2, 11))):
        b, q = pirata(p, quem, n.raiz), n.chao(x)
        abana = lambda t, i=i: 0.35 * math.sin(t * 7 + i)
        p.passos.append(lambda t, b=b, q=q, i=i: gesto(b, q, -PI / 2 + 0.3, t, dict(braco_d=(-1.9, 0.35, 0), antebraco_d=(-1.3 + abana(t), 0, 0), cabeca=(0.18, 0, 0), tronco=(0.1, 0, 0))))
    p.camera(lambda t: ((entre(12, 7, suave(0, 5, t)), entre(-42, -47, suave(0, 5, t)), entre(4.5, 7, suave(0, 5, t))), (entre(3.5, 2.5, suave(0, 5, t)), 0, 10)), 25)
    return pronto(p, nev)


def polvora():
    """Pólvora molhada: debaixo de chuva, a artilheira acende o canhão e só sai uma bufada; a bala cai da boca."""
    p, nev, z = cartas.conves('noite', luz=1.05)
    casco = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('casco'))
    m = bmesh.new()  # sem a escotilha, que ficaria na frente do canhão
    m.from_mesh(casco.data)
    bmesh.ops.delete(m, geom=[v for v in m.verts if -3.6 < v.co.x < 1.2 and abs(v.co.y) < 2.2 and z + 0.02 < v.co.z < z + 1], context='VERTS')
    m.to_mesh(casco.data)
    m.free()
    k = 0.125
    p.peca(cenario.canhao_mesa(), 1.1, 0.35, z, 0, k)
    boca = V((1.1 + 15.0 * k, 0.35, z + 10.6 * k))
    FOGO = 1.7
    b = pirata(p, 7)
    def atira(t):
        q = (-1.9, 0.1, z)
        acende, susto = suave(0.3, 1.0, t) - suave(1.35, 1.6, t), suave(2.9, 3.3, t)
        tapa = suave(1.35, 1.7, t) * (1 - suave(2.3, 2.7, t))
        g = math.sin(t * 9) * susto
        gesto(b, q, entre(-0.15, -0.75, susto), t, dict(tronco=(0.12 + 0.3 * acende - 0.1 * tapa + 0.1 * susto, 0, 0), cabeca=(0.1 * acende + 0.2 * suave(2.3, 2.7, t) - 0.1 * susto, 0, 0.14 * g),
                                          braco_d=(-0.5 - 0.95 * acende - 1.8 * tapa - 1.9 * susto, 0.1 + 0.6 * tapa + 0.6 * susto, 0), antebraco_d=(-0.6 + 0.4 * acende - 1.3 * tapa - 0.9 * susto, 0, 0),
                                          braco_e=(-0.2 - 2.1 * tapa - 2.2 * susto, -0.3 - 0.4 * tapa - 0.4 * susto, 0), antebraco_e=(-0.5 - 1.4 * tapa - 1.0 * susto, 0, 0)))
    p.passos.append(atira)
    # mecha: faísca que apaga
    m = Malha('mecha')
    m.tubo([(0, 0, -0.1), (0, 0, 1.0)], 0.05, pecas.MADEIRA[2])
    mecha = fino.na_mao(p, b, [m], giro=(-PI / 2, 0, 0))
    p.passos.append(lambda t: setattr(mecha, 'scale', (1, 1, 1)) if t < FOGO else setattr(mecha, 'scale', (0, 0, 0)))
    s = random.Random(2)
    ouvido = V((1.1 - 8 * k, 0.35, z + 13.2 * k))
    faisca = [dict(t0=s.uniform(0.95, FOGO), vida=s.uniform(0.12, 0.3), p=ouvido, v=(s.gauss(0, 1.3), s.gauss(0, 1.3), s.uniform(1, 3.2)), g=7, r=s.uniform(0.012, 0.035), cor=s.choice(('#fff2b0', '#ffc04a'))) for _ in range(190)]
    Particulas(p, gota(), material('faisca', None, 7), faisca)
    luz = p.ponto(ouvido + V((0, -0.5, 0.4)), '#ffb04a', 0, 0.2)
    p.passos.append(lambda t: setattr(luz.data, 'energy', 60 * (0.95 < t < FOGO) * (0.7 + 0.3 * math.sin(t * 60))))
    Particulas(p, gota(3), nevoa('fumaca', 0.2, 0.8), fumaca(FOGO + 0.05, boca, (1, -0.1, 0.25), 26, 2.4, (0.1, 0.26), (1.0, 2.2), ('#cfd6dc', '#aab4bd', '#8d98a3'), s, 0.4) + [dict(t0=FOGO + s.uniform(0, 2.6), vida=s.uniform(0.9, 1.5), p=ouvido, v=(s.gauss(0, 0.15), 0, 0.9), r=s.uniform(0.05, 0.1), cresce=1.6, cor='#b9c3cb') for _ in range(26)])
    bala = Malha('bala')
    bala.pedra((0, 0, 0), (0.24,) * 3, pecas.FERRO, rugas=0)
    o = p.peca([bala])[0]
    def cai(t):
        u = t - FOGO - 0.35
        if u < 0: o.location = boca - V((entre(0.9, 0.05, suave(-0.35, 0, u)), 0, 0))
        else:
            h, q = boca.z - z - 0.24, math.sqrt(2 * (boca.z - z - 0.24) / 12)
            zz = boca.z - 6 * u * u if u < q else z + 0.24 + 0.32 * abs(math.sin((u - q) * 9)) * math.exp(-(u - q) * 4)
            o.location = (boca.x + 0.1 + 0.55 * min(u, 1.7) , boca.y - 0.5 * min(u, 1.7), zz)
        o.rotation_euler = (0, max(0, u) * 3, 0)
    p.passos.append(cai)
    for i, (x, y) in enumerate(((3.3, 1.6), (-3.6, 1.3))): barril(p, x, y, z, 0.62, i)
    antes = set(bpy.data.objects)
    for dz in (0, 7): chuva(p, (13, 7, 7), (-5, -3, z - 0.2 + dz), 430, 0.55, 0.01)
    gotas = list(set(bpy.data.objects) - antes)
    p.passos.append(lambda t: [setattr(g, 'location', (-0.28 * ((t * 15) % 7), 0, -((t * 15) % 7))) for g in gotas])
    Particulas(p, gota(), material('pingo', None, 0.3, 0.2), [dict(t0=s.uniform(-0.2, 5), vida=s.uniform(0.15, 0.3), p=(s.uniform(-4, 5), s.uniform(-1.8, 2), z + 0.03), v=(s.gauss(0, 0.6), s.gauss(0, 0.6), s.uniform(0.6, 1.5)), g=9, r=s.uniform(0.012, 0.03), cor='#cfe4f2') for _ in range(1300)])
    agua = Malha('poca')
    for x, y, r in ((0.2, -1.1, 1.0), (3.2, -0.6, 0.9), (-2.6, -1.3, 0.8)): agua.pedra((x, y, z + 0.01), (r, r * 0.45, 0.03), '#5f86a8', rugas=0.12)
    fino.pinta(p.peca([agua])[0], material('agua_poca', '#4f7390', 0.05, 0.03))
    raio = p.ponto((-6, 12, z + 16), '#cfe0ff', 0, 3)
    p.passos.append(lambda t: setattr(raio.data, 'energy', 16000 * max(math.exp(-abs(t - 0.45) * 16), math.exp(-abs(t - 3.5) * 14))))
    p.ponto((0.4, -4, z + 3.6), '#ffd6a8', 250, 1.0)
    p.ponto((4, -3.5, z + 3.2), '#9fc4ff', 170, 1.2)
    p.camera(lambda t: ((entre(-0.6, 1.4, suave(0.8, 4.2, t)), -4.7, z + entre(2.4, 2.1, t / 5)), (entre(-0.3, 0.55, suave(0.8, 3, t)), 0.5, z + 1.45)), 19)
    return pronto(p, nev)


def patrulha():
    """Patrulha da Coroa: o brigue de bandeira azul e branca atira de aviso e a chalupa pirata dá meia-volta."""
    p, mar, nev = cena('dia', astro=(-0.7, 1, 0.5), ondas=0.45, centro=(0, 0), rumo=0.5, luz=0.1)
    ilha(p, 40, 74, 36, 24, 3, 5)
    p.peca([pecas.forte()[0]], 36, 70, 5.6, 0.2, 1.3)
    palmeiras(p, type('C', (), {'altura': staticmethod(lambda x, y: 4.6)}), ((16, 72, 1.0), (58, 70, 1.1), (64, 76, 0.9)))
    n = nave(p, mar, '03_brigue', -12, 10, -0.12, 2.6)
    me = n.bandeira.me
    me.materials.clear()
    for nome, cor in (('coroa', '#1f4fa0'), ('cruz', '#f6efe0')): me.materials.append(material(nome, cor))
    me.polygons.foreach_set('material_index', [1 if i // 22 in (4, 5) or i % 22 in (9, 10, 11, 12) else 0 for i in range(len(me.polygons))])
    vira = lambda t: suave(1.7, 4.2, t)
    fx = lambda t: 19 - 3.2 * min(t, 2.1) + 1.2 * max(0, t - 2.1) ** 2
    f = NavioFigura(p, mar, lambda t: dict(x=fx(t), y=-15 - 3.5 * vira(t), rumo=PI - (PI - 0.35) * -vira(t), balanco=1.2, aderna=0.14 * math.sin(PI * vira(t))), '01_chalupa')
    marca, T = f.espuma, 0.6  # a chalupa é pequena perto do brigue
    mar.marcas[mar.marcas.index(marca)] = lambda x, y, t: marca(fx(t) + (x - fx(t)) / T, f.andar(t)['y'] + (y - f.andar(t)['y']) / T, t)
    p.passos.append(lambda t: setattr(f.raiz, 'matrix_world', f.matriz(t) @ Matrix.Translation((0, 0, 0.4)) @ Matrix.Scale(T, 4)))
    tiros = [(1.3, 0), (1.65, 1)]
    s, bocas = random.Random(5), [(t0, n.matriz(t0) @ n.canos[k][1]) for t0, k in tiros]
    alvos = [V((2, -24, 0)), V((-1, -15, 0))]
    agua, balas = [], []
    for (t0, b), a in zip(bocas, alvos):
        v = (a - b) / 0.62
        v.z += 0.5 * 9 * 0.62
        balas.append(dict(t0=t0, vida=0.64, p=b, v=v, g=9, r=0.42, cor='#23282e'))
        agua += jorro(t0 + 0.62, a, 520, 20, 0.22, s, (0.06, 0.26), 0.8)
        mar.marcas.append(lambda x, y, t, t0=t0 + 0.62, a=a: np.zeros_like(x) if t < t0 else np.exp(-((np.hypot(x - a.x, y - a.y) - 6 * (t - t0) ** 0.6) / 1.7) ** 2) * math.exp(-(t - t0) * 0.7))
    Particulas(p, gota(2), nevoa('chama', 5, 1.1), sum((fogo(t0, b, (0, -1, 0.06), s, 60) for t0, b in bocas), []))
    clarao(p, [(t0, b + V((0, -2, 0.6))) for t0, b in bocas])
    Particulas(p, gota(3), nevoa('fumaca', 0.14), sum((fumaca(t0, b, (0.1, -1, 0.14), 50, 15, (0.4, 1.2), (1.5, 3.1), sorte=s) for t0, b in bocas), []))
    Particulas(p, gota(2), material('ferro_solto', None, 0, 0.4), balas)
    Particulas(p, gota(), material('agua_solta', None, 0.1, 0.4), agua)
    for i, (x, quem) in enumerate(((1.5, 8), (-3, 14))):
        b, q = pirata(p, quem, f.raiz), f.chao(x, 0)
        p.passos.append(lambda t, b=b, q=q, i=i: b.atuar('parado', q, 0, t, i * 0.4) if t < 1.9 else b.pose(q, 0.3, (0.3 * math.sin(t * 15), -0.3 * math.sin(t * 15)), braco_d=(-2.5 + 0.3 * math.sin(t * 13), 0.6, 0), braco_e=(-2.5 - 0.3 * math.sin(t * 13), -0.6, 0)))
    voam(p, ((-20, 10, 30, 0.1), (24, 20, 27, 3.0)), 0.8)
    p.camera(lambda t: (V((entre(3, 9, suave(0, 4.5, t)), entre(-55, -59, t / 5), entre(7, 9, t / 5))) + tremor(t, [a for a, _ in tiros], 0.25), (entre(-3, 2, suave(0.5, 4, t)), 0, 11.5)), 28)
    return pronto(p, nev)


def feira():
    """Feira de contrabando: a barraca abre na praia, o rum troca de mãos e o ouro corre."""
    p, mar, nev = cena('tarde', astro=(-0.35, 1, 0.2), luz=0.4)
    c = praia(p, mar)
    mato(p, c, ((-15, 9, 0.95), (-22, 3, 1.1), (16, 11, 1.0), (23, 4, 1.15)))
    z = c.altura(0, 0)
    p.peca(pecas.mercado(), 0, 2.6, z - 0.1, 0, 0.55)
    # bandeirolas que balançam
    for lado in (-1, 1):
        a, b = V((lado * 4.1, -0.6, z + 4.3)), V((lado * 9.5, 1.5, z + 5.2))
        poste = fino.Malha('poste')
        poste.tubo([(b.x, b.y, c.altura(b.x, b.y) - 0.3), tuple(b)], 0.1, pecas.MADEIRA[1])
        p.peca([poste])
        pts = catenaria(a, b, 0.5, 9)
        Cabo(p, lambda t, pts=pts: pts, 9, 0.025)
        for i, q in enumerate(pts[1:-1]):
            f = Malha('bandeirola')
            f._por([(-0.24, 0, 0), (0.24, 0, 0), (0, 0, -0.62)], [(0, 1, 2)], ('#d8402f', '#f3c13a', '#2f7f8c')[i % 3], fora=lambda k: k + V((0, -9, 0)))
            o = p.peca([f], *q)[0]
            p.passos.append(lambda t, o=o, i=i: setattr(o, 'rotation_euler', (0.4 * math.sin(t * 4 + i * 0.9), 0, 0)))
    TROCA = 1.7
    vend, a, b = pirata(p, 2), desarma(pirata(p, 6)), desarma(pirata(p, 0))
    def negocia(t):
        vai = suave(0.5, 1.3, t) - suave(2.3, 2.9, t)
        g = 0.15 * math.sin(t * 6)
        zc = c.altura(0, 2.2) + 0.05
        vend.atuar('comemorar', (0.1, 2.2, zc), -PI / 2, t - 2.6) if t > 2.6 else gesto(vend, (0.1, 2.2, zc), -PI / 2 + 0.35 * math.sin(t * 2), t, dict(braco_d=(-1.1 + g, 0.5, 0), antebraco_d=(-0.6, 0, 0), braco_e=(-1.1 - g, -0.5, 0), antebraco_e=(-0.6, 0, 0)))
        for q, s in ((a, -1), (b, 1)):
            x = s * entre(3.3, 1.75, suave(0, 0.7, t))
            pos, rumo = (x, -1.7, c.altura(x, -1.7)), (0 if s < 0 else PI) - s * 0.25 * suave(2.5, 3, t)
            lado, outro = ('d', 'e') if s < 0 else ('e', 'd')
            sl = 1 if lado == 'd' else -1
            alvo = {f'braco_{lado}': (entre(-0.55, -1.15, vai), 0.1 * sl, 0), f'antebraco_{lado}': (entre(-1.5, -0.35, vai), 0, 0), f'braco_{outro}': (0.1, -0.5 * sl, 0), f'antebraco_{outro}': (-0.9, 0, 0), 'cabeca': (0.05, 0, 0)}
            gesto(q, pos, rumo, t, alvo, 1, 'andar' if t < 0.65 else 'parado')
    p.passos.append(negocia)
    saco, rum = p.peca(fino.saco(0.4))[0], p.peca(pecas.rum(), 0, 0, 0, 0, 0.17)[0]
    def trocam(t):
        k = suave(TROCA - 0.15, TROCA + 0.25, t)
        ma, mb = mao(a, 'd'), mao(b, 'e')
        arco = V((0, 0, 0.5 * math.sin(PI * k)))
        saco.location = ma.lerp(mb, k) + arco + V((0, -0.1, -0.35))
        rum.location = mb.lerp(ma, k) - arco * 0.4 + V((0, -0.1, -0.35))
    p.passos.append(trocam)
    for i, (x, y, quem) in enumerate(((-5.6, 0.6, 10), (5.7, 0.4, 4))):
        q = pirata(p, quem)
        p.passos.append(lambda t, q=q, x=x, y=y, i=i: q.atuar('comemorar' if t > 2.3 + 0.2 * i else 'parado', (x, y, c.altura(x, y)), -PI / 2 + (0.7 if x < 0 else -0.7), t, i * 0.3))
    moedas(p, (0, -1.9, z + 2.4), TROCA, 4.3, 70, (4, 8), (0.1, 0.18))
    brilhos(p, (0, -1.9, z + 2.5), TROCA - 0.1, 3.6, 90, 1.5)
    espalha(p, 30, lambda s: (lambda x, y: (x, y, c.altura(x, y) + 0.05))(s.gauss(0, 1.2), -3 - abs(s.gauss(0, 0.4))), 0.2)
    p.ponto((0, -1.2, z + 4.2), '#ffcf8a', 260, 0.8)
    p.ponto((0, -8, z + 5), '#ffe0b8', 420, 1.5)
    p.camera(lambda t: ((entre(-3.2, 1.2, suave(0, 4.6, t)), entre(-10.4, -12.6, suave(1, 4.6, t)), z + 3.2), (0, 0, z + entre(2.3, 2.7, t / 5))), 31)
    return pronto(p, nev)


def generosa():
    """Maré generosa: a onda traz baú, barris e rum, recua, e os piratas correm para pegar."""
    p, mar, nev = cena('dia', astro=(0.7, 1, 0.5), luz=0.05)
    c = praia(p, mar, fundo=-13)
    palmeiras(p, c, ((-20, -2, 1.0), (21, -1, 1.05)))
    nivel = lambda t: 2.9 * suave(-0.6, 0.9, t) * (1 - suave(1.2, 2.7, t))
    agua = bpy.data.objects['mar']
    p.passos.append(lambda t: setattr(agua, 'location', (0, 0, nivel(t))))
    mar.marcas.append(lambda x, y, t: 1.0 * np.exp(-((c.f(x, y, 0) - nivel(t) - 0.1 + 0.05 * np.sin(x * 0.8 + t)) / 0.13) ** 2) * (np.abs(x) < 60) * (y < 30))
    def deixa(o, x, y, fica, flutua=0.4, gira=0.0, fase=0.0):
        """Vem boiando de longe e pousa na areia quando a água baixa."""
        k0 = o.rotation_euler.copy()
        chao = c.altura(x, y) + fica
        def passo(t):
            k = suave(-0.5, 1.15, t)
            solo = suave(1.3, 2.0, t)
            px, py = x + 2.5 * (1 - k) * math.sin(fase + 2), y + 17 * (1 - k)
            z = max(chao, nivel(t) + flutua + 0.12 * math.sin(t * 5 + fase))
            o.location = (px, py, z)
            o.rotation_euler = (k0.x + 0.16 * math.sin(t * 4 + fase) * (1 - solo), k0.y + 0.14 * math.sin(t * 3.3 + fase) * (1 - solo), k0.z + gira * (1 - k))
        p.passos.append(passo)
    bau, tampa = p.peca(pecas.bau(), 0, 0, 0, 0.2, 0.42)
    ouro = p.peca(pecas.ouro(), 0, 0, 0, 0.2, 0.42)[0]
    deixa(bau, 0, -4.5, -0.45, -0.6, 1.2)
    abre = lambda t: suave(2.9, 3.4, t)
    p.passos.append(lambda t: (setattr(tampa, 'rotation_euler', (-1.5 * abre(t), 0, 0)), setattr(ouro, 'location', bau.location + V((0, 0, 0.1))), setattr(ouro, 'rotation_euler', bau.rotation_euler), setattr(ouro, 'scale', (0.42 * (t > 2.9),) * 3)))
    for i, (f, x, y, k, fica, flu) in enumerate(((pecas.barril, 5.6, -3.8, 0.36, -0.2, -0.6), (pecas.barril, -6.4, -5.2, 0.36, -0.2, -0.5), (pecas.rum, -3.6, -8.6, 0.2, -0.05, -0.3), (pecas.madeira, -11, -2.5, 0.4, -0.1, -0.2), (pecas.ferro, 9.6, -5.6, 0.3, -0.05, -0.1))):
        deixa(p.peca(f(), 0, 0, 0, i * 1.3, k)[0], x, y, fica, flu, 1.5 - i * 0.5, i * 1.7)
    for i, (x0, x1, y1, quem) in enumerate(((-15, -3.4, -6.4, 13), (15, 3.6, -5.6, 1))):
        b = pirata(p, quem)
        def vem(t, b=b, x0=x0, x1=x1, y1=y1, i=i):
            k = max(0, min(1, (t - 1.7 - 0.12 * i) / 1.25))
            x, y = entre(x0, x1, k), entre(-9, y1, k)
            q = (x, y, c.altura(x, y))
            b.correr(q, math.atan2(y1 + 9, x1 - x0), t, 16, i) if k < 1 else b.atuar('comemorar', q, -PI / 2 - (0.4 if i else -0.4), t - 2.95, 0)
        p.passos.append(vem)
    brilho = p.ponto((0, -5.6, c.altura(0, -4.5) + 4), '#ffc24a', 0, 0.8)
    p.passos.append(lambda t: setattr(brilho.data, 'energy', 420 * abre(t)))
    moedas(p, (0, -4.6, c.altura(0, -4.5) + 2.8), 3.05, 4.6, 70, (5, 10), (0.16, 0.28))
    brilhos(p, (0, -5, c.altura(0, -4.5) + 3.4), 3.0, 4.8, 90, 2.4)
    s = random.Random(3)
    Particulas(p, gota(), material('agua_solta', None, 0.1, 0.4), [dict(t0=s.uniform(-0.2, 1.2), vida=s.uniform(0.4, 0.8), p=(s.uniform(-16, 16), s.uniform(-9, -5), 2.6), v=(s.gauss(0, 1.5), -s.uniform(1, 4), s.uniform(2, 5)), g=12, r=s.uniform(0.02, 0.09), cor='#f4fffc') for _ in range(900)])
    z = c.altura(0, 0)
    p.camera(lambda t: ((entre(4, 1.2, suave(0, 4.5, t)), entre(-24, -20.5, suave(1, 4.5, t)), z + entre(6, 4.8, suave(0, 4.5, t))), (0.3, -4, z + 2.6)), 31)
    return pronto(p, nev)


def mares():
    """Mapas trocados: os X vermelhos saltam do mapa, rodopiam e caem em outros lugares; a bússola enlouquece."""
    p = Palco('AgX', 1.3)
    p.ceu([(0, '#3a2a20'), (1, '#8a6a4a')])
    m = fino.Malha('mesa')
    m.caixa((0, 0, -2), (240, 200, 1), '#1d120c')
    fino.tabuas(m, -90, 90, -70, 80, larg=9)
    p.peca([m])
    p.peca(cenario.mapa_pergaminho(), 0, 0, 0.2, 0.08, 1.1)
    de = ((-15, 8), (-13, -12), (13, 12), (1, -2), (17, -7))
    para = ((15, 4), (4, 12), (-5, -13), (-17, -1), (-3, 3))
    for i, (a, b) in enumerate(zip(de, para)):
        o = Malha(f'x{i}')
        for g in (PI / 4, -PI / 4): o.caixa((0, 0, 0), (7.5, 1.5, 0.7), '#d4261c', giro=(0, 0, g))
        o = p.peca([o])[0]
        t0 = 0.6 + 0.12 * i
        def voa(t, o=o, a=V((*a, 0)), b=V((*b, 0)), t0=t0, i=i):
            u = max(0, min(1, (t - t0) / 2.5))
            k = u * u * (3 - 2 * u)
            r, ang = entre(a.length, b.length, k), entre(math.atan2(a.y, a.x), math.atan2(b.y, b.x) + 2 * PI * (1 if math.atan2(b.y, b.x) < math.atan2(a.y, a.x) else 0) + 2 * PI, k)
            q = b if u >= 1 else V((math.cos(ang) * r, math.sin(ang) * r, 0))
            pousa = math.exp(-max(0, t - t0 - 2.5) * 6) * abs(math.sin(max(0, t - t0 - 2.5) * 11)) * 2
            o.location = (q.x, q.y, 1.8 + 11 * math.sin(PI * u) ** 0.8 + (pousa if u >= 1 else 0))
            o.rotation_euler = (1.0 * math.sin(2 * PI * u), 1.0 * math.sin(4 * PI * u), (0.3, 0.1, -0.2, 0.5, 0.2)[i] + 4 * PI * k)
        p.passos.append(voa)
    bus = p.peca(cenario.rosa_ventos(), 27, -18, 1.2, 0.7, 0.17)[0]
    p.passos.append(lambda t: setattr(bus, 'rotation_euler', (0, 0, 0.7 + 16 * suave(0.5, 3.6, t) + 0.35 * math.exp(-max(0, t - 3.6) * 3) * math.sin(max(0, t - 3.6) * 14))))
    p.peca(cenario.luneta(), -21, -23, 1.2, 0.35, 1.0)
    espalha(p, 26, lambda s: (31 + s.gauss(0, 4), 14 + s.gauss(0, 4), 0.4), 1.6, monte=1.5)
    s = random.Random(4)
    po = []
    for i, b in enumerate(para):
        for _ in range(26):
            a = s.uniform(0, 2 * PI)
            po.append(dict(t0=3.1 + 0.12 * i, vida=s.uniform(0.5, 1.0), p=(b[0] + math.cos(a) * 3, b[1] + math.sin(a) * 3, 1.5), v=(math.cos(a) * 9, math.sin(a) * 9, 2), freio=3, r=s.uniform(0.5, 1.1), cresce=1.2, cor=s.choice(('#f2dcae', '#e3c68e'))))
    Particulas(p, gota(3), nevoa('poeira', 0.1, 0.6), po)
    Particulas(p, gota(), material('cintila', None, 6), [dict(t0=(t0 := s.uniform(0.7, 3.4)), vida=s.uniform(0.4, 0.9), p=(math.cos(a := t0 * 3 + s.choice((0, 2.1, 4.2)) + s.gauss(0, 0.2)) * (r := s.uniform(8, 18)), math.sin(a) * r, s.uniform(6, 13)), v=(0, 0, 2), r=s.uniform(0.1, 0.24), cor='#ffe9a0') for _ in range(260)])
    p.sol(V((-0.5, 0.3, 0.8)), '#ffd9a0', 3.0, 0.08)
    vela = p.ponto((20, -20, 30), '#ffb765', 30000, 4)
    p.passos.append(lambda t: setattr(vela.data, 'energy', 30000 * (0.93 + 0.07 * math.sin(t * 15) * math.sin(t * 6))))
    p.camera(lambda t: ((entre(-7, 4, suave(0, 4.5, t)), entre(-52, -48, suave(0, 4.5, t)), entre(44, 51, suave(0, 2, t))), (0.5, -2.5, entre(0, 1, t / 5))), 32)
    return p
