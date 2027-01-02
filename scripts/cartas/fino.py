"""Deixa as peças do jogo prontas para ver de perto: mais lados, quinas chanfradas, veio de madeira, metal que reflete.

Importe antes de montar a cena. Troca os métodos de Malha só neste processo; os modelos da mesa não mudam.
"""
import math
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

import cenario
import malha
import palco
import pecas
from malha import Malha, rgb
from palco import conta, nos, principal

PI = math.pi
MADEIRAS = (*pecas.MADEIRA, *pecas.TABUA, pecas.ESCURA, '#9a6b3c', '#86592f', '#c89a62', '#6b4526', '#f0cf94', '#d9ac66', '#a0642f', '#b0733a', '#c48b4e')
GRUPOS = {'madeira': MADEIRAS, 'ouro': (pecas.OURO, '#d99a22', '#ffd66b', '#f7c94f', '#e0a22a', '#ffd05a', '#ffc93c', '#ffdd70', '#f2a91e', '#e9b23c'),
          'ferro': (pecas.FERRO, '#8494a3', '#74838f', '#93a4b2', '#8e9aa4', '#23282e'), 'vidro': ('#2f7d52', '#e5384f', '#35b0e6', '#3fcf7f')}
PELE = ('#a33a55', '#8c2c4a', '#b04a60', '#f0b39a', '#f7cdb4', '#ffe3d0', '#b0596a')
TONS = np.array([rgb(c) for g in (*GRUPOS.values(), PELE) for c in g])
DONO = [n for n, g in (*GRUPOS.items(), ('pele', PELE)) for _ in g]


def grupo(cor):
    """Material da face pela cor dela; a sorte de cada tábua muda o brilho, mas não o tom."""
    c = np.array(cor)
    k = (TONS @ c) / (TONS * TONS).sum(1)
    d = np.abs(TONS * k[:, None] - c).sum(1) + np.maximum(0, np.abs(k - 1) - 0.13)
    i = int(d.argmin())
    return DONO[i] if d[i] < 0.012 else 'liso'


# ------------------------------------------------------------------ formas

_torno, _tubo, _pedra, _caixa, _grade = Malha.torno, Malha.tubo, Malha.pedra, Malha.caixa, Malha.grade


def veio(m, ini, comp, mat):
    """Coordenadas do veio nas faces novas: u ao longo de `comp`, v em volta."""
    d = mat.to_3x3() @ comp
    d.normalize()
    sorte = m.acaso.random() * 90
    a = d.orthogonal().normalized()
    b = d.cross(a)
    for i in range(ini, len(m.f)):
        m.uv[i] = [(m.v[k].dot(d) + sorte, m.v[k].dot(a) + m.v[k].dot(b) + sorte) for k in m.f[i]]


def caixa(self, c, t, cor, giro=(0, 0, 0), m=None, chanfro=0.0, **k):
    ini = len(self.f)
    _caixa(self, c, t, cor, giro, m, chanfro, **k)
    e = max(range(3), key=lambda i: t[i])
    g = Matrix.Rotation(giro[2], 4, 'Z') @ Matrix.Rotation(giro[1], 4, 'Y') @ Matrix.Rotation(giro[0], 4, 'X')
    veio(self, ini, Vector([float(i == e) for i in range(3)]), (m @ g) if m else g)


def torno(self, perfil, cor, lados=10, m=None, **k):
    if not (lados <= 6 and k.get('liso') is False): lados, k['liso'] = max(40, lados * 4), True  # as joias seguem lapidadas
    ini = len(self.f)
    _torno(self, perfil, cor, lados=lados, m=m, **k)
    veio(self, ini, Vector((0, 0, 1)), m or Matrix())


def curva(pts, raios, k):
    """Passa uma curva macia pelos pontos."""
    pts, raios = [Vector(p) for p in pts], list(raios) if hasattr(raios, '__len__') else [raios] * len(pts)
    if len(pts) < 3: return pts, raios
    ps, rs = [], []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        for j in range(k):
            q = j / k
            ps.append(0.5 * (2 * b + (c - a) * q + (2 * a - 5 * b + 4 * c - d) * q ** 2 + (3 * b - a - 3 * c + d) * q ** 3))
            rs.append(raios[i] + (raios[i + 1] - raios[i]) * q)
    return ps + [pts[-1]], rs + [raios[-1]]


