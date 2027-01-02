"""Prepara para a mesa um navio gerado a partir de figura: separa casco e mastros, reduz, copia a pintura e acrescenta canhões, avarias e a cor do dono.

  blender -b --factory-startup -P barco.py -- bruto.glb 03_brigue saida/03_brigue.glb 12000 1024

Os cortes de cada navio estão em navios.json, em medidas da foto de lado do modelo bruto: u de 0 a 1 da esquerda para a direita, v de 0 (quilha) a 1 (topo).
  vira        a proa da foto está à esquerda
  borda       contorno de cima do casco: o que está acima dele é mastreação
  grande      região do mastro grande: [u0, u1] na altura 0,3 e no topo; o resto da mastreação só aparece com 2 mastros
  baixa       altura (ou linha) em que o mastro grande é cortado quando não há mastro comprado
  pau         u do mastro na altura desse corte e no topo, para as bandeiras
  flamulas    caixas [u0, u1, v0, v1] das bandeiras da figura, trocadas por uma na cor do dono
  friso       trecho [u0, u1] do friso do dono; friso_linha é o contorno dele, se não servir o da borda
  tampas      portinholas da figura [[u...], v]: o canhão pintado some e fica a tampa fechada, para só contar o canhão comprado
  rebaixa     caixas [u0, u1, v]: o que passa de v é achatado (canhões de convés da figura)
  canhoes     [u, u] e altura v dos canhões comprados
  metal       cores do cano, dos anéis e da boca; `tampa` é a cor das portinholas
  gemeo       [u, v, escala]: segundo mastro copiado do primeiro, para navio de um mastro só
Nós e medidas iguais aos de navio-mapa: proa em +X, linha d'água em 0, mastreacao_0/1/2, bandeira_N_0, canhoes_1/2, dano_1/2.
"""
import gzip
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

AQUI = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(AQUI.parent)]
import navio as galeao  # noqa: E402
from malha import Malha  # noqa: E402

ent, nome, sai, tris, lado = sys.argv[sys.argv.index('--') + 1:][:5]
J = json.loads((AQUI / 'navios.json').read_text(encoding='utf-8'))[nome]
if J.get('vira'):  # dali em diante u vai da popa à proa
    vira = lambda pts: [[1 - u, v] for u, v in reversed(pts)]
    for k in ('borda', 'friso_linha'):
        if k in J: J[k] = vira(J[k])
    if isinstance(J['baixa'], list): J['baixa'] = vira(J['baixa'])
    J['grande'] = [[1 - q[1], 1 - q[0]] for q in J['grande']]
    J['flamulas'] = [[1 - q[1], 1 - q[0], *q[2:]] for q in J['flamulas']]
    J['rebaixa'] = [[1 - q[1], 1 - q[0], q[2]] for q in J.get('rebaixa', [])]
    J['friso'] = [1 - u for u in reversed(J['friso'])]
    for k in ('tampas', 'canhoes'): J[k][0] = [1 - u for u in J[k][0]]
    J['pau'] = [1 - u for u in J['pau']]
COMPRIDO, CALADO = J.get('comprido', 36.6), J.get('calado', 3.2)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=ent)
cena = bpy.context.scene


