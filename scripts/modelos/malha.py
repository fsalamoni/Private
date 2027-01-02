"""Ferramentas de modelagem: cada peça é uma Malha com cor por face, sombra de contato e materiais por nome.

Eixos do Blender: X para a proa, Y para bombordo, Z para cima. O glTF sai com Y para cima.
"""
import gzip
import json
import math
import random
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

import traco

MATERIAIS = ('solido', 'pintura', 'vela', 'bandeira', 'luz', 'mata', 'traco')  # `mata` usa as figuras de mata.webp e `traco`, as de traco.webp
A_TINTA = False  # gerar.py liga no cenário: o que seria cor lisa sai com o desenho da matéria. Vídeos e cartas seguem na cor lisa


def rgb(hexa):
    """Cor da web (sRGB) para linear, que é o que o glTF guarda nos vértices."""
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


class Malha:
    def __init__(self, nome, origem=(0, 0, 0), semente=7):
        self.nome, self.origem = nome, Vector(origem)
        self.v, self.f, self.cor, self.mat, self.liso, self.uv, self.luz = [], [], [], [], [], [], []
        self.acaso = random.Random(semente)

    def _por(self, verts, faces, cor, mat='solido', liso=False, varia=0.0, m=None, uvs=None, fora=None, luz=None, fig=None, fuv=None, cores=None):
        """Junta uma peça. `cor` é hex ou função(índice da face); `fora` é o ponto de dentro, que orienta as faces.
        `luz(ponto)` troca a direção para onde a superfície olha, para um punhado de folhas clarear como uma copa só.
        `fig` é o quadro de traco.py (sem ele, sai da cor) e `fuv(face, canto)`, o ponto do quadro em cada canto.
        `cores` dá uma cor linear a cada ponto, para o tom mudar sem degrau de uma face para a outra."""
        base = len(self.v)
        vs = [(m @ Vector(p)) if m else Vector(p) for p in verts]
        self.v += vs
        for i, f in enumerate(faces):
            if fora is not None:
                pts = [vs[k] for k in f]
                n = (pts[1] - pts[0]).cross(pts[2] - pts[0]) if len(f) == 3 else (pts[2] - pts[0]).cross(pts[3] - pts[1])
                centro = sum(pts, Vector()) / len(pts)
                alvo = fora(centro) if callable(fora) else ((m @ Vector(fora)) if m else Vector(fora))
                if n.dot(centro - alvo) < 0:
                    f = f[::-1]
            k = 1 + (self.acaso.random() * 2 - 1) * varia
            hexa = cor(i) if callable(cor) else cor
            c = rgb(hexa)
            tinta = A_TINTA and mat == 'solido' and not uvs
            self.f.append([base + a for a in f])
            self.cor.append([cores[a] for a in f] if cores else tuple(min(1, x * k) for x in c))
            self.mat.append(MATERIAIS.index('traco' if tinta else mat))
            self.liso.append(liso)
            if tinta: self.uv.append(_quadro([vs[a] for a in f], (fig(i) if callable(fig) else fig) or traco.materia(hexa), [fuv(i, a) for a in f] if fuv else None, i * 7 + base))
            else: self.uv.append([uvs[a] for a in f] if uvs else [(0, 0)] * len(f))
            self.luz.append([luz(vs[a]).normalized() for a in f] if luz else [(0, 0, 0)] * len(f))

    def juntar(self, outra, m, tinge=None):
        """Copia outra malha para dentro desta. `tinge` = (cor, quanto) desbota tudo para uma cor e tira a pintura do dono."""
        base = len(self.v)
        self.v += [m @ v for v in outra.v]
        self.f += [[base + a for a in f] for f in outra.f]
        self.liso += outra.liso
        self.uv += outra.uv
        self.luz += [[(m.to_3x3() @ Vector(n)).normalized() for n in f] for f in outra.luz]
        if tinge:
            alvo, k = rgb(tinge[0]), tinge[1]
            luz, pintura = MATERIAIS.index('luz'), MATERIAIS.index('pintura')
            self.cor += [c if t == luz else tuple(x * (1 - k) * (0.5 if t == pintura else 1) + y * k for x, y in zip(c, alvo)) for c, t in zip(outra.cor, outra.mat)]
            self.mat += [0 if t == pintura else t for t in outra.mat]
        else:
            self.cor += outra.cor
            self.mat += outra.mat

    def cortar(self, z):
        """Tira as faces que ficam inteiras abaixo de z."""
        fica = [i for i, f in enumerate(self.f) if max(self.v[a].z for a in f) > z]
        for campo in ('f', 'cor', 'mat', 'liso', 'uv', 'luz'):
            setattr(self, campo, [getattr(self, campo)[i] for i in fica])
        usados = sorted({a for f in self.f for a in f})
        novo = {a: i for i, a in enumerate(usados)}
        self.v = [self.v[a] for a in usados]
        for v in self.v: v.z = max(v.z, z)
        self.f = [[novo[a] for a in f] for f in self.f]

    def caixa(self, c, t, cor, giro=(0, 0, 0), m=None, chanfro=0.0, **k):
        """Caixa centrada em c com tamanho t. `chanfro` afina o topo."""
        x, y, z = (a / 2 for a in t)
        q = 1 - chanfro
        vs = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x * q, -y * q, z), (x * q, -y * q, z), (x * q, y * q, z), (-x * q, y * q, z)]
        local = Matrix.Translation(c) @ Matrix.Rotation(giro[2], 4, 'Z') @ Matrix.Rotation(giro[1], 4, 'Y') @ Matrix.Rotation(giro[0], 4, 'X')
        fs = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        self._por(vs, fs, cor, m=(m @ local) if m else local, fora=(0, 0, 0), **k)

    def tubo(self, pts, raios, cor, lados=6, tampa=True, **k):
        """Tubo ao longo de pontos: mastros, cabos, troncos."""
        pts = [Vector(p) for p in pts]
        if not hasattr(raios, '__len__'):
            raios = [raios] * len(pts)
        vs, fs = [], []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            # a base anda junto com a curva, para o tubo não torcer
            a = a - d * a.dot(d) if i else d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.95 else Vector((1, 0, 0)))
            a.normalize()
            b = d.cross(a)
            vs += [p + (a * math.cos(t) + b * math.sin(t)) * raios[i] for t in (2 * math.pi * j / lados for j in range(lados))]
        for i in range(len(pts) - 1):
            fs += [(i * lados + j, i * lados + (j + 1) % lados, (i + 1) * lados + (j + 1) % lados, (i + 1) * lados + j) for j in range(lados)]
        if tampa:
            fs += [tuple(range(lados)), tuple((len(pts) - 1) * lados + j for j in range(lados))]
        comp = [0]
        for p, q in zip(pts, pts[1:]): comp.append(comp[-1] + (q - p).length)
        cordame = k.get('fig') == 'pele' or not callable(cor) and traco.materia(cor) == 'corda'
        def fuv(f, a):  # o veio corre ao longo do tubo; a corda repete a torcida a cada trecho
            i, j = divmod(a, lados)
            if f >= lados * (len(pts) - 1): t = 2 * math.pi * j / lados; return 0.5 + 0.48 * math.cos(t), 0.5 + 0.48 * math.sin(t)
            return (i - f // lados if cordame else comp[i] / comp[-1]), 1 - abs(2 * j / lados - 1)
        total = lados * (len(pts) - 1)
        if A_TINTA and 'fig' not in k: k['fig'] = lambda f: 'tora' if f >= total else None
        eixo = lambda c: min((_no_trecho(c, pts[i], pts[i + 1]) for i in range(len(pts) - 1)), key=lambda q: (c - q).length)
        meio = sum(pts, Vector()) / len(pts)
        self._por(vs, fs, cor, liso=k.pop('liso', lados > 4), fora=lambda c: eixo(c) if (c - eixo(c)).length > 1e-4 else meio, fuv=fuv, **k)

    def torno(self, perfil, cor, lados=10, m=None, **k):
        """Peça torneada em volta de Z. `perfil` é uma lista (raio, altura); `cor` pode ser uma lista por anel."""
        vs, fs, cs = [], [], []
        for r, z in perfil:
            vs += [(r * math.cos(t), r * math.sin(t), z) for t in (2 * math.pi * j / lados for j in range(lados))]
        for i in range(len(perfil) - 1):
            a, b = perfil[i], perfil[i + 1]
            for j in range(lados):
                n = (j + 1) % lados
                q = [i * lados + j, i * lados + n, (i + 1) * lados + n, (i + 1) * lados + j]
                if a[0] < 1e-4: q.pop(1)
                elif b[0] < 1e-4: q.pop(2)
                if perfil[-1][1] < perfil[0][1]: q.reverse()
                fs.append(q)
                cs.append(cor[i % len(cor)] if isinstance(cor, (list, tuple)) else cor)
        if A_TINTA:
            maior = max(r for r, _ in perfil) or 1
            anel = [cs[i * lados] for i in range(len(perfil) - 1)]
            def fig(f):  # aduelas no barril, fiadas na torre e topo de tora no que fecha em cima
                i = f // lados
                mat = traco.materia(anel[i])
                if min(perfil[i][0], perfil[i + 1][0]) < 1e-4: return {'tabua': 'tora'}.get(mat, 'liso')
                alto = math.dist(perfil[i], perfil[i + 1])
                return {'tabua': 'aduela', 'metal': 'metal0', 'nada': 'nada', 'osso': 'osso', 'pele': 'pele', 'bloco': 'alvenaria' if alto > 1.2 else 'faixa'}.get(mat, 'faixa')
            def fuv(f, a):
                i, j = f // lados, a % lados
                t = 2 * math.pi * j / lados
                if fig(f) in ('tora', 'liso'): r = perfil[a // lados][0] / maior * 0.48; return 0.5 + r * math.cos(t), 0.5 + r * math.sin(t)
                u = j / lados + (1 if j == 0 and f % lados == lados - 1 else 0)
                sobe = a // lados > i
                if fig(f) == 'alvenaria': return u, sobe * min(3, max(1, round(math.dist(perfil[i], perfil[i + 1]) / 1.9))) / 3
                igual = anel[i + 1:i + 2] == [anel[i]] if sobe else i > 0 and anel[i - 1] == anel[i]  # só há linha onde a cor muda
                return u, (0.84 if igual else 1) if sobe else (0.16 if igual else 0)
            k.setdefault('fig', fig); k.setdefault('fuv', fuv)
        self._por(vs, fs, lambda i: cs[i], m=m, liso=k.pop('liso', True), **k)

    def grade(self, pts, cor, mat='solido', uv=False, fora=None, rep=None, **k):
        """Superfície de pontos [linha][coluna]. `cor` e `fig` podem ser função(linha, coluna). `rep` repete o quadro, espelhado, em colunas e linhas."""
        n, c = len(pts), len(pts[0])
        fs = [(i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j) for i in range(n - 1) for j in range(c - 1)]
        uvs = [(j / (c - 1), 1 - i / (n - 1)) for i in range(n) for j in range(c)] if uv else None
        tom = (lambda q: cor(q // (c - 1), q % (c - 1))) if callable(cor) else cor
        if callable(k.get('fig')): k['fig'] = lambda q, fig=k['fig']: fig(q // (c - 1), q % (c - 1))
        if A_TINTA and rep:
            vai = lambda x: 1 - abs(x % 2 - 1)
            k['fuv'] = lambda f, a: (vai(a % c * rep[0] / (c - 1)), vai(a // c * rep[1] / (n - 1)))
        if A_TINTA and 'fuv' not in k and (n > 2 or c > 2) and k.get('fig') != 'gelo':
            tabuas = traco.materia(cor(0, 0) if callable(cor) else cor) in ('tabua', 'metal') and 'fig' not in k
            def fuv(f, a):  # madeira: uma tábua por faixa, com o veio no comprido; o resto: o desenho cobre a superfície toda
                (i, j), (l, q) = divmod(a, c), divmod(f, c - 1)
                if not tabuas: return j / (c - 1), 1 - i / (n - 1)
                return (i / (n - 1), j - q) if c == 2 else (j / (c - 1), 1 - (i - l))
            k['fuv'] = fuv
        self._por([p for l in pts for p in l], fs, tom, mat=mat, uvs=uvs, fora=fora, **k)

    def pedra(self, c, t, cor, semente=0, rugas=0.35, detalhe=2, topo=None, corte=None, **k):
        """Rocha: esfera amassada com ruído. `topo` pinta o que olha para cima; `corte` achata a base."""
        if A_TINTA and rugas >= 0.3 and traco.materia(cor) in ('bloco', 'metal') and cor != '#f0b93a' and 'mat' not in k:
            import mata
            claro = [min(1, x / 0.33) for x in rgb(cor)]  # a figura da pedra já é cinza
            return mata.por_pedra(self, semente % 3, c, t, semente * 1.3, min(detalhe, 2), '#' + ''.join(f'{round(255 * (x ** (1 / 2.2))):02x}' for x in claro), None if corte is None else c[2] + corte)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=detalhe, radius=1)
        vs, redor = [], [(0.5 + 0.47 * v.co.x, 0.5 + 0.47 * v.co.z) for v in bm.verts]
        for v in bm.verts:
            p = v.co * (1 + rugas * noise.noise(v.co * 1.3 + Vector((semente * 7.1, 3.3, 0))) + rugas * 0.4 * noise.noise(v.co * 3.1 + Vector((0, semente, 9))))
            q = Vector((p.x * t[0], p.y * t[1], p.z * t[2]))
            if corte is not None: q.z = max(q.z, corte)
            vs.append(q + Vector(c))
        fs = [[v.index for v in f.verts] for f in bm.faces]
        altos = [(vs[f[1]] - vs[f[0]]).cross(vs[f[2]] - vs[f[0]]).normalized().z > 0.55 for f in fs]
        bm.free()
        self._por(vs, fs, (lambda i: topo if altos[i] else cor) if topo else cor, varia=k.pop('varia', 0.1), **{'fig': 'bola' if rugas < 0.2 else 'liso', 'fuv': lambda f, a: redor[a], **k})

    def objeto(self):
        me = bpy.data.meshes.new(self.nome)
        me.from_pydata([v - self.origem for v in self.v], [], self.f)
        usa = sorted(set(self.mat))
        for m in usa: me.materials.append(material(MATERIAIS[m]))
        me.polygons.foreach_set('material_index', [usa.index(m) for m in self.mat])
        me.polygons.foreach_set('use_smooth', self.liso)
        cor = me.color_attributes.new('Cor', 'FLOAT_COLOR', 'CORNER')
        cor.data.foreach_set('color', [x for c, f in zip(self.cor, self.f) for p in (c if isinstance(c, list) else [c] * len(f)) for x in (*p, 1)])
        if any(MATERIAIS[m] in ('vela', 'mata', 'traco') for m in self.mat):
            me.uv_layers.new(name='UV').data.foreach_set('uv', [x for u in self.uv for p in u for x in p])
        if any(any(n) for f in self.luz for n in f): me.normals_split_custom_set([n for f in self.luz for n in f])
        me.validate()
        o = bpy.data.objects.new(self.nome, me)
        o.location = self.origem
        bpy.context.scene.collection.objects.link(o)
        return o


def _quadro(pts, fig, fuv, sorte):
    """Leva uma face ao quadro da matéria dela. Sem `fuv`, o lado comprido segue o veio e a luz do desenho fica para cima."""
    if fuv is None and len(pts) == 4:
        a, b = (pts[1] - pts[0]).length + (pts[2] - pts[3]).length, (pts[2] - pts[1]).length + (pts[3] - pts[0]).length
        fuv = [(0, 0), (1, 0), (1, 1), (0, 1)] if a >= b else [(0, 0), (0, 1), (1, 1), (1, 0)]
        if sum(p.z * (v - 0.5) for p, (_, v) in zip(pts, fuv)) < 0: fuv = [(u, 1 - v) for u, v in fuv]
        prop = max(a, b) / max(1e-6, min(a, b))
        if fig == 'tabua' and prop < 2.4: fig = 'curta'
        if fig == 'metal' and prop < 1.5: fig = 'metal1'
    elif fuv is None:
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        i, j = [(1, 2), (0, 2), (0, 1)][max(range(3), key=lambda e: abs(n[e]))]
        menor, maior = [min(p[e] for p in pts) for e in (i, j)], [max(p[e] for p in pts) for e in (i, j)]
        fuv = [tuple((p[e] - l) / max(1e-6, h - l) for e, l, h in zip((i, j), menor, maior)) for p in pts]
        if fig not in ('tora', 'nada', 'osso', 'gelo'): fig = 'liso'
    if fig == 'metal': fig = 'metal0'
    elif fig in traco.VARIAS: fig = f'{fig}{sorte % traco.VARIAS[fig]}'
    return [traco.uv(fig, *p) for p in fuv]


def _no_trecho(c, a, b):
    d = b - a
    return a + d * max(0, min(1, (c - a).dot(d) / max(d.length_squared, 1e-9)))


def material(nome):
    m = bpy.data.materials.get(nome)
    if m: return m
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    m.use_backface_culling = nome not in ('vela', 'bandeira', 'mata')
    nos = m.node_tree
    b = next(n for n in nos.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Roughness'].default_value = 0.8
    if nome == 'luz':
        b.inputs['Emission Color'].default_value = (1, 0.62, 0.2, 1)
        b.inputs['Emission Strength'].default_value = 1
    a = nos.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'Cor'
    nos.links.new(a.outputs[0], b.inputs['Base Color'])
    if nome in ('mata', 'traco'):  # figura × cor da peça; a da mata é recortada onde é transparente
        fig = nos.nodes.new('ShaderNodeTexImage')
        fig.image = bpy.data.images.load(str(Path(__file__).with_name(f'{nome}.webp')), check_existing=True)
        vezes = nos.nodes.new('ShaderNodeMix')
        vezes.data_type, vezes.blend_type, vezes.inputs[0].default_value = 'RGBA', 'MULTIPLY', 1
        nos.links.new(fig.outputs[0], vezes.inputs[6]); nos.links.new(a.outputs[0], vezes.inputs[7])
        nos.links.new(vezes.outputs[2], b.inputs['Base Color'])
    if nome == 'mata':
        corte = nos.nodes.new('ShaderNodeMath')
        corte.operation, corte.inputs[1].default_value = 'GREATER_THAN', 0.4
        nos.links.new(fig.outputs[1], corte.inputs[0]); nos.links.new(corte.outputs[0], b.inputs['Alpha'])
    return m


def ligar_gpu():
    """Cycles na placa de vídeo; sem ela, cai no processador."""
    cena = bpy.context.scene
    cena.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    for tipo in ('OPTIX', 'CUDA'):
        try:
            p.compute_device_type = tipo
            p.get_devices()
            usa = [d for d in p.devices if d.type == tipo]
            if usa:
                for d in p.devices: d.use = d.type == tipo
                cena.cycles.device = 'GPU'
                print('GPU:', tipo, [d.name for d in usa])
                return
        except TypeError:
            pass
    print('GPU: nenhuma, usando processador')


def sombrear(objs, visiveis=(), alcance=9, piso=0.38, chao=False, amostras=96):
    """Calcula a oclusão ambiente nos vértices e multiplica na cor. `visiveis` fazem sombra, mas não recebem."""
    cena = bpy.context.scene
    todos = list(objs) + list(visiveis)
    for o in bpy.data.objects: o.hide_render = o not in todos
    if chao:
        bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.02))
        chao = bpy.context.object
    cena.world = cena.world or bpy.data.worlds.new('Mundo')
    cena.world.light_settings.distance = alcance
    cena.cycles.samples = amostras
    for o in objs:
        me = o.data
        ao = me.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER')
        me.color_attributes.active_color = ao
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        n = len(me.loops) * 4
        a, c = [0.0] * n, [0.0] * n
        me.color_attributes['AO'].data.foreach_get('color', a)
        me.color_attributes['Cor'].data.foreach_get('color', c)
        minimo = [{'mata': 0.74, 'traco': 0.58}.get(m.name, 0) for m in me.materials]  # a figura já traz a própria sombra
        pisos = [max(piso, minimo[f.material_index]) for f in me.polygons for _ in f.loop_indices]
        for i in range(0, n, 4):
            s = pisos[i // 4] + (1 - pisos[i // 4]) * min(1, a[i] * 1.15)
            c[i] *= s; c[i + 1] *= s; c[i + 2] *= s
        me.color_attributes['Cor'].data.foreach_set('color', c)
        me.color_attributes.remove(me.color_attributes['AO'])
        me.color_attributes.active_color = me.color_attributes['Cor']
    if chao: bpy.data.objects.remove(chao)


def triangulos(objs):
    return sum(len(f.vertices) - 2 for o in objs for f in o.data.polygons)


def arredondar(glb):
    """Arredonda os números para 1/1024: ninguém vê a diferença e o arquivo comprime quase o dobro."""
    tam = int.from_bytes(glb[12:16], 'little')
    j, bin_ = json.loads(glb[20:20 + tam]), bytearray(glb[28 + tam:])
    for a in j['accessors']:
        if a['componentType'] != 5126: continue
        v = j['bufferViews'][a['bufferView']]
        assert 'byteStride' not in v
        ini = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        x = np.frombuffer(bin_, '<f4', a['count'] * {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']], ini)
        x[:] = np.round(x * 1024) / 1024 + 0.0
        for lim in ('min', 'max'):
            if lim in a: a[lim] = [round(n * 1024) / 1024 for n in a[lim]]
    cab = json.dumps(j, separators=(',', ':')).encode()
    cab += b' ' * (-len(cab) % 4)
    corpo = len(cab).to_bytes(4, 'little') + b'JSON' + cab + len(bin_).to_bytes(4, 'little') + b'BIN\0' + bytes(bin_)
    return b'glTF' + (2).to_bytes(4, 'little') + (12 + len(corpo)).to_bytes(4, 'little') + corpo


def exportar(objs, caminho, figuras=True, **mais):
    """Grava caminho.glb.gz. Comprimido aqui porque nem todo servidor comprime .glb; o navegador abre sem biblioteca.
    Sem `figuras`, os materiais saem só com o nome: o jogo põe neles os de figuras.glb.gz, uma vez para todos os arquivos."""
    soltos = []
    if not figuras:
        for m in (bpy.data.materials.get(n) for n in ('mata', 'traco')):
            if not m: continue
            for l in [l for l in m.node_tree.links if l.from_node.type == 'TEX_IMAGE']: soltos.append((m.node_tree, l.from_socket, l.to_socket)); m.node_tree.links.remove(l)
    for o in bpy.data.objects:
        o.hide_render = False
        o.select_set(o in objs)
    bpy.ops.export_scene.gltf(**{**dict(filepath=caminho, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                                        export_vertex_color='ACTIVE', export_image_format='WEBP', export_image_quality=88, export_all_vertex_colors=False, export_animations=False, export_skins=False, export_morph=False), **mais})
    for a, de, para in soltos: a.links.new(de, para)
    glb = Path(caminho)
    Path(caminho + '.gz').write_bytes(gzip.compress(arredondar(glb.read_bytes()), 9, mtime=0))
    glb.unlink()