def tubo(self, pts, raios, cor, lados=6, tampa=True, **k):
    k['liso'] = True
    ini, n = len(self.f), 5
    ps, rs = curva(pts, raios, n)
    passo = n if len(pts) > 2 else 1
    L = max(20, lados * 3)
    tom = (lambda i: cor(min(i // L // passo, len(pts) - 2) * lados + (i % L) * lados // L)) if callable(cor) else cor
    _tubo(self, ps, rs, tom, lados=L, tampa=tampa, **k)
    eixo = ps[-1] - ps[0]
    veio(self, ini, eixo if eixo.length > 1e-3 else Vector((0, 0, 1)), Matrix())


def pedra(self, c, t, cor, semente=0, rugas=0.35, detalhe=2, topo=None, corte=None, **k):
    _pedra(self, c, t, cor, semente, rugas, min(5, detalhe + (1 if max(t) < 1 else 2)), topo, corte, **{**k, 'liso': True, 'varia': 0})


def objeto(self):
    o = _objeto(self)
    me = o.data
    base = len(me.materials)
    nomes = {}
    tipo = [nomes.setdefault(grupo(c), len(nomes)) if m == 0 else -1 for c, m in zip(self.cor, self.mat)]
    for n in nomes: me.materials.append(acabamento(n))
    if len(me.polygons) == len(tipo): me.polygons.foreach_set('material_index', [m if q < 0 else base + q for q, m in zip(tipo, self.mat)])
    uv = me.uv_layers.get('Veio') or me.uv_layers.new(name='Veio')
    plano = [x for f in self.uv for p in f for x in p]
    if len(plano) == 2 * len(me.loops): uv.data.foreach_set('uv', plano)
    me.polygons.foreach_set('use_smooth', [grupo(c) != 'vidro' or l for c, l in zip(self.cor, self.liso)] if len(me.polygons) == len(tipo) else [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=0.75)
    b = o.modifiers.new('chanfro', 'BEVEL')
    b.width, b.segments, b.limit_method, b.angle_limit, b.harden_normals = 0.1, 3, 'ANGLE', 0.9, True
    return o


_objeto = Malha.objeto
Malha.caixa, Malha.torno, Malha.tubo, Malha.pedra, Malha.objeto = caixa, torno, tubo, pedra, objeto


# ------------------------------------------------------------------ materiais

def ruido(t, vetor, escala, detalhe=6.0, forma=(1, 1, 1)):
    n, e = t.nodes.new('ShaderNodeTexNoise'), t.nodes.new('ShaderNodeVectorMath')
    e.operation = 'MULTIPLY'
    e.inputs[1].default_value = forma
    t.links.new(vetor, e.inputs[0])
    t.links.new(e.outputs[0], n.inputs['Vector'])
    n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = escala, detalhe
    return n.outputs[0]


def relevo(t, b, altura, forca, dist=0.1):
    r = t.nodes.new('ShaderNodeBump')
    r.inputs['Strength'].default_value, r.inputs['Distance'].default_value = forca, dist
    t.links.new(altura, r.inputs['Height'])
    t.links.new(r.outputs[0], b.inputs['Normal'])


def escurece(t, cor, fator, a, b):
    """Multiplica a cor por um valor entre a e b, conforme o fator."""
    v = conta(t, 'ADD', conta(t, 'MULTIPLY', fator, b - a), a)
    m = t.nodes.new('ShaderNodeVectorMath')
    m.operation = 'SCALE'
    t.links.new(cor, m.inputs[0])
    t.links.new(v, m.inputs['Scale'])
    return m.outputs[0]


def acabamento(nome):
    chave = f'fino_{nome}'
    if chave in bpy.data.materials: return bpy.data.materials[chave]
    m = bpy.data.materials.new(chave)
    n, l = nos(m)
    t, b = m.node_tree, principal(m)
    a = n.new('ShaderNodeVertexColor')
    a.layer_name = 'Cor'
    cor, lugar = a.outputs[0], n.new('ShaderNodeTexCoord').outputs['Object']
    if nome == 'madeira':
        uv = n.new('ShaderNodeUVMap')
        uv.uv_map = 'Veio'
        fibra, mancha = ruido(t, uv.outputs[0], 1, 8, (0.5, 9, 1)), ruido(t, uv.outputs[0], 1, 3, (0.25, 1.2, 1))
        f = conta(t, 'POWER', fibra, 1.6, prende=True)
        cor = escurece(t, escurece(t, cor, f, 0.35, 2.3), mancha, 0.55, 1.35)
        b.inputs['Roughness'].default_value = 0.55
        relevo(t, b, fibra, 0.55)
    elif nome in ('ouro', 'ferro'):
        gasto = ruido(t, lugar, 0.9 if nome == 'ouro' else 1.6)
        cor = escurece(t, cor, gasto, 0.55, 1.35)
        b.inputs['Metallic'].default_value = 0.9
        l.new(conta(t, 'ADD', conta(t, 'MULTIPLY', gasto, 0.35), 0.1 if nome == 'ouro' else 0.22), b.inputs['Roughness'])
        relevo(t, b, ruido(t, lugar, 3.0, 3), 0.18 if nome == 'ouro' else 0.3)
    elif nome == 'vidro':
        b.inputs['Roughness'].default_value, b.inputs['Coat Weight'].default_value, b.inputs['Transmission Weight'].default_value = 0.08, 1, 0.45
        l.new(a.outputs[0], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = 0.15
    elif nome == 'pele':
        mancha = ruido(t, lugar, 0.55, 5)
        cor = escurece(t, cor, mancha, 0.35, 1.5)
        b.inputs['Roughness'].default_value, b.inputs['Coat Weight'].default_value, b.inputs['Coat Roughness'].default_value = 0.38, 0.6, 0.15
        relevo(t, b, ruido(t, lugar, 2.2, 5), 0.45, 0.25)
    else:
        cor = escurece(t, cor, ruido(t, lugar, 0.8), 0.72, 1.25)
        b.inputs['Roughness'].default_value = 0.75
        relevo(t, b, ruido(t, lugar, 1.7, 9), 0.5, 0.2)
    l.new(cor, b.inputs['Base Color'])
    return m


def areia():
    """Grãos e ondinhas na praia. Chame depois de montar a cena."""
    m = bpy.data.materials.get('chao')
    if not m: return
    t = m.node_tree
    lugar = t.nodes.new('ShaderNodeTexCoord').outputs['Object']
    soma = conta(t, 'ADD', ruido(t, lugar, 0.5, 4, (1, 2.4, 1)), conta(t, 'MULTIPLY', ruido(t, lugar, 9, 2), 0.16))
    relevo(t, principal(m), soma, 0.6, 0.35)


# ------------------------------------------------------------------ peças refeitas

def moeda(m, p, giro=(0, 0, 0), r=0.85):
    g = Matrix.Translation(p) @ Matrix.Rotation(giro[2], 4, 'Z') @ Matrix.Rotation(giro[0], 4, 'X')
    e = 0.1 * r
    _torno(m, [(0, -e), (r * 0.96, -e), (r, -e * 0.6), (r, e * 0.6), (r * 0.96, e), (r * 0.84, e), (r * 0.8, e * 0.45), (r * 0.5, e * 0.4), (r * 0.44, e), (0, e * 1.3)], pecas.OURO, lados=28, m=g)


def ouro():
    """Um monte de moedas de verdade, com joias e um colar de pérolas por cima."""
    m, s = Malha('ouro'), random.Random(4)
    _pedra(m, (0, 0, 3.0), (4.7, 2.7, 1.9), '#d99a22', 4, 0.15, 3, None, -2.2, liso=True)
    for _ in range(330):
        a, r = s.uniform(0, 2 * PI), s.random() ** 0.5
        x, y = math.cos(a) * r * 4.5, math.sin(a) * r * 2.6
        moeda(m, (x, y, 3.3 + 1.9 * (1 - r * r) + s.uniform(-0.1, 0.25)), (s.gauss(0, 0.55), 0, s.uniform(0, 6)), 0.62)
    for p, c, k in (((-2.2, -1.2, 4.9), '#e5384f', 0.9), ((2.2, -0.9, 4.9), '#35b0e6', 0.85), ((0.3, -1.9, 4.5), '#3fcf7f', 0.8), ((-0.6, 0.3, 5.5), '#e5384f', 0.6)):
        _torno(m, [(0, -0.9), (0.85, 0.05), (0.8, 0.2), (0.5, 0.5), (0, 0.5)], c, lados=8, m=Matrix.Translation(p) @ Matrix.Rotation(0.7, 4, 'X') @ Matrix.Scale(k, 4), liso=False)
    for i in range(26):
        a = i * 0.24
        m.pedra((2.5 + math.cos(a) * 1.7, -1.7 + math.sin(a) * 0.95, 4.35 + 0.35 * math.sin(a)), (0.2,) * 3, '#fff8ea', rugas=0, detalhe=1)
    return [m]


def palmeira(m, x=0, y=0, z=0, alto=15, curva=3.5, giro=0.0, k=1, folhas=8):
    """Tronco anelado e folhas de muitas tiras finas que pendem."""
    g, s = pecas.em(x, y, z, giro, k), random.Random(int(alto * 10 + giro * 7))
    n = 26
    eixo = [g @ Vector((curva * (i / n) ** 2, 0, alto * i / n)) for i in range(n + 1)]
    _tubo(m, eixo, [(1.0 - 0.5 * i / n + (0.1 if i % 2 else 0) + 0.5 * math.exp(-i * 0.9)) * k for i in range(n + 1)], lambda i: ('#9a6b3c', '#86592f')[(i // 24) % 2], lados=24, liso=True)
    topo = Vector((curva, 0, alto))
    for f in range(folhas + 5):
        a = f * 2.4
        comp, sobe = s.uniform(7.6, 9.8), s.uniform(0.6, 4.6)
        d, l = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        ponto = lambda q: topo + d * comp * q * (1 - 0.15 * q) + Vector((0, 0, sobe * math.sin(q * 2.0) - (4.4 + 0.5 * sobe) * q ** 2.3 + 0.3))
        _tubo(m, [g @ ponto(i / 12) for i in range(13)], [0.13 * k * (1.1 - i / 12) for i in range(13)], '#7d9a3c', lados=6)
        cor = pecas.FOLHA[f % 4]
        for i in range(2, 44):
            q = i / 44
            c, tang = ponto(q), (ponto(q + 0.02) - ponto(q)).normalized()
            larg = 2.9 * math.sin(PI * min(1, 0.12 + 0.86 * q)) ** 0.6
            for lado in (-1, 1):
                fim = c + l * lado * larg * s.uniform(0.85, 1.05) + tang * larg * 0.55 - Vector((0, 0, larg * s.uniform(0.35, 0.6)))
                meio = (c + fim) / 2 + Vector((0, 0, larg * 0.13))
                w = tang * 0.17
                m._por([g @ p for p in (c - w, c + w, meio + w * 1.25, meio - w * 1.25, fim)], [(0, 1, 2, 3), (3, 2, 4)], cor, varia=0.16)
    for i in range(4):
        a = i * 1.7
        m.pedra(g @ (topo + Vector((math.cos(a) * 0.85, math.sin(a) * 0.85, -0.6))), (0.72 * k,) * 3, '#6b4526', semente=i, rugas=0.05, detalhe=1)


def tentaculo(nome, pts, grosso, semente):
    """Braço do kraken: pele lisa e manchada, duas fileiras de ventosas que diminuem até a ponta."""
    m = Malha(nome, semente=semente)
    n, L = len(pts) - 1, 48
    ps, rs = curva(pts, [grosso * (1 - i / n) ** 0.8 + 0.3 for i in range(n + 1)], 8)
    claro = lambda j: math.cos(2 * PI * (j + 0.5) / L - 2 * PI * 2.5 / 9)  # 1 no ventre
    _tubo(m, ps, rs, lambda i: '#f0b39a' if i % L < L and claro(i % L) > 0.72 else ('#a33a55' if claro(i % L) > 0.5 else '#8c2c4a'), lados=L)
    anda, prox = 0, grosso * 0.8
    for i in range(3, len(ps) - 3):
        anda += (ps[i] - ps[i - 1]).length
        if anda < prox: continue
        r = max(0.16, rs[i] * 0.3)
        prox = anda + r * 2.35
        dentro = (ps[i + 1] - ps[i - 1]).normalized().cross(Vector((0, 1, 0)))
        for s in (-1, 1):
            o = (dentro * 0.92 + Vector((0, s * 0.38, 0))).normalized()
            g = Matrix.Translation(ps[i] + o * rs[i] * 0.95) @ o.to_track_quat('Z', 'Y').to_matrix().to_4x4()
            _torno(m, [(r * 0.8, -r * 0.2), (r * 0.95, r * 0.1), (r * 1.04, r * 0.32), (r * 0.96, r * 0.48), (r * 0.78, r * 0.5), (r * 0.6, r * 0.36), (r * 0.45, r * 0.12), (0, r * 0.05)],
                   ['#f7cdb4', '#f7cdb4', '#ffe3d0', '#ffe3d0', '#f7cdb4', '#b0596a', '#b0596a'], lados=26, m=g)
    return m


def barril(m, g):
    """Barril de aduelas curvas com quatro aros: 2,4 de altura e 1,14 de raio."""
    raio = lambda z: 1.14 - 0.3 * ((z - 1.2) / 1.2) ** 2
    n, zs = 16, np.linspace(0, 2.4, 15)
    for i in range(n):
        ini, a0 = len(m.f), 2 * PI * i / n
        us = ((0, -0.03), (0.06, 0), (0.5, 0.012), (0.94, 0), (1, -0.03))
        _grade(m, [[g @ Vector(((raio(z) + d) * math.cos(a0 + 2 * PI * u / n), (raio(z) + d) * math.sin(a0 + 2 * PI * u / n), z)) for u, d in us] for z in zs],
               pecas.MADEIRA[(i * 3) % 4], fora=lambda c: g @ Vector((0, 0, (g.inverted() @ c).z)), varia=0)
        veio(m, ini, Vector((0, 0, 1)), g)
    for z in (0.14, 0.62, 1.62, 2.1): _torno(m, [(raio(z), z), (raio(z) + 0.05, z + 0.01), (raio(z + 0.17) + 0.05, z + 0.16), (raio(z + 0.17), z + 0.17)], pecas.FERRO, lados=48, m=g, liso=True)
    for z, s in ((2.3, 1), (0.1, -1)):
        for i in range(7):  # tampa de tábuas
            y = -0.78 + 0.26 * i
            m.caixa((0, y, z), (2 * math.sqrt(max(0.05, 0.84 ** 2 - y * y)), 0.25, 0.06), pecas.TABUA[i % 4], m=g)
    _torno(m, [(0.74, 2.3), (0.74, 2.4), (0.84, 2.4)], pecas.ESCURA, lados=48, m=g, liso=True)


pecas.moeda, pecas.ouro, pecas.por_palmeira, cenario.tentaculo = moeda, ouro, palmeira, tentaculo
pecas.por_barril, cenario.por_barril_deitado = barril, lambda m, g: barril(m, g @ Matrix.Scale(2.1, 4))


def moeda_solta():
    m = Malha('g')
    moeda(m, (0, 0, 0), r=1)
    return m.v, m.f


def sabre():
    """Lâmina curva em +Z, cabo na origem."""
    m = Malha('sabre')
    for lado in (-1, 1):
        pts = [[(0.035 * u * u * 2.2 + d * (1 - (u / 4.55) ** 6) + 0.02, lado * e, 0.16 + 0.36 * u) for d, e in ((-0.13, 0.0), (-0.02, 0.035), (0.13, 0.0))] for u in np.linspace(0, 4.4, 18)]
        _grade(m, pts, '#93a4b2', fora=lambda c, lado=lado: c - Vector((0, lado, 0)))
    _tubo(m, [(0, 0, -0.34), (0, 0, 0.12)], 0.075, pecas.ESCURA, lados=12)
    _tubo(m, [(0.02, 0, 0.14), (0.3, 0, 0.08), (0.34, 0, -0.14), (0.2, 0, -0.34), (0, 0, -0.36)], 0.045, pecas.OURO, lados=10)
    _torno(m, [(0, 0.08), (0.24, 0.1), (0.26, 0.15), (0, 0.19)], pecas.OURO, lados=24)
    return [m]


def na_mao(p, b, objs, lado='d', giro=(0, 0, 0), k=1.0, sobra=0.02):
    """Prende um objeto na mão do pirata. Chame depois do passo que dá a pose. `giro` é a partir do antebraço."""
    o = p.peca(objs, 0, 0, 0, 0, k)[0]
    def passo(t):
        bpy.context.view_layer.update()
        q = b.arm.pose.bones[f'antebraco_{lado}']
        m = b.arm.matrix_world @ q.matrix
        ponta = b.arm.matrix_world @ (q.tail + (q.tail - q.head) * sobra)
        x, y, z = giro
        o.matrix_world = Matrix.Translation(ponta) @ m.to_quaternion().to_matrix().to_4x4() @ Matrix.Rotation(z, 4, 'Z') @ Matrix.Rotation(y, 4, 'Y') @ Matrix.Rotation(x, 4, 'X') @ Matrix.Scale(k, 4)
    p.passos.append(passo)
    return o


def trocar(nome, fino):
    """Dá às partículas o acabamento das peças."""
    for o in bpy.data.objects:
        for i, m in enumerate(o.data.materials if o.type == 'MESH' else ()):
            if m and m.name == nome: o.data.materials[i] = acabamento(fino)


# ------------------------------------------------------------------ peças que só as cartas usam

def caveira(p, cor=pecas.OURO, ossos=True):
    """Caveira esculpida, de frente para -Y, com uns 7 de altura e a base em Z = 0. Formas somadas, fundidas e depois escavadas."""
    def funde(partes, grao):
        bpy.ops.object.select_all(action='DESELECT')
        objs = []
        for c, t, *giro in partes:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, location=c, rotation=giro[0] if giro else (0, 0, 0))
            bpy.context.object.scale = t
            objs.append(bpy.context.object)
        for o in objs: o.select_set(True)
        bpy.ops.object.join()
        o = bpy.context.object
        bpy.ops.object.transform_apply()
        r = o.modifiers.new('r', 'REMESH')
        r.mode, r.voxel_size = 'VOXEL', grao
        k = o.modifiers.new('s', 'SMOOTH')
        k.factor, k.iterations = 0.6, 9
        for n in ('r', 's'): bpy.ops.object.modifier_apply(modifier=n)
        return o
    lados = (-1, 1)
    massa = funde([((0, 0.5, 4.9), (2.45, 2.75, 2.3)), ((0, -0.5, 4.5), (2.1, 2.0, 1.75)), ((0, -1.0, 2.75), (1.35, 1.35, 1.25)), ((0, -1.55, 4.5), (1.9, 0.75, 0.42)), ((0, -2.1, 3.55), (0.36, 0.42, 0.75)),
                   *[((s * 1.45, -1.25, 3.0), (0.72, 0.9, 0.5), (0, s * 0.35, 0)) for s in lados], *[((s * 1.5, 0.1, 2.2), (0.42, 0.75, 1.5), (0.35, 0, 0)) for s in lados],
                   *[((s * 0.85, -1.1, 0.95), (0.95, 0.75, 0.55), (0, 0, s * 0.5)) for s in lados], ((0, -1.6, 0.8), (0.85, 0.6, 0.55))], 0.085)
    buracos = funde([*[((s * 0.95, -2.2, 3.75), (0.72, 1.35, 0.68), (0, s * 0.25, s * 0.12)) for s in lados], *[((s * 0.2, -2.6, 2.75), (0.2, 0.75, 0.42), (0, s * 0.3, 0)) for s in lados],
                     ((0, -1.3, 1.52), (1.5, 1.7, 0.2))], 0.06)
    b = massa.modifiers.new('b', 'BOOLEAN')
    b.operation, b.object, b.solver = 'DIFFERENCE', buracos, 'EXACT'
    bpy.context.view_layer.objects.active = massa
    bpy.ops.object.modifier_apply(modifier='b')
    bpy.data.objects.remove(buracos)
    me = massa.data
    me.color_attributes.new('Cor', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', [*rgb(cor), 1] * len(me.loops))
    me.materials.clear()
    me.materials.append(acabamento(grupo(rgb(cor))))
    me.materials.append(palco.material('orbita', '#120a06', 0, 0.9))
    def dentro(c): return any(((c.x - s * 0.95) / 0.66) ** 2 + ((c.z - 3.75) / 0.62) ** 2 < 1 and -2.4 < c.y < -0.6 for s in lados) or (abs(c.x) < 0.36 and abs(c.z - 2.75) < 0.36 and -2.2 < c.y < -1.2) or (abs(c.z - 1.52) < 0.17 and c.y < -0.3 and abs(c.x) < 1.4)
    me.polygons.foreach_set('material_index', [int(dentro(f.center)) for f in me.polygons])
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    m = Malha('dentes')
    for alto, z, n, r in ((0.5, 1.72, 8, 1.22), (0.46, 1.28, 7, 1.14)):
        for i in range(n):
            a = (i - (n - 1) / 2) * 2.0 / n
            m.pedra((math.sin(a) * r * 1.0, -1.05 - math.cos(a) * r * 0.98, z), (0.19, 0.17, alto * 0.62), cor, rugas=0, detalhe=2)
    if ossos:
        for s in lados:
            d = Vector((s * 5.0, 0, 2.5))
            c = Vector((0, 1.9, 2.6))
            m.tubo([c - d, c - d * 0.5, c, c + d * 0.5, c + d], [0.62, 0.42, 0.4, 0.42, 0.62], cor, lados=12)
            for q in lados:
                for f in lados: m.pedra(c + d * q * 1.04 + Vector((-f * 0.3 * s * q, 0, f * 0.55)), (0.68, 0.6, 0.68), cor, rugas=0)
    d = m.objeto()
    d.parent = massa
    return massa


def arbusto():
    """Moita de folhas soltas, com flores."""
    m, s = Malha('arbusto'), random.Random(3)
    for cx, cy, r in ((0, 0, 3.0), (2.4, 0.8, 2.1), (-2.3, 0.5, 2.2), (0.6, -1.6, 2.0)):
        m.pedra((cx, cy, r * 0.55), (r * 0.8, r * 0.8, r * 0.75), '#1f5a30', rugas=0.3)
        for _ in range(330):
            d = Vector((s.gauss(0, 1), s.gauss(0, 1), abs(s.gauss(0, 1)) - 0.15)).normalized()
            c = Vector((cx, cy, r * 0.5)) + Vector((d.x, d.y, d.z * 0.95)) * r * s.uniform(0.75, 1)
            a = (d + Vector((s.gauss(0, 0.5), s.gauss(0, 0.5), 0.3))).normalized()
            l = a.cross(Vector((s.gauss(0, 1), s.gauss(0, 1), s.gauss(0, 1)))).normalized()
            n = a.cross(l)
            k = s.uniform(0.55, 0.95)
            m._por([c, c + a * k * 0.5 + l * k * 0.3 + n * 0.06, c + a * k, c + a * k * 0.5 - l * k * 0.3 + n * 0.06], [(0, 1, 2), (0, 2, 3)], s.choice(pecas.FOLHA), varia=0.2)
        for _ in range(3):
            a = s.uniform(3.4, 6)
            m.pedra((cx + math.cos(a) * r * 0.8, cy + math.sin(a) * r * 0.8, r * s.uniform(0.6, 1)), (0.24,) * 3, s.choice(('#ff7a5c', '#ffd66b')), rugas=0.1, detalhe=1)
    return [m]


pecas.arbusto = arbusto


def machado():
    """Cabo em +Z, lâmina para +X, na ponta de cima."""
    m = Malha('machado')
    m.tubo([(0, 0, 0), (0.12, 0, 2.4), (0, 0, 5), (-0.1, 0, 6.6)], [0.2, 0.17, 0.18, 0.2], pecas.MADEIRA[3], lados=8)
    for lado in (-1, 1):
        _grade(m, [[(x, lado * e * (1 - 0.15 * abs(v)), 6 + v * a) for x, e, a in ((-0.5, 0.28, 0.5), (0.1, 0.3, 0.5), (0.7, 0.2, 0.6), (1.35, 0.1, 1.0), (1.8 - 0.25 * v * v, 0.0, 1.35))] for v in (-1, -0.5, 0, 0.5, 1)],
               '#93a4b2', fora=lambda c, lado=lado: c - Vector((0, lado, 0)))
    m.caixa((-0.2, 0, 6), (0.7, 0.56, 1.0), '#74838f')
    return [m]


def caneca():
    """Caneca de madeira com aros, cheia de espuma."""
    m = Malha('caneca')
    m.torno([(0, 0), (1.25, 0), (1.15, 2.6), (1.0, 2.6), (1.0, 2.2), (0, 2.2)], [pecas.ESCURA, pecas.MADEIRA[3], pecas.MADEIRA[3], pecas.ESCURA, pecas.ESCURA])
    for z in (0.35, 1.9): m.torno([(1.24 - z * 0.03, z), (1.33 - z * 0.03, z + 0.02), (1.33 - z * 0.03, z + 0.3), (1.22 - z * 0.03, z + 0.32)], pecas.FERRO)
    m.tubo([(1.15, 0, 2.1), (2.0, 0, 2.0), (2.1, 0, 1.0), (1.2, 0, 0.6)], 0.17, pecas.MADEIRA[1])
    for i in range(14): m.pedra((math.cos(i * 2.4) * 0.19 * i ** 0.6, math.sin(i * 2.4) * 0.19 * i ** 0.6, 2.5), (0.42, 0.42, 0.32), '#fff4dc', semente=i, rugas=0.1)
    return [m]


def caixote(m, c, t, giro=0.0, aberto=False):
    """Caixote de tábuas com cantoneiras. `c` é o centro da base."""
    g = Matrix.Translation(c) @ Matrix.Rotation(giro, 4, 'Z')
    x, y, z = t
    n = 4
    for i in range(n):
        h = z * (i + 0.5) / n
        for s in (-1, 1):
            m.caixa((0, s * (y / 2 - 0.1), h), (x - 0.1, 0.2, z / n * 0.94), pecas.MADEIRA[i % 4], m=g, varia=0.1)
            m.caixa((s * (x / 2 - 0.1), 0, h), (0.2, y - 0.3, z / n * 0.94), pecas.MADEIRA[(i + 2) % 4], m=g, varia=0.1)
    for a in (-1, 1):
        for b in (-1, 1): m.caixa((a * (x / 2 - 0.05), b * (y / 2 - 0.05), z / 2), (0.45, 0.45, z + 0.1), pecas.TABUA[1], m=g)
    for i in range(n):
        m.caixa((0, -y / 2 + y * (i + 0.5) / n, 0.1), (x - 0.3, y / n * 0.94, 0.15), pecas.ESCURA, m=g)
        if not aberto: m.caixa((0, -y / 2 + y * (i + 0.5) / n, z), (x + 0.1, y / n * 0.94, 0.2), pecas.TABUA[i % 4], m=g, varia=0.1)


def tabuas(m, x0, x1, y0, y1, z=0.0, larg=2.2, cores=pecas.MADEIRA):
    """Piso ou mesa de tábuas ao longo de X."""
    n = round((y1 - y0) / larg)
    for i in range(n):
        m.caixa(((x0 + x1) / 2, y0 + (i + 0.5) * larg, z - 0.25), (x1 - x0, larg * 0.97, 0.5), cores[(i * 3) % len(cores)], varia=0.12)


def martelo():
    """Cabo em +Z, cabeça na ponta."""
    m = Malha('martelo')
    m.tubo([(0, 0, -0.3), (0, 0, 1.5)], [0.085, 0.07], pecas.MADEIRA[3], lados=8)
    m.caixa((0, 0, 1.6), (0.85, 0.36, 0.38), '#74838f')
    return [m]


def bigorna():
    m = Malha('bigorna')
    m.torno([(0, 0), (1.25, 0), (1.1, 1.3), (1.15, 1.45), (0, 1.45)], [pecas.MADEIRA[1], pecas.MADEIRA[0], pecas.MADEIRA[0], '#d9ac66'])
    m.caixa((0, 0, 1.6), (1.5, 0.8, 0.3), pecas.FERRO)
    m.caixa((0, 0, 1.9), (0.8, 0.5, 0.4), pecas.FERRO)
    m.caixa((0, 0, 2.3), (1.9, 0.72, 0.45), '#74838f')
    _torno(m, [(0.24, 0), (0.18, 0.5), (0.04, 1.0), (0, 1.02)], '#74838f', lados=28, m=Matrix.Translation((0.94, 0, 2.3)) @ Matrix.Rotation(PI / 2, 4, 'Y'), liso=True)
    return [m]


def saco(k=1.0):
    """Saco de pano amarrado, com moedas na boca."""
    m = Malha('saco')
    m.pedra((0, 0, 0.75 * k), (0.9 * k, 0.8 * k, 0.8 * k), '#b99a68', semente=5, rugas=0.18)
    m.torno([(0.5 * k, 1.3 * k), (0.26 * k, 1.6 * k), (0.3 * k, 1.66 * k), (0.48 * k, 1.95 * k), (0.4 * k, 1.9 * k), (0, 1.7 * k)], '#c7aa78')
    m.torno([(0.28 * k, 1.56 * k), (0.34 * k, 1.61 * k), (0.28 * k, 1.68 * k)], '#7a2f1c')
    return [m]


def tridente():
    m = Malha('tridente')
    m.tubo([(0, 0, -3.2), (0, 0, 3.0)], 0.09, pecas.OURO)
    m.tubo([(-0.62, 0, 4.1), (-0.66, 0, 3.4), (-0.35, 0, 3.05), (0, 0, 2.98), (0.35, 0, 3.05), (0.66, 0, 3.4), (0.62, 0, 4.1)], 0.085, pecas.OURO)
    m.tubo([(0, 0, 3.0), (0, 0, 4.4)], 0.085, pecas.OURO)
    for x, z in ((-0.62, 4.05), (0, 4.35), (0.62, 4.05)): _torno(m, [(0, -0.05), (0.2, 0), (0.1, 0.25), (0, 0.6)], pecas.OURO, lados=12, m=Matrix.Translation((x, 0, z)))
    return [m]


def coroa():
    m = Malha('coroa')
    m.torno([(0.5, 0), (0.54, 0.02), (0.54, 0.2), (0.5, 0.22), (0.48, 0.2), (0.48, 0.02), (0.5, 0)], pecas.OURO)
    for i in range(8):
        a = i * PI / 4
        g = Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((0.52, 0, 0.2)) @ Matrix.Rotation(0.16, 4, 'Y')
        _torno(m, [(0.17, 0), (0.1, 0.25), (0, 0.5)], pecas.OURO, lados=12, m=g)
        m.pedra(g @ Vector((0, 0, 0.52)), (0.07,) * 3, '#e5384f' if i % 2 else '#35b0e6', rugas=0, detalhe=1)
    return [m]


def vento(p, linhas, cor='#ffffff', raio=0.12, forca=0.5):
    """Riscos de ar que afinam nas pontas."""
    m = palco.material('vento', cor, 0.6, 1)
    principal(m).inputs['Alpha'].default_value = forca
    for pts in linhas:
        q, _ = curva(pts, 1, 10)
        t = Malha('risco')
        _tubo(t, q, [raio * math.sin(PI * i / (len(q) - 1)) ** 0.7 + 0.004 for i in range(len(q))], '#ffffff', lados=8)
        o = p.peca([t])[0]
        pinta(o, m)
        o.visible_shadow = False


def pinta(o, mat):
    o.data.materials.clear()
    o.data.materials.append(mat)
    o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))


def fantasma(b, cor='#7df2e0'):
    """Deixa um pirata de luz azulada e meio transparente."""
    for o in b.arm.children_recursive:
        if o.type != 'MESH': continue
        for s in o.material_slots:
            m = s.material = s.material.copy()
            t, q = m.node_tree, principal(m)
            base = q.inputs['Base Color'].links[0].from_socket if q.inputs['Base Color'].links else None
            lw = t.nodes.new('ShaderNodeLayerWeight')
            lw.inputs['Blend'].default_value = 0.35
            brilho = palco.mistura(t, 0.72, base, cor) if base else None
            if brilho: t.links.new(brilho, q.inputs['Emission Color'])
            t.links.new(conta(t, 'ADD', conta(t, 'MULTIPLY', lw.outputs['Facing'], 1.8), 0.35), q.inputs['Emission Strength'])
            t.links.new(conta(t, 'ADD', conta(t, 'MULTIPLY', lw.outputs['Facing'], 0.5), 0.5, prende=True), q.inputs['Alpha'])


def pa():
    """Pá: lâmina na origem, cabo em +Z."""
    m = Malha('pa')
    m.tubo([(0, 0, 0.5), (0, 0, 3.0)], 0.075, pecas.MADEIRA[3], lados=10)
    m.tubo([(-0.28, 0, 3.0), (0.28, 0, 3.0)], 0.08, pecas.MADEIRA[3], lados=10)
    frente = [[(x * (0.42 - 0.3 * max(0, (0.35 - z) / 0.35) ** 2), 0.1 * x * x + d, z - 0.35) for x in np.linspace(-1, 1, 9)] for z in np.linspace(0, 1, 9) for d in (0.0,)]
    for d, f in ((-0.03, -9), (0.03, 9)): m.grade([[Vector(q) + Vector((0, d, 0)) for q in l] for l in frente], '#93a4b2', fora=lambda c, f=f: c - Vector((0, f, 0)))
    return [m]