def junta(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    return bpy.context.view_layer.objects.active


alta = junta([o for o in bpy.data.objects if o.type == 'MESH'])
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if J.get('vira'): alta.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
vs = alta.data.vertices
lo, hi = (Vector(f(v.co[i] for v in vs) for i in range(3)) for f in (min, max))
K = COMPRIDO / (hi.x - lo.x)
ALTO = (hi.z - lo.z) * K
POPA = -15.5
for v in vs: v.co = Vector(((v.co.x - lo.x) * K + POPA, (v.co.y - (lo.y + hi.y) / 2) * K, (v.co.z - lo.z) * K - CALADO))
alta.data.update()
U = lambda x: (x - POPA) / COMPRIDO
V = lambda z: (z + CALADO) / ALTO
X = lambda u: POPA + u * COMPRIDO
Z = lambda v: v * ALTO - CALADO


def linha(pts, u):
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if u <= b: return p + (q - p) * max(0, (u - a) / (b - a))
    return pts[-1][1]


# ------------------------------------------------------------------ a figura só mostra um bordo: o casco do outro é o espelho dele, para os dois saírem nítidos
LADO = 1 if J.get('vira') else -1
fundo = [v.co.y for v in vs if V(v.co.z) < 0.15]
eixo = (min(fundo) + max(fundo)) / 2
for v in vs: v.co.y -= eixo
bm = bmesh.new(); bm.from_mesh(alta.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
casca = lambda: [f for f in bm.faces if (lambda c: V(c.z) < linha(J['borda'], U(c.x)))(f.calc_center_median())]
fs = casca()
bmesh.ops.bisect_plane(bm, geom=list({*fs, *(e for f in fs for e in f.edges), *(v for f in fs for v in f.verts)}), plane_co=(0, 0, 0), plane_no=(0, 1, 0))
bmesh.ops.delete(bm, geom=[f for f in casca() if f.calc_center_median().y * LADO < 0], context='FACES')
novo = bmesh.ops.duplicate(bm, geom=casca())['geom']
for v in novo:
    if isinstance(v, bmesh.types.BMVert): v.co.y *= -1
bmesh.ops.reverse_faces(bm, faces=[f for f in novo if isinstance(f, bmesh.types.BMFace)])
bm.to_mesh(alta.data); bm.free(); alta.data.update()
vs = alta.data.vertices

# ------------------------------------------------------------------ some com os canhões da figura
import numpy as np  # noqa: E402
xyz = np.array([v.co[:] for v in vs])
uu, vv = (xyz[:, 0] - POPA) / COMPRIDO, (xyz[:, 2] + CALADO) / ALTO
for u in J['tampas'][0]:
    for s in (-1, 1):
        dx, dz = xyz[:, 0] - X(u), xyz[:, 2] - Z(J['tampas'][1])
        d, y = np.maximum(abs(dx), abs(dz)), xyz[:, 1] * s
        anel = (d > 1.25) & (d < 1.9)
        if not (anel & (y > 0)).any(): continue
        anel &= y > np.median(y[anel & (y > 0)]) * 0.8
        M = lambda q: np.c_[np.ones(q.sum()), dx[q], dz[q]]
        c, *_ = np.linalg.lstsq(M(anel), y[anel], rcond=None)
        q = d <= 1.25
        plano = M(q) @ c
        xyz[q, 1] = np.where(y[q] > plano - 1.4, plano, y[q]) * s
for a, b, v in J.get('rebaixa', []):
    q = (uu > a) & (uu < b) & (vv > v) & (vv < v + 0.07)
    xyz[q, 2] = Z(v)
vs.foreach_set('co', xyz.ravel()); alta.data.update()


# ------------------------------------------------------------------ partes: 0 casco, 1 mastro grande embaixo, 2 em cima, 3 os outros mastros, 4 bandeira da figura
BAIXA = lambda u: linha(J['baixa'], u) if isinstance(J['baixa'], list) else J['baixa']


def parte(c):
    u, v = U(c.x), V(c.z)
    if any(a < u < b and d < v < e for a, b, d, e in J['flamulas']): return 4
    if v < linha(J['borda'], u): return 0
    k = (v - 0.3) / 0.7
    (b0, b1), (t0, t1) = J['grande']
    if b0 + (t0 - b0) * k < u < b1 + (t1 - b1) * k: return 1 if v < BAIXA(u) else 2
    return 3


baixa = alta.copy(); baixa.data = alta.data.copy(); cena.collection.objects.link(baixa)
bm = bmesh.new(); bm.from_mesh(baixa.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.01)
id_ = bm.faces.layers.int.new('parte')
for f in bm.faces: f[id_] = parte(f.calc_center_median())
partes = []
for p in range(4):
    b = bm.copy(); lay = b.faces.layers.int['parte']
    bmesh.ops.delete(b, geom=[f for f in b.faces if f[lay] != p], context='FACES')
    visto, lixo = set(), []  # pedacinhos soltos do corte saem
    for v in list(b.verts):
        if v in visto: continue
        ilha, pilha = [], [v]; visto.add(v)
        while pilha:
            x = pilha.pop(); ilha.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in visto: visto.add(y); pilha.append(y)
        if len(ilha) < 60: lixo += ilha
    bmesh.ops.delete(b, geom=lixo, context='VERTS')
    me = bpy.data.meshes.new(f'p{p}'); b.to_mesh(me); b.free()
    o = bpy.data.objects.new(f'p{p}', me); cena.collection.objects.link(o)
    partes.append(o)
bm.free(); bpy.data.objects.remove(baixa)
total = sum(len(o.data.polygons) for o in partes)
VELAME = 0.5 if int(tris) > 8000 else 0.65  # na versão leve as velas finas precisam de mais triângulos para não desmanchar
img = bpy.data.images.new('pintura_figura', int(lado), int(lado))
mats = []
for o in partes:
    casco = o.name == 'p0'
    bpy.context.view_layer.objects.active = o
    if o.data.polygons:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, int(tris) * (1 - VELAME if casco else VELAME * len(o.data.polygons) / max(1, total - len(partes[0].data.polygons))) / len(o.data.polygons))
        bpy.ops.object.modifier_apply(modifier='d')
    m = bpy.data.materials.new(o.name); m.use_nodes = True
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; m.node_tree.nodes.active = t
    o.data.materials.clear(); o.data.materials.append(m)
    mats.append(o.name)
tudo = junta([o for o in partes])
while tudo.data.uv_layers: tudo.data.uv_layers.remove(tudo.data.uv_layers[0])
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.003)
bpy.ops.object.mode_set(mode='OBJECT')
tudo.data.polygons.foreach_set('use_smooth', [True] * len(tudo.data.polygons))

