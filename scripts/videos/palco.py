"""O palco dos vídeos: mar, céu, nuvens, navio que boia, bandeira, partículas, piratas e câmera.

Tudo é função do tempo t (segundos). Assim qualquer quadro sai igual, sozinho ou em ordem, e dá para dividir o trabalho.
Eixos do Blender: Z para cima. O navio tem a proa em +X e a linha d'água em Z = 0.
"""
import gzip
import math
import random
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import malha
import navio as galeao
import pecas
from malha import Malha, rgb
from personagens import animacoes, posar

RAIZ = Path(__file__).resolve().parents[2]

PI = math.pi
NEUTRA = '#d8ccb2'  # o jogador pode ter qualquer cor: casco cru e bandeira preta


def suave(a, b, x):
    x = max(0.0, min(1.0, (x - a) / (b - a)))
    return x * x * (3 - 2 * x)


def entre(a, b, k):
    return a + (b - a) * k


# ------------------------------------------------------------------ materiais

def nos(m):
    m.use_nodes = True
    return m.node_tree.nodes, m.node_tree.links


def principal(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def conta(t, op, a, b=None, c=None, prende=False):
    """Nó de conta. Cada entrada é um número ou a saída de outro nó."""
    n = t.nodes.new('ShaderNodeMath')
    n.operation, n.use_clamp = op, prende
    for i, x in enumerate((a, b, c)):
        if x is None: continue
        if isinstance(x, (int, float)): n.inputs[i].default_value = x
        else: t.links.new(x, n.inputs[i])
    return n.outputs[0]


def mistura(t, fator, a, b):
    """Mistura duas cores; cada uma é hex ou saída de nó."""
    n = t.nodes.new('ShaderNodeMix')
    n.data_type = 'RGBA'
    if isinstance(fator, (int, float)): n.inputs[0].default_value = fator
    else: t.links.new(fator, n.inputs[0])
    for i, x in ((6, a), (7, b)):
        if isinstance(x, str): n.inputs[i].default_value = (*rgb(x), 1)
        else: t.links.new(x, n.inputs[i])
    return n.outputs[2]


def material(nome, cor=None, brilho=0.0, aspero=0.8):
    """Material simples. Sem `cor`, usa a cor de cada vértice ('Cor'). `brilho` acende a peça."""
    if nome in bpy.data.materials: return bpy.data.materials[nome]
    m = bpy.data.materials.new(nome)
    n, l = nos(m)
    b = principal(m)
    b.inputs['Roughness'].default_value = aspero
    if cor:
        b.inputs['Base Color'].default_value = b.inputs['Emission Color'].default_value = (*rgb(cor), 1)
    else:
        a = n.new('ShaderNodeVertexColor')
        a.layer_name = 'Cor'
        l.new(a.outputs[0], b.inputs['Base Color'])
        l.new(a.outputs[0], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = brilho
    return m


def nevoa(nome, brilho=0.0, forca=0.75):
    """Fumaça: a beira de cada bola some, e o conjunto parece macio."""
    m = material(nome, None, brilho, 1)
    t = m.node_tree
    lw = t.nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.5
    t.links.new(conta(t, 'MULTIPLY', conta(t, 'POWER', conta(t, 'SUBTRACT', 1, lw.outputs['Facing']), 1.5), forca * 1.5, prende=True), principal(m).inputs['Alpha'])
    return m


def neblina(cor, alcance):
    """Tudo some na cor do horizonte com a distância: dá profundidade e esconde a beira do mar."""
    for m in bpy.data.materials:
        m.use_backface_culling = False
        if not m.use_nodes or m.get('limpo'): continue
        t = m.node_tree
        sai = next((n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not sai or not sai.inputs[0].links: continue
        cam, emi, mix = (t.nodes.new(f'ShaderNode{x}') for x in ('CameraData', 'Emission', 'MixShader'))
        emi.inputs[0].default_value = (*rgb(cor), 1)
        f = conta(t, 'SUBTRACT', 1, conta(t, 'EXPONENT', conta(t, 'DIVIDE', cam.outputs['View Distance'], -alcance)))
        t.links.new(f, mix.inputs[0])
        t.links.new(sai.inputs[0].links[0].from_socket, mix.inputs[1])
        t.links.new(emi.outputs[0], mix.inputs[2])
        t.links.new(mix.outputs[0], sai.inputs[0])


# ------------------------------------------------------------------ cena

class Palco:
    def __init__(self, tom='Standard', luz=0.0):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.cena = c = bpy.context.scene
        self.passos = []  # funções chamadas com t antes de cada quadro
        c.render.engine = 'BLENDER_EEVEE'
        c.render.resolution_x, c.render.resolution_y = 960, 540
        c.render.image_settings.file_format = 'PNG'
        c.render.image_settings.compression = 15
        e = c.eevee
        e.taa_render_samples = 48
        e.use_raytracing = True
        e.use_shadows = True
        c.view_settings.view_transform = tom
        if tom == 'AgX': c.view_settings.look = 'AgX - Punchy'
        c.view_settings.exposure = luz
        self.cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        self.cam.data.clip_end, self.cam.data.clip_start = 6000, 0.2
        c.collection.objects.link(self.cam)
        c.camera = self.cam

    def por(self, o, x=0, y=0, z=0, giro=0, k=1, pai=None):
        o.location, o.rotation_euler, o.scale = (x, y, z), (0, 0, giro), (k, k, k)
        if pai: o.parent = pai
        return o

    def peca(self, malhas, x=0, y=0, z=0, giro=0, k=1, pai=None):
        """Põe uma miniatura do jogo (lista de Malha) na cena. Devolve os objetos; o primeiro é o pai dos outros."""
        objs = [m.objeto() for m in malhas]
        for o in objs[1:]: o.parent = objs[0]
        self.por(objs[0], x, y, z, giro, k, pai)
        return objs

    def vazio(self, pai=None):
        o = bpy.data.objects.new('grupo', None)
        self.cena.collection.objects.link(o)
        o.parent = pai
        return o

    def sol(self, direcao, cor, forca, angulo=0.02):
        """`direcao` aponta da cena para o sol."""
        s = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN'))
        s.data.energy, s.data.color, s.data.angle = forca, rgb(cor), angulo
        if angulo >= 0.3: s.data.specular_factor = 0  # luz de apoio não risca o mar
        s.rotation_euler = Vector(direcao).to_track_quat('Z', 'Y').to_euler()
        self.cena.collection.objects.link(s)
        return s

    def ponto(self, p, cor, forca, raio=0.6, pai=None):
        o = bpy.data.objects.new('luz', bpy.data.lights.new('luz', 'POINT'))
        o.data.energy, o.data.color, o.data.shadow_soft_size = forca, rgb(cor), raio
        o.location, o.parent = p, pai
        self.cena.collection.objects.link(o)
        return o

    def ceu(self, tons, sol=None, cor_sol='#ffe2a0', disco=30.0, halo=1.0, forca=1.0):
        """`tons` é uma lista (altura de 0 a 1, cor). `sol` é a direção do disco."""
        w = self.cena.world = bpy.data.worlds.new('ceu')
        w.use_nodes = True
        t = w.node_tree
        fundo = next(n for n in t.nodes if n.type == 'BACKGROUND')
        geo, sep, rampa = (t.nodes.new(f'ShaderNode{x}') for x in ('TexCoord', 'SeparateXYZ', 'ValToRGB'))
        t.links.new(geo.outputs['Generated'], sep.inputs[0])
        t.links.new(sep.outputs[2], rampa.inputs[0])
        els = rampa.color_ramp.elements
        els[0].position, els[0].color = tons[0][0], (*rgb(tons[0][1]), 1)
        els[1].position, els[1].color = tons[-1][0], (*rgb(tons[-1][1]), 1)
        for p, c in tons[1:-1]: els.new(p).color = (*rgb(c), 1)
        cor = rampa.outputs[0]
        if sol:
            d = t.nodes.new('ShaderNodeVectorMath')
            d.operation = 'DOT_PRODUCT'
            t.links.new(geo.outputs['Generated'], d.inputs[0])
            d.inputs[1].default_value = Vector(sol).normalized()
            x = conta(t, 'MAXIMUM', d.outputs['Value'], 0)
            luz = conta(t, 'ADD', conta(t, 'MULTIPLY', conta(t, 'POWER', x, 40), 0.35 * halo), conta(t, 'MULTIPLY', conta(t, 'POWER', x, 600), 0.9 * halo))
            luz = conta(t, 'ADD', luz, conta(t, 'MULTIPLY', conta(t, 'GREATER_THAN', x, 0.99965), disco))
            soma = t.nodes.new('ShaderNodeVectorMath')
            soma.operation = 'MULTIPLY_ADD'
            c = t.nodes.new('ShaderNodeCombineXYZ')
            for i in range(3): t.links.new(luz, c.inputs[i])
            t.links.new(c.outputs[0], soma.inputs[0])
            soma.inputs[1].default_value = rgb(cor_sol)
            t.links.new(cor, soma.inputs[2])
            cor = soma.outputs[0]
        t.links.new(cor, fundo.inputs[0])
        fundo.inputs[1].default_value = forca
        return fundo

    def camera(self, f, lente=35):
        """f(t) devolve (olho, alvo) e, se quiser, a lente."""
        def passo(t):
            olho, alvo, *resto = f(t)
            olho, alvo = Vector(olho), Vector(alvo)
            olho += Vector((math.sin(t * 1.3) * 0.12, 0, math.sin(t * 1.7 + 1) * 0.1))
            self.cam.location = olho
            self.cam.rotation_euler = (alvo - olho).to_track_quat('-Z', 'Y').to_euler()
            self.cam.data.lens = resto[0] if resto else lente
        self.passos.append(passo)

    def nuvens(self, lugares, cor='#ffffff', brilho=0.25, semente=1, vel=1.5):
        """Nuvens fofas de base chata. `lugares`: (x, y, z, tamanho)."""
        material('nuvem', None, brilho, 1)
        for i, (x, y, z, k) in enumerate(lugares):
            sorte = random.Random(semente * 50 + i)
            m = Malha(f'nuvem_{i}', semente=i)
            for j in range(9):
                u = (j - 4) / 4
                r = (1 - 0.62 * abs(u)) * sorte.uniform(0.75, 1.15)
                m.pedra((u * 2.5, sorte.uniform(-0.5, 0.5), r * 0.55), (r * 1.05, r * 0.9, r * 0.85), cor, semente=i * 9 + j, rugas=0.18, detalhe=3, corte=-r * 0.5, liso=True, varia=0)
            o = m.objeto()
            o.data.materials.clear()
            o.data.materials.append(bpy.data.materials['nuvem'])
            o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
            o.visible_shadow = False
            self.por(o, x, y, z, 0, k)
            self.passos.append(lambda t, o=o, x=x: setattr(o.location, 'x', x + vel * t))

    def gravar(self, caminho, t):
        for p in self.passos: p(t)
        self.cena.render.filepath = str(caminho)
        bpy.ops.render.render(write_still=True)


# ------------------------------------------------------------------ mar

class Mar:
    """Ondas somadas numa grade redonda, fina perto do centro e larga no horizonte. A espuma vem em um atributo."""

    def __init__(self, palco, altura=0.5, fundo='#04323f', claro='#1b8d93', centro=(0, 0), rumo=0.6, semente=3, aspero=0.1, espuma='#eefaf5', crista=1.0):
        sorte = random.Random(semente)
        self.ondas = []
        for i in range(11):
            comp = 46 * 0.74 ** i
            a = rumo + sorte.uniform(-0.75, 0.75)
            self.ondas.append((math.cos(a), math.sin(a), 2 * PI / comp, altura * comp / 46 * sorte.uniform(0.8, 1.2), math.sqrt(9.8 * 2 * PI / comp) * 0.62, sorte.uniform(0, 6)))
        self.alt, self.crista, self.marcas = altura, crista, []
        r = np.concatenate([np.linspace(0.3, 95, 125), 95 * (3500 / 95) ** (np.arange(1, 66) / 65)])
        a = np.linspace(0, 2 * PI, 420, endpoint=False)
        self.x0 = (r[:, None] * np.cos(a)).ravel() + centro[0]
        self.y0 = (r[:, None] * np.sin(a)).ravel() + centro[1]
        self.longe = np.repeat(1 / (1 + (r / 260) ** 2), len(a))
        nr, na = len(r), len(a)
        i, j = np.meshgrid(np.arange(nr - 1), np.arange(na), indexing='ij')
        q = np.stack([i * na + j, (i + 1) * na + j, (i + 1) * na + (j + 1) % na, i * na + (j + 1) % na], -1).reshape(-1, 4)
        me = self.me = bpy.data.meshes.new('mar')
        me.vertices.add(nr * na)
        me.loops.add(q.size)
        me.polygons.add(len(q))
        me.loops.foreach_set('vertex_index', q.ravel())
        me.polygons.foreach_set('loop_start', np.arange(len(q)) * 4)
        me.polygons.foreach_set('use_smooth', np.ones(len(q), bool))
        me.update(calc_edges=True)
        me.attributes.new('Espuma', 'FLOAT', 'POINT')
        me.attributes.new('Alto', 'FLOAT', 'POINT')
        me.materials.append(self._material(fundo, claro, aspero, espuma))
        palco.cena.collection.objects.link(bpy.data.objects.new('mar', me))
        palco.passos.append(self.atualizar)

    def _material(self, fundo, claro, aspero, espuma):
        m = bpy.data.materials.new('mar')
        n, l = nos(m)
        t, b = m.node_tree, principal(m)
        at = lambda nome: (lambda a: (setattr(a, 'attribute_name', nome), a.outputs['Fac'])[1])(n.new('ShaderNodeAttribute'))
        geo, cam = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeCameraData')
        def ruido(escala, det=3.0, dist=0.0):
            x = n.new('ShaderNodeTexNoise')
            x.noise_dimensions = '4D'
            x.inputs['Scale'].default_value, x.inputs['Detail'].default_value, x.inputs['Distortion'].default_value = escala, det, dist
            l.new(geo.outputs['Position'], x.inputs['Vector'])
            self.relogios.append((x.inputs['W'], escala))
            return x.outputs[0]
        self.relogios = []
        miudo, grosso = ruido(0.55, 4), ruido(0.34, 5, 0.8)
        perto = conta(t, 'EXPONENT', conta(t, 'DIVIDE', cam.outputs['View Distance'], -140))
        # espuma recortada pelo ruído, como bolhas
        f = conta(t, 'MULTIPLY', conta(t, 'SUBTRACT', conta(t, 'ADD', at('Espuma'), conta(t, 'MULTIPLY', grosso, 0.9)), 0.98), 7, prende=True)
        agua = mistura(t, at('Alto'), fundo, claro)
        l.new(mistura(t, f, agua, espuma), b.inputs['Base Color'])
        l.new(conta(t, 'ADD', conta(t, 'MULTIPLY', f, 0.6), aspero, prende=True), b.inputs['Roughness'])
        b.inputs['IOR'].default_value = 1.33
        rel = n.new('ShaderNodeBump')
        rel.inputs['Distance'].default_value = 0.5
        l.new(conta(t, 'MULTIPLY', perto, 0.55), rel.inputs['Strength'])
        l.new(conta(t, 'ADD', miudo, conta(t, 'MULTIPLY', f, 0.5)), rel.inputs['Height'])
        l.new(rel.outputs[0], b.inputs['Normal'])
        return m

    def altura(self, x, y, t):
        return sum(h * np.sin((x * c + y * s) * k - w * t + f) for c, s, k, h, w, f in self.ondas)

    def atualizar(self, t):
        z = np.zeros_like(self.x0)
        dx, dy, aperto = z.copy(), z.copy(), z.copy()
        for c, s, k, h, w, f in self.ondas:
            a = (self.x0 * c + self.y0 * s) * k - w * t + f
            sen, cos = np.sin(a), np.cos(a)
            z += h * sen
            dx += c * h * 0.8 * cos
            dy += s * h * 0.8 * cos
            aperto += h * k * sen
        z *= self.longe
        esp = np.clip((aperto - 0.42) * 2.2, 0, 1) * 0.75 * self.crista * self.longe
        x, y = self.x0 + dx * self.longe, self.y0 + dy * self.longe
        for marca in self.marcas: esp = np.maximum(esp, marca(x, y, t))
        self.me.vertices.foreach_set('co', np.stack([x, y, z], -1).ravel().astype('f4'))
        self.me.attributes['Espuma'].data.foreach_set('value', esp.astype('f4'))
        self.me.attributes['Alto'].data.foreach_set('value', np.clip(0.3 + z / (self.alt * 4), 0, 1).astype('f4'))
        self.me.update()
        for w, escala in self.relogios: w.default_value = t * (0.25 + escala * 0.5)

    def boia(self, palco, o, x, y, fundo=0.0, giro=0.0, gira=0.15, fase=0.0, vel=(0, 0)):
        """Deixa um objeto solto na água."""
        def passo(t):
            px, py = x + vel[0] * t, y + vel[1] * t
            h = self.altura(px, py, t)
            o.location = (px, py, h - fundo)
            o.rotation_euler = (math.sin(t * 1.6 + fase) * 0.16, math.cos(t * 1.3 + fase) * 0.14, giro + gira * t)
        palco.passos.append(passo)

    def anel(self, x, y, raio, larg=1.2, forca=0.8):
        """Espuma em volta de um ponto parado."""
        self.marcas.append(lambda px, py, t: forca * np.exp(-((np.hypot(px - x, py - y) - raio - 0.3 * math.sin(t * 2)) / larg) ** 2))


# ------------------------------------------------------------------ chão

class Chao:
    """Areia e relva. `f(x, y, t)` dá a altura; `tom(x, y, z)` dá de 0 (areia) a 1 (relva)."""

    def __init__(self, palco, f, caixa, n=(200, 160), areia='#e9cf96', relva='#6fae4c', tom=None, parado=False):
        x0, x1, y0, y1 = caixa
        x, y = np.meshgrid(np.linspace(x0, x1, n[0]), np.linspace(y0, y1, n[1]))
        self.x, self.y, self.f = x.ravel(), y.ravel(), f
        i, j = np.meshgrid(np.arange(n[1] - 1), np.arange(n[0] - 1), indexing='ij')
        k = (i * n[0] + j).ravel()
        me = self.me = bpy.data.meshes.new('chao')
        z = f(self.x, self.y, 0)
        me.from_pydata(np.stack([self.x, self.y, z], -1).tolist(), [], np.stack([k, k + 1, k + n[0] + 1, k + n[0]], -1).tolist())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        q = np.clip(tom(self.x, self.y, z), 0, 1)[:, None] if tom else np.zeros((len(z), 1))
        c = np.array(rgb(areia)) * (1 - q) + np.array(rgb(relva)) * q
        c = c * (0.93 + 0.14 * np.random.default_rng(2).random((len(z), 1)))
        me.color_attributes.new('Cor', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([c, np.ones((len(z), 1))], -1).astype('f4').ravel())
        me.materials.append(material('chao', None, 0, 0.95))
        palco.cena.collection.objects.link(bpy.data.objects.new('chao', me))
        if not parado: palco.passos.append(self.atualizar)

    def atualizar(self, t):
        self.me.vertices.foreach_set('co', np.stack([self.x, self.y, self.f(self.x, self.y, t)], -1).astype('f4').ravel())
        self.me.update()

    def altura(self, x, y, t=0):
        return float(self.f(np.array([x]), np.array([y]), t)[0])


# ------------------------------------------------------------------ navio

def caveira_no_pano():
    """Imagem da bandeira pirata, desenhada por conta: crânio, olhos, dentes e ossos cruzados."""
    if 'pirata' in bpy.data.images: return bpy.data.images['pirata']
    L, A = 384, 240
    y, x = np.mgrid[0:A, 0:L].astype('f4')
    x, y = (x - L / 2) / 100, (y - A / 2) / 100
    def osso(a):
        c, s = math.cos(a), math.sin(a)
        u, v = x * c + (y + 0.22) * s, -x * s + (y + 0.22) * c
        d = np.maximum(np.abs(u) - 1.0, 0)
        corpo = np.hypot(d, v) - 0.1
        for su in (-1, 1):
            for sv in (-1, 1): corpo = np.minimum(corpo, np.hypot(u - su * 1.04, v - sv * 0.1) - 0.135)
        return corpo
    ossos = np.minimum(osso(0.5), osso(-0.5))
    cranio = np.minimum(np.hypot(x, (y - 0.28) * 1.08) - 0.6, np.maximum(np.abs(x) - 0.33, np.abs(y + 0.3) - 0.24))
    furos = np.minimum(np.hypot(np.abs(x) - 0.24, (y - 0.2) * 0.9) - 0.165, np.hypot(x * 1.6, y + 0.07) - 0.09)
    for d in (-0.16, 0, 0.16): furos = np.minimum(furos, np.maximum(np.abs(x - d) - 0.022, np.abs(y + 0.42) - 0.13))
    cobre = lambda d: np.clip(0.5 - d * 60, 0, 1)
    v = np.maximum(cobre(ossos) * (1 - cobre(cranio - 0.07)), cobre(cranio) * (1 - cobre(furos)))
    px = np.ones((A, L, 4), 'f4')
    for i, (a, b) in enumerate(((0.045, 0.94), (0.045, 0.91), (0.055, 0.82))): px[..., i] = a + (b - a) * v
    im = bpy.data.images.new('pirata', L, A)
    im.pixels.foreach_set(px.ravel())
    im.pack()
    return im


class Bandeira:
    """Pano que tremula. A origem é o alto do mastro; o pano sai para -X."""

    def __init__(self, palco, pai, x, y, z, larg=7.6, alto=4.8, vento=1.0, cor=None):
        nx, ny = 22, 10
        u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
        self.u, self.v, self.t = u.ravel(), v.ravel(), (larg, alto)
        self.vento = vento if callable(vento) else (lambda t: vento)
        fs = [(i * (nx + 1) + j, i * (nx + 1) + j + 1, (i + 1) * (nx + 1) + j + 1, (i + 1) * (nx + 1) + j) for i in range(ny) for j in range(nx)]
        me = self.me = bpy.data.meshes.new('pano')
        me.from_pydata([(0, 0, 0)] * len(self.u), [], fs)
        me.polygons.foreach_set('use_smooth', [True] * len(fs))
        uv = me.uv_layers.new(name='UV')
        vi = np.array(fs).ravel()
        uv.data.foreach_set('uv', np.stack([1 - self.u[vi], 1 - self.v[vi]], -1).ravel())
        if cor:
            m = material(f'pano{cor}', cor)
        else:
            m = bpy.data.materials.get('pano') or bpy.data.materials.new('pano')
            n, l = nos(m)
            im = n.new('ShaderNodeTexImage')
            im.image = caveira_no_pano()
            l.new(im.outputs[0], principal(m).inputs['Base Color'])
            principal(m).inputs['Roughness'].default_value = 0.9
        me.materials.append(m)
        self.o = bpy.data.objects.new('bandeira', me)
        palco.cena.collection.objects.link(self.o)
        self.o.location, self.o.parent = (x, y, z), pai
        palco.passos.append(self.atualizar)

    def atualizar(self, t):
        u, v, (L, A), f = self.u, self.v, self.t, self.vento(t)
        x = -L * u * min(0.55 + 0.45 * min(1, f), 0.15 + 1.1 * f)  # sem vento, o pano pende junto do mastro
        y = u ** 0.8 * 0.95 * np.sin(u * 7.5 - t * 8.5 * max(f, 0.35) + v * 1.1) * min(1.2, 0.4 + f * 0.6)
        z = -A * v - u ** 1.4 * L * 0.75 * (1 - min(1, f)) - 0.35 * u + 0.25 * u * np.sin(u * 5 - t * 7)
        self.me.vertices.foreach_set('co', np.stack([x, y, z], -1).ravel().astype('f4'))
        self.me.update()


def costuras():
    """Panos costurados e faixas de rizes nas velas, pelo UV: de perto o pano deixa de ser uma parede lisa."""
    m = bpy.data.materials.get('vela')
    if not m or m.get('costura'): return
    m['costura'] = 1
    t, b = m.node_tree, principal(m)
    uv = t.nodes.new('ShaderNodeSeparateXYZ')
    t.links.new(t.nodes.new('ShaderNodeUVMap').outputs[0], uv.inputs[0])
    risco = lambda eixo, n, fino: conta(t, 'GREATER_THAN', conta(t, 'ABSOLUTE', conta(t, 'SUBTRACT', conta(t, 'FRACT', conta(t, 'MULTIPLY', uv.outputs[eixo], n)), 0.5)), 0.5 - fino)
    tom = conta(t, 'SUBTRACT', 1, conta(t, 'MULTIPLY', conta(t, 'MAXIMUM', risco('X', 6, 0.02), risco('Y', 4, 0.03)), 0.2))
    e = t.nodes.new('ShaderNodeVectorMath')
    e.operation = 'SCALE'
    t.links.new(b.inputs['Base Color'].links[0].from_socket, e.inputs[0])
    t.links.new(tom, e.inputs['Scale'])
    t.links.new(e.outputs[0], b.inputs['Base Color'])


def objeto_de(m):
    o = m.objeto()
    costuras()
    o.data.materials[1] = material('casco_neutro', NEUTRA, aspero=0.7)
    return o


def velas_altas():
    """Dois mastros com a vela de baixo enrolada na verga, para o convés ficar à vista."""
    m = Malha('mastreacao')
    for x, alto, velas in ((5.2, 27, ((0.77, 0.56, 8.6, 10.4, 1.7), (0.95, 0.80, 5.6, 8.0, 1.1))), (-4.9, 23.5, ((0.84, 0.60, 6.8, 8.8, 1.5),))):
        galeao.mastro(m, x, alto, velas, 2)
        d = Vector((-math.sin(-0.62), math.cos(-0.62), 0))
        c = Vector((x + 0.5, 0, galeao.CONVES + alto * 0.5))
        m.tubo([c - d * 6.6, c, c + d * 6.6], [0.14, 0.26, 0.14], galeao.ESCURA, lados=6)
        m.tubo([c + d * (k / 6 * 5.8) + Vector((0.1, 0, 0.42 + 0.05 * (k % 2))) for k in range(-6, 7)], [0.2 + 0.24 * (k % 2) for k in range(13)], galeao.PANO, lados=8)
    return m


class Navio:
    """O galeão da abertura, em cor neutra. Mude `estado` por t com `andar`."""

    def __init__(self, palco, mar, andar, mastros=2, canhoes=2, dano=0, vento=1.0, bandeira=(8.4, 5.2), rastro=True, recolhidas=False):
        self.palco, self.mar, self.andar = palco, mar, andar
        casa, conj, resto = galeao.montar(2)
        self.raiz = palco.vazio()
        self.casco = objeto_de(casa[0])
        self.pecas = [self.casco]
        self.vergas = objeto_de(velas_altas() if recolhidas else conj[mastros][0])
        self.pecas.append(self.vergas)
        for i, n in ((0, canhoes), (2, dano)):
            if n: self.pecas.append(objeto_de(resto[i + n - 1]))
        for o in self.pecas: o.parent = self.raiz
        x, alto = {0: (0.8, 18.5), 1: (1.2, 27), 2: (5.2, 27)}[mastros]
        # o mastro cresce um pouco, para a bandeira ficar livre das velas
        pau = Malha('ponteira')
        pau.tubo([(x, 0, galeao.CONVES + alto - 0.5), (x, 0, galeao.CONVES + alto + bandeira[1] + 0.6)], [0.22, 0.16], galeao.ESCURA, lados=8)
        pau.pedra((x, 0, galeao.CONVES + alto + bandeira[1] + 0.9), (0.42, 0.42, 0.42), galeao.OURO, rugas=0, liso=True)
        o = pau.objeto()
        o.parent = self.raiz
        self.pecas.append(o)
        self.topo = Vector((x, 0, galeao.CONVES + alto + bandeira[1] + 0.4))
        self.bandeira = Bandeira(palco, self.raiz, *self.topo, *bandeira, vento=vento)
        palco.passos.append(self.atualizar)
        self.rastro = rastro
        mar.marcas.append(self.espuma)

    meia = galeao.B  # meia largura, para a espuma

    def matriz(self, t):
        """`andar(t)` devolve x, y, rumo e, se quiser, afunda, adernar (rolagem), arfar (proa para cima) e balanço."""
        e = {'afunda': 0, 'aderna': 0, 'arfa': 0, 'balanco': 1, **self.andar(t)}
        d = Vector((math.cos(e['rumo']), math.sin(e['rumo'])))
        h = lambda u, v=0: float(self.mar.altura(e['x'] + d.x * u - d.y * v, e['y'] + d.y * u + d.x * v, t))
        pr, po, bb, be, me = h(11), h(-11), h(0, 5), h(0, -5), h(0)
        k = e['balanco']
        arfa = math.atan2(pr - po, 22) * 0.85 * k + e['arfa']
        rola = math.atan2(bb - be, 10) * 0.45 * k + math.sin(t * 1.5) * 0.025 * k + e['aderna']
        z = (pr + po + me) / 3 - e['afunda']
        return Matrix.Translation((e['x'], e['y'], z)) @ Matrix.Rotation(e['rumo'], 4, 'Z') @ Matrix.Rotation(-arfa, 4, 'Y') @ Matrix.Rotation(rola, 4, 'X')

    def atualizar(self, t):
        self.raiz.matrix_world = self.matriz(t)

    def espuma(self, px, py, t):
        e, a = self.andar(t), self.andar(t - 0.1)
        if e.get('afunda', 0) > 9: return np.zeros_like(px)
        vel = math.hypot(e['x'] - a['x'], e['y'] - a['y']) / 0.1
        c, s = math.cos(e['rumo']), math.sin(e['rumo'])
        u, v = (px - e['x']) * c + (py - e['y']) * s, -(px - e['x']) * s + (py - e['y']) * c
        q = np.clip((u + 14) / 28, 0, 1)
        larg = self.meia * (0.7 + 0.3 * np.clip(q / 0.4, 0, 1)) * np.clip(1 - np.clip((q - 0.55) / 0.45, 0, 1) ** 2.3, 0, 1) ** 0.72
        fora = np.hypot(np.maximum(np.abs(u) - 14.2, 0), np.maximum(np.abs(v) - larg, 0))
        f = np.exp(-(fora / 1.1) ** 2) * 0.72
        if self.rastro and vel > 0.5:
            forca = min(1, vel / 7)
            atras = 12 - u
            abre = 1.0 + 0.3 * np.maximum(atras, 0)
            bigode = np.exp(-((np.abs(v) - abre) / (0.7 + 0.05 * np.maximum(atras, 0))) ** 2) * np.exp(-np.maximum(atras, 0) / 24) * (atras > 0)
            meio = np.exp(-(v / 4.2) ** 2) * np.exp(-np.maximum(-14 - u, 0) / 34) * (u < -13)
            f = np.maximum(f, forca * np.maximum(bigode * 0.95, meio * 0.8))
        return f


# ------------------------------------------------------------------ partículas

class NavioFigura(Navio):
    """Um dos oito navios de public/modelos/navios, com todos os mastros e canhões. Os pontos (conves, boca_e1...) ficam em `pontos`."""

    def __init__(self, palco, mar, andar, nome, vento=1.0, bandeira=(7.6, 4.8), rastro=True, dano=0):
        self.palco, self.mar, self.andar, self.rastro = palco, mar, andar, rastro
        self.raiz = palco.vazio()
        antes = set(bpy.data.objects)
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'navio.glb'
            f.write_bytes(gzip.decompress((RAIZ / f'public/modelos/navios/{nome}.glb.gz').read_bytes()))
            bpy.ops.import_scene.gltf(filepath=str(f))
        novos = {o.name.split('.')[0]: o for o in bpy.data.objects if o not in antes}
        bpy.context.view_layer.update()
        self.pontos = {k: o.matrix_world.translation.copy() for k, o in novos.items() if o.type == 'EMPTY'}
        pano = novos['bandeira_2_0']
        cantos = [pano.matrix_world @ v.co for v in pano.data.vertices]
        self.topo = Vector((max(c.x for c in cantos), 0, max(c.z for c in cantos)))
        some = ('bandeira', 'friso', 'mastreacao_0', 'mastreacao_1', 'canhoes_1', 'pau')  # o vídeo serve a qualquer jogador: sem a cor do dono
        todos = [o for o in bpy.data.objects if o not in antes]  # as velas dividem o nome, por isso a lista e não o dicionário
        fora = [o for o in todos if o.name.startswith(some)]
        fica = [o for o in todos if o not in fora]
        for o in fora: bpy.data.objects.remove(o)
        for o in fica:
            if o.parent is None: o.parent = self.raiz
        for m in {m.name: m for o in fica if o.type == 'MESH' for m in o.data.materials if m}.values():
            b = principal(m)
            if b.inputs['Base Color'].links and m.name.startswith(('figura', 'velame')):
                m.node_tree.links.new(b.inputs['Base Color'].links[0].from_socket, b.inputs['Emission Color'])
                b.inputs['Emission Strength'].default_value = 0.12
        self.casco, self.rombos = novos['casco'], [novos['dano_1'], novos['dano_2']]
        self.avariar(dano)
        me = self.casco.data
        self.arv = BVHTree.FromPolygons([self.casco.matrix_world @ v.co for v in me.vertices], [tuple(q.vertices) for q in me.polygons])
        self.meia = max(abs(v.co.y) for v in me.vertices) - 0.8
        self.canos = self.soltar_canos(novos['canhoes_2'])
        self.bandeira = Bandeira(palco, self.raiz, *self.topo, *bandeira, vento=vento)
        palco.passos.append(self.atualizar)
        mar.marcas.append(self.espuma)

    def avariar(self, n):
        for i, o in enumerate(self.rombos): o.scale = (1, 1, 1) if n == i + 1 else (0, 0, 0)

    def soltar_canos(self, o):
        """Separa da peça os canos de estibordo, para recuarem no tiro. Devolve [(objeto, boca)], da proa para a popa."""
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        antes = set(bpy.data.objects)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.remove_doubles(threshold=0.001)
        bpy.ops.mesh.separate(type='LOOSE')
        bpy.ops.object.mode_set(mode='OBJECT')
        tubos = [q for q in [o, *(set(bpy.data.objects) - antes)] if len(q.data.vertices) > 60]
        canos = []
        for k in ('boca_e1', 'boca_e2'):
            p = self.pontos[k]
            canos.append((min(tubos, key=lambda q: (sum((q.matrix_basis @ v.co for v in q.data.vertices), Vector()) / len(q.data.vertices) - p).length), p))
        return sorted(canos, key=lambda c: -c[1].x)

    def costado(self, x, z, s=-1):
        """Ponto do casco visto de fora, por estibordo."""
        q = self.arv.ray_cast(Vector((x, s * 40, z)), Vector((0, -s, 0)))[0]
        return q or Vector((x, s * self.meia, z))

    def chao(self, x, y=None):
        """Onde um pirata pisa em x; sem y, encostado na amurada de estibordo."""
        if y is None: y = self.costado(x, self.pontos['conves'].z - 0.4).y + 1.9
        q = self.arv.ray_cast(Vector((x, y, self.pontos['tombadilho'].z + 1.5)), Vector((0, 0, -1)))[0]
        return Vector((x, y, (q.z if q else self.pontos['conves'].z) + 0.05))


def gota(det=1):
    m = Malha('g')
    m.pedra((0, 0, 0), (1, 1, 1), '#ffffff', rugas=0.0 if det == 1 else 0.3, detalhe=det)
    return m.v, m.f


def moeda():
    m = Malha('g')
    m.torno([(0, -0.14), (1, -0.14), (1, 0.14), (0, 0.14)], '#ffffff', lados=10)
    return m.v, m.f


def lasca():
    m = Malha('g')
    m.caixa((0, 0, 0), (2.4, 0.5, 0.25), '#ffffff', chanfro=0.4)
    return m.v, m.f


class Particulas:
    """Muitas cópias de uma forma pequena numa malha só. Cada uma nasce em t0 e segue uma conta de movimento."""

    def __init__(self, palco, forma, mat, lista, liso=True):
        """lista: dict com t0, vida, p, v e, se quiser, g (gravidade), freio, r (raio), cresce, cor, gira, pulsa."""
        vs, fs = forma
        n, k = len(lista), len(vs)
        self.base = np.array(vs, 'f4')
        pega = lambda c, pad: np.array([p.get(c, pad) for p in lista], 'f4')
        self.t0, self.vida, self.p, self.v = pega('t0', 0), pega('vida', 1), pega('p', (0, 0, 0)), pega('v', (0, 0, 0))
        self.g, self.freio, self.r, self.cresce, self.gira = pega('g', 0), np.maximum(pega('freio', 0), 1e-3), pega('r', 0.3), pega('cresce', 0), pega('gira', 0)
        sorte = np.random.default_rng(5)
        e = sorte.normal(size=(n, 3))
        self.eixo = (e / np.linalg.norm(e, axis=1)[:, None]).astype('f4')
        self.fase = sorte.uniform(0, 6.28, n).astype('f4')
        me = self.me = bpy.data.meshes.new('particulas')
        me.from_pydata([(0, 0, 0)] * (n * k), [], [[a + i * k for a in f] for i in range(n) for f in fs])
        me.polygons.foreach_set('use_smooth', [liso] * len(me.polygons))
        cor = me.color_attributes.new('Cor', 'FLOAT_COLOR', 'POINT')
        cor.data.foreach_set('color', np.repeat(np.array([(*rgb(p.get('cor', '#ffffff')), 1) for p in lista], 'f4'), k, axis=0).ravel())
        me.materials.append(mat)
        self.o = bpy.data.objects.new('particulas', me)
        palco.cena.collection.objects.link(self.o)
        palco.passos.append(self.atualizar)

    def atualizar(self, t):
        a = t - self.t0
        viva = (a >= 0) & (a < self.vida)
        q = np.clip(a / self.vida, 0, 1)
        anda = (1 - np.exp(-self.freio * np.maximum(a, 0))) / self.freio
        c = self.p + self.v * anda[:, None]
        c[:, 2] -= 0.5 * self.g * np.maximum(a, 0) ** 2
        r = self.r * (1 + self.cresce * np.sqrt(q)) * np.clip(q * 9, 0, 1) * np.clip((1 - q) * 2.6, 0, 1) ** 0.7 * viva
        ang = self.fase + self.gira * a
        co, se = np.cos(ang)[:, None, None], np.sin(ang)[:, None, None]
        b, e = self.base[None], self.eixo[:, None]
        gir = b * co + np.cross(np.broadcast_to(e, (len(c), *self.base.shape)), np.broadcast_to(b, (len(c), *self.base.shape))) * se + e * (b * e).sum(-1, keepdims=True) * (1 - co)
        self.me.vertices.foreach_set('co', (gir * r[:, None, None] + c[:, None]).ravel().astype('f4'))
        self.me.update()


def respingo(t0, p, n=30, forca=9, aberto=0.45, sorte=random.Random(1), r=(0.12, 0.42)):
    """Coluna d'água."""
    s = []
    for _ in range(n):
        a, k = sorte.uniform(0, 2 * PI), sorte.random() ** 0.7 * aberto
        v = forca * sorte.uniform(0.45, 1)
        s.append(dict(t0=t0 + sorte.uniform(0, 0.12), vida=sorte.uniform(0.8, 1.5), p=p, v=(math.cos(a) * v * k, math.sin(a) * v * k, v), g=12, r=sorte.uniform(*r), cor=sorte.choice(('#f4fffc', '#d8f3f0', '#bfe6e6'))))
    return s


def fumaca(t0, p, dire=(0, 0, 1), n=18, forca=8, r=(0.5, 1.3), vida=(1.4, 2.8), cores=('#f2ede4', '#d9d2c6', '#c2bbb0'), sorte=random.Random(2), espalha=0.35):
    d = Vector(dire).normalized()
    s = []
    for _ in range(n):
        v = (d + Vector([sorte.uniform(-1, 1) * espalha for _ in range(3)])) * forca * sorte.uniform(0.2, 1)
        s.append(dict(t0=t0 + sorte.uniform(0, 0.1), vida=sorte.uniform(*vida), p=p, v=v + Vector((0, 0, 1.0)), freio=2.6, g=-0.5, r=sorte.uniform(*r), cresce=1.3, gira=sorte.uniform(-0.6, 0.6), cor=sorte.choice(cores)))
    return s


# ------------------------------------------------------------------ piratas

PIRATAS = sorted(f.name[:-7] for f in (RAIZ / 'public/modelos/personagens').glob('*.glb.gz') if '.leve.' not in f.name)
BRACO = 1.0  # abaixe para figuras de braços colados ao corpo


class Pirata:
    """Um dos 16 personagens de public/modelos/personagens, com 3,3 de altura e virado para +X.

    `chapeu` escolhe o capitão; sem ele, `semente` escolhe entre os outros 15. As cores e o sabre dos bonecos antigos não valem mais.
    """

    def __init__(self, palco, semente=0, camisa=None, faixa=None, calca=None, chapeu=False, pai=None, sabre=True):
        self.raiz = palco.vazio(pai)
        nome = PIRATAS[0] if chapeu else PIRATAS[1 + semente % 15]
        self.animacoes = animacoes(nome)
        with tempfile.TemporaryDirectory() as d:
            glb = Path(d) / 'p.glb'
            glb.write_bytes(gzip.decompress((RAIZ / f'public/modelos/personagens/{nome}.glb.gz').read_bytes()))
            bpy.ops.import_scene.gltf(filepath=str(glb))
        novos = list(bpy.context.selected_objects)
        self.arm = next(o for o in novos if o.type == 'ARMATURE')
        self.arm.animation_data_clear()
        for o in novos:
            if o.parent is None: o.parent = self.raiz
        self.arm.rotation_mode = 'XYZ'
        self.arm.rotation_euler, self.arm.scale = (0, 0, PI / 2), (3.3, 3.3, 3.3)

    def pose(self, p, rumo, pernas=(0, 0), bracos=(0, 0), inclina=0.0, abre=0.15, some=False, **ossos):
        """Ângulos em radianos; positivo leva o membro para a frente. O primeiro de cada par é o lado direito. `ossos` passa direto a personagens.posar."""
        self.raiz.matrix_local = Matrix.Translation(p) @ Matrix.Rotation(rumo, 4, 'Z') @ Matrix.Rotation(inclina, 4, 'Y') @ Matrix.Scale(0.0001 if some else 1, 4)
        d = {}
        for l, a, b in zip('de', pernas, bracos):
            d |= {f'coxa_{l}': (-a, 0, 0), f'canela_{l}': (0.7 * max(0, -a) + 0.1 * abs(a), 0, 0), f'braco_{l}': (-b * BRACO, 0, 0)}
        posar(self.arm, d | ossos)

    def correr(self, p, rumo, t, vel=9, fase=0):
        a = math.sin(t * vel + fase)
        self.pose((p[0], p[1], p[2] + abs(a) * 0.12), rumo, (a * 0.8, -a * 0.8), (-a * 0.8, a * 0.8), 0.14, tronco=(0, 0, 0.15 * a))

    def atuar(self, nome, p, rumo, t, fase=0.0):
        """Toca uma das animações do jogo (scripts/modelos/personagens.py) no lugar e rumo dados; `fase` vai de 0 a 1."""
        f, dura, laco = self.animacoes[nome]
        k = t / dura + fase
        self.raiz.matrix_local = Matrix.Translation(p) @ Matrix.Rotation(rumo, 4, 'Z')
        posar(self.arm, f(k % 1 if laco else min(1, max(0, k))))

    def lutar(self, p, rumo, t, fase=0): self.atuar('lutar', p, rumo, t, fase / 6.3)

    def festejar(self, p, rumo, t, fase=0): self.atuar('comemorar', p, rumo, t, fase / 6.3)


def tricornio(m, g):
    m.torno([(0, 0), (0.62, 0), (0.55, 0.42), (0.3, 0.6), (0, 0.62)], '#2b2320', lados=10, m=g)
    aba = []
    for r, sobe in ((0.55, 0.05), (0.95, 0.12), (1.12, 0.55)):
        aba.append([(r * (1 - 0.16 * math.cos(3 * a)) * math.cos(a), r * (1 - 0.16 * math.cos(3 * a)) * math.sin(a), sobe * (1 - 0.35 * math.cos(3 * a))) for a in (i * PI / 12 for i in range(25))])
    m.grade([[g @ Vector(p) for p in l] for l in aba], '#2b2320', fora=lambda c: c - Vector((0, 0, 9)), liso=True)
    m.grade([[g @ (Vector(p) - Vector((0, 0, 0.05))) for p in l] for l in aba], '#1c1614', fora=lambda c: c + Vector((0, 0, 9)), liso=True)
    m.tubo([g @ Vector(p) for p in aba[-1]], 0.05, '#e9b23c', lados=4, tampa=False)


class Cabo:
    """Corda que muda a cada quadro: f(t) devolve os pontos, ou None para sumir."""

    def __init__(self, palco, f, n=16, raio=0.09, cor='#a98555', lados=5):
        self.f, self.n, self.raio, self.lados = f, n, raio, lados
        me = self.me = bpy.data.meshes.new('cabo')
        me.from_pydata([(0, 0, 0)] * (n * lados), [], [(i * lados + j, i * lados + (j + 1) % lados, (i + 1) * lados + (j + 1) % lados, (i + 1) * lados + j) for i in range(n - 1) for j in range(lados)])
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.materials.append(material(f'cabo{cor}', cor))
        palco.cena.collection.objects.link(bpy.data.objects.new('cabo', me))
        palco.passos.append(self.atualizar)

    def atualizar(self, t):
        pts = self.f(t)
        if pts is None:
            self.me.vertices.foreach_set('co', np.zeros(self.n * self.lados * 3, 'f4'))
        else:
            pts = [Vector(p) for p in pts]
            co = []
            for i, p in enumerate(pts):
                d = (pts[min(i + 1, self.n - 1)] - pts[max(i - 1, 0)]).normalized()
                a = d.cross(Vector((0.13, 0.2, 1))).normalized()
                b = d.cross(a)
                for j in range(self.lados):
                    q = 2 * PI * j / self.lados
                    co += (p + (a * math.cos(q) + b * math.sin(q)) * self.raio)[:]
            self.me.vertices.foreach_set('co', co)
        self.me.update()


def catenaria(a, b, folga, n=16):
    a, b = Vector(a), Vector(b)
    return [a.lerp(b, i / (n - 1)) - Vector((0, 0, folga * 4 * (i / (n - 1)) * (1 - i / (n - 1)))) for i in range(n)]