cena.render.engine = 'CYCLES'; cena.cycles.samples = 4
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'OPTIX'
cena.cycles.device = 'GPU'
bpy.ops.object.select_all(action='DESELECT')
alta.select_set(True); tudo.select_set(True); bpy.context.view_layer.objects.active = tudo
bk = cena.render.bake
bk.use_selected_to_active, bk.cage_extrusion, bk.max_ray_distance, bk.margin = True, *((0.35, 0.7) if int(tris) > 8000 else (0.6, 1.3)), 5
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
img.pack()


def pintado(nome_):
    m = bpy.data.materials.new(nome_); m.use_nodes = True
    n, b = m.node_tree.nodes, m.node_tree.nodes['Principled BSDF']
    t = n.new('ShaderNodeTexImage'); t.image = img
    m.node_tree.links.new(t.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = 0.85, 0
    m.use_backface_culling = True
    return m


figura, velame = pintado('figura'), pintado('velame')  # a mesma pintura; `velame` é próprio para a cena poder deixar as velas translúcidas
bpy.ops.object.select_all(action='DESELECT'); tudo.select_set(True); bpy.context.view_layer.objects.active = tudo
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
P = {}
for o in list(bpy.context.selected_objects):
    k = o.data.materials[0].name
    o.data.materials.clear(); o.data.materials.append(figura if k == 'p0' else velame)
    P[k] = o
casco = P['p0']; casco.name = casco.data.name = 'casco'

# ------------------------------------------------------------------ nós da mesa
arv = BVHTree.FromPolygons([v.co.copy() for v in alta.data.vertices], [tuple(p.vertices) for p in alta.data.polygons])


def costado(x, z, s):
    """Ponto do casco visto de fora, do lado `s`."""
    q = arv.ray_cast(Vector((x, s * 40, z)), Vector((0, -s, 0)))[0]
    return q or Vector((x, s * 4, z))


def vazio(nome_, p=(0, 0, 0)):
    o = bpy.data.objects.new(nome_, None); o.location = p; cena.collection.objects.link(o); return o


fica = [casco]
mastro = lambda o, pai: (lambda c: (cena.collection.objects.link(c), setattr(c, 'parent', pai), fica.append(c)))(bpy.data.objects.new(f'{pai.name}_{o.name}', o.data))
for k, quais in enumerate((('p1',), ('p1', 'p2'), ('p1', 'p2', 'p3'))):  # as malhas são as mesmas nos três: não pesam três vezes
    g = vazio(f'mastreacao_{k}'); fica.append(g)
    for q in quais:
        if q in P: mastro(P[q], g)
if J.get('gemeo'):
    u, v, k = J['gemeo']
    g = bpy.data.objects['mastreacao_2']
    muda = Matrix.Translation((X(u), 0, Z(v))) @ Matrix.Scale(k, 4) @ Matrix.Translation((-X(J['pau'][0]), 0, -Z(linha(J['borda'], J['pau'][0]))))
    for o in [o for o in fica if o.parent == g and o.data in (P['p1'].data, P['p2'].data)]:
        c = bpy.data.objects.new(o.name + '_gemeo', o.data); cena.collection.objects.link(c); c.parent = g; c.matrix_local = muda; fica.append(c)
ANTES = len(fica)
for k in range(3):
    x, z = X(J['pau'][1 if k else 0]), Z(1) if k else Z(BAIXA(J['pau'][0])) + 4.6
    fica.append(galeao.bandeira(f'bandeira_{k}_0', x, z, 1, (7.2, 4.4)).objeto())
m = Malha('pau')  # haste da bandeira do navio sem mastro comprado
m.tubo([(X(J['pau'][0]), 0, Z(BAIXA(J['pau'][0])) - 2.5), (X(J['pau'][0]), 0, Z(BAIXA(J['pau'][0])) + 4.9)], [0.3, 0.18], J['tampa'], lados=6)
o = m.objeto(); o.parent = bpy.data.objects['mastreacao_0']; fica.append(o)

CANO, ANEL, BOCA = J.get('metal', ('#2b3138', '#e9b23c', '#08090b'))
cu, cv = J['canhoes']


def quadro(m, p, s, l, a, cor, fundo):
    m.caixa((p.x, p.y - s * 0.1, p.z), (l, 0.9, a), cor)
    m.caixa((p.x, p.y + s * 0.05, p.z), (l - 0.55, 0.9, a - 0.55), fundo)


m = Malha('tampas')
for u in J['tampas'][0]:
    for s in (-1, 1): quadro(m, costado(X(u), Z(J['tampas'][1]), s), s, 1.9, 1.7, J['tampa'], J.get('tampa_meio', J['tampa']))
if m.v: fica.append(m.objeto())
for n in (1, 2):
    m = Malha(f'canhoes_{n}')
    for u in cu[:n]:
        for s in (-1, 1):
            p = costado(X(u), Z(cv), s)
            if J.get('no_conves'):  # reparo de madeira apoiado na borda
                m.caixa((p.x, p.y - s * 1.1, p.z - 0.5), (2.0, 3.0, 1.1), J['tampa'])
                p = p + Vector((0, 0, 0.7))
            else:
                quadro(m, p, s, 2.7, 2.5, J['tampa'], '#120b07')
                m.caixa((p.x, p.y + s * 1.0, p.z + 1.75), (2.5, 1.9, 0.26), J.get('tampa_meio', J['tampa']), giro=(s * 0.35, 0, 0))
            m.torno([(0, 0), (0.62, 0), (0.58, 1.2), (0.7, 1.25), (0.7, 1.55), (0.5, 1.6), (0.46, 2.7), (0.68, 2.8), (0.68, 3.2), (0.42, 3.2), (0.38, 2.7), (0, 2.7)],
                    [CANO, CANO, ANEL, ANEL, ANEL, CANO, CANO, ANEL, ANEL, BOCA, BOCA], lados=10,
                    m=Matrix.Translation((p.x, p.y - s * 0.5, p.z)) @ Matrix.Rotation(-s * math.pi / 2, 4, 'X') @ Matrix.Scale(1.3, 4))
    fica.append(m.objeto())
livre = [u for u in (0.12, 0.2, 0.28, 0.5, 0.58, 0.66, 0.72) if min(abs(u - c) for c in cu) > 0.06]
for n in (1, 2):  # rombos perto da linha d'água, sem cobrir os canhões: um por bordo, depois três
    m = Malha(f'dano_{n}', semente=n)
    for s in (-1, 1):
        for i, u in enumerate((livre[len(livre) // 2],) if n == 1 else (livre[0], livre[len(livre) // 2], livre[-1])):
            p = costado(X(u), 1.5 + 0.5 * (i % 2), s)
            m.caixa(p, (2.8, 0.5, 2.0), '#0d0805', giro=(0, 0.3, 0))
            for k in range(7):
                w = k * 2 * math.pi / 7 + 0.4
                m.caixa(p + Vector((math.cos(w) * 1.55, s * 0.3, math.sin(w) * 1.1)), (1.8, 0.24, 0.42), J.get('lasca', galeao.TABUA)[k % 2], giro=(s * 0.35, w + 0.7, s * 0.25), chanfro=0.5)
    fica.append(m.objeto())
# friso na cor do dono, acompanhando a borda
m = Malha('friso')
u0, u1 = J['friso']
for s in (-1, 1):
    us = [u0 + (u1 - u0) * i / 24 for i in range(25)]
    zs = [Z(linha(J.get('friso_linha', J['borda']), u) - 0.035) for u in us]
    fora = [max(costado(X(u), z + dz, s).y * s for dz in (-0.35, 0, 0.35)) for u, z in zip(us, zs)]
    fora = [max(fora[max(0, i - 1):i + 2]) for i in range(25)]  # passa por cima de janelas e frestas em vez de entrar nelas
    pts = [Vector((X(u), s * (y + 0.05), z)) for u, z, y in zip(us, zs, fora)]
    m.tubo(pts, 0.34, galeao.TINTA, lados=5, liso=True, mat='pintura')
fica.append(m.objeto())


def chao(u, folga=1.0):
    """Altura do convés em u: o mais comum entre os pontos perto do meio do navio."""
    zs = [arv.ray_cast(Vector((X(u + du), y, Z(linha(J['borda'], u)) + folga)), Vector((0, 0, -1)))[0] for du in (-0.03, 0, 0.03) for y in (-2.2, -1.2, 1.2, 2.2)]
    zs = sorted(p.z for p in zs if p)
    return zs[len(zs) // 2]


# pontos para a cena: onde se pisa, por onde se pula e de onde sai o tiro (b = bombordo, +Y; e = estibordo)
uc = J.get('conves', sum(cu) / 2)
piso = chao(uc)
fica.append(vazio('conves', (X(uc), 0, piso)))
fica.append(vazio('tombadilho', (X(0.12), 0, chao(0.12))))
for lado_, s in (('b', 1), ('e', -1)):
    p = costado(X(uc), Z(linha(J.get('friso_linha', J['borda']), uc) - 0.03), s)
    fica.append(vazio(f'amurada_{lado_}', (p.x, p.y, Z(linha(J['borda'], uc)))))
    for n, u in enumerate(cu, 1):
        p = costado(X(u), Z(cv), s)
        fica.append(vazio(f'boca_{lado_}{n}', (p.x, p.y + s * 3.7, p.z + (0.7 if J.get('no_conves') else 0))))
larg = max(abs(v.co.y) for v in casco.data.vertices)
for k, q in {'popa': (POPA - 1, 0, 0), 'bombordo': (X(0.45), larg + 2, 1.9), 'estibordo': (X(0.45), -larg - 2, 1.9)}.items(): fica.append(vazio(k, q))

faces = {k: len(o.data.polygons) for k, o in P.items()}
for o in list(bpy.data.objects):
    if o not in fica: bpy.data.objects.remove(o)
print('NAVIO', nome, 'TRIS', sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons if not o.name.startswith(('mastreacao_0', 'mastreacao_1'))),
      'CONVES', round(piso, 2), 'LARG', round(larg, 2), 'ALTO', round(ALTO, 1), faces)
bpy.ops.export_scene.gltf(filepath=sai, export_format='GLB', export_image_format='WEBP', export_image_quality=80, export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
Path(sai + '.gz').write_bytes(gzip.compress(Path(sai).read_bytes(), 9))
print('ARQ', nome, Path(sai + '.gz').stat().st_size)
