# Prende um personagem reduzido (.blend de reduzir.py) ao esqueleto comum, grava as animações e exporta as duas versões.
# Uso: blender -b --factory-startup -P armar.py -- scripts/modelos entrada.blend saida/NN_nome juntas.json [prefixo_das_fotos_de_pose]
import bpy, sys, json, math, gzip, shutil
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
sys.path.insert(0, a[0])
import personagens as P
import os
J = json.load(open(a[3]))[os.path.basename(a[2])]  # só as alturas: pescoco, quadril, joelho; e pe (afastamento dos pés). O resto sai delas.
J = {'pe': 0.11, 'y': 0.0, **J}
pz, qz, y0 = J['pescoco'], J['quadril'], J['y']
J = {'ombro': [0.17, y0, pz - 0.03], 'cotovelo': [0.24, y0, pz - 0.14], 'mao': [0.17, y0 - 0.04, pz - 0.2], **J,
     'pescoco': [0, y0, pz], 'quadril': [J['pe'] * 0.7, y0, qz], 'joelho': [J['pe'] * 0.9, y0, J['joelho']], 'pe': [J['pe'], y0, 0.03]}
#  # ombro, cotovelo, mao (lado esquerdo do personagem, +X; 'ombro_d' etc. para o direito se for diferente), quadril, joelho, pe, pescoco, cabeca
bpy.ops.wm.open_mainfile(filepath=a[1])
o = bpy.data.objects['personagem']

def j(nome, s):
    p = J.get(f'{nome}_{"e" if s > 0 else "d"}') or [J[nome][0] * s, *J[nome][1:]]
    return Vector(p)
bacia, pesc = Vector((0, J.get('y', 0), J['quadril'][2])), Vector(J['pescoco'])
meio = (bacia + pesc) / 2
ossos = {'raiz': (Vector((0, 0, 0)), Vector((0, 0, 0.1)), None), 'quadril': (bacia, meio, 'raiz'), 'tronco': (meio, pesc, 'quadril'), 'cabeca': (pesc, pesc + Vector((0, 0, 0.3)), 'tronco')}
for l, s in (('e', 1), ('d', -1)):
    ossos |= {f'braco_{l}': (j('ombro', s), j('cotovelo', s), 'tronco'), f'antebraco_{l}': (j('cotovelo', s), j('mao', s), f'braco_{l}'),
              f'coxa_{l}': (j('quadril', s), j('joelho', s), 'quadril'), f'canela_{l}': (j('joelho', s), j('pe', s), f'coxa_{l}')}
arm = bpy.data.objects.new('esqueleto', bpy.data.armatures.new('esqueleto'))
bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for n, (ini, fim, pai) in ossos.items():
    b = arm.data.edit_bones.new(n); b.head, b.tail = ini, fim
    if pai: b.parent = arm.data.edit_bones[pai]
bpy.ops.object.mode_set(mode='OBJECT')

def rampa(x, a0, a1): return min(1, max(0, (x - a0) / (a1 - a0)))
def dist(p, a0, a1):
    d = a1 - a0; t = min(1, max(0, (p - a0).dot(d) / d.length_squared))
    return (p - a0 - d * t).length
centro = pesc + Vector((0, 0, J.get('cabeca_alt', 0.17)))
rc, rb = J.get('cabeca_raio', 0.24), J.get('braco_raio', 0.075)
for n in ossos: o.vertex_groups.new(name=n)
for v in o.data.vertices:
    p = v.co
    w = {}
    cab = max(rampa(p.z, pesc.z - 0.01, pesc.z + 0.04), 1 - rampa((p - centro).length, rc - 0.03, rc + 0.02))
    resto = 1 - cab
    w['cabeca'] = cab
    for l, s in (('e', 1), ('d', -1)):  # braços: só o que está colado ao osso
        if p.x * s < 0: continue
        du, df = dist(p, j('ombro', s), j('cotovelo', s)), dist(p, j('cotovelo', s), j('mao', s) + (j('mao', s) - j('cotovelo', s)) * 0.4)
        k = 1 - rampa(min(du, df), rb * 0.75, rb * 1.25)
        corte = rampa(abs(p.x), abs(j('ombro', s).x) - 0.05, abs(j('ombro', s).x) + 0.01) if J.get('braco_fora', True) else 1
        k *= corte * resto
        if k > 0:
            f = rampa(df - du, 0.02, -0.02)  # 1 no antebraço
            w[f'braco_{l}'], w[f'antebraco_{l}'] = k * (1 - f), k * f
            resto -= k
    perna = 1 - rampa(p.z, bacia.z - 0.05, bacia.z + 0.03)
    for l, s in (('e', 1), ('d', -1)):
        lado = rampa(p.x * s, -0.015, 0.015)
        bx = rampa(j('joelho', s).z - p.z, -0.03, 0.03)
        w[f'coxa_{l}'], w[f'canela_{l}'] = resto * perna * lado * (1 - bx), resto * perna * lado * bx
    corpo = resto * (1 - perna)
    t = rampa(p.z, meio.z - 0.05, meio.z + 0.05)
    w['quadril'], w['tronco'] = corpo * (1 - t), corpo * t
    top = sorted(w.items(), key=lambda x: -x[1])[:4]
    soma = sum(x for _, x in top)
    for n, x in top:
        if x > 0.01: o.vertex_groups[n].add([v.index], x / soma, 'REPLACE')
o.parent = arm
o.modifiers.new('esqueleto', 'ARMATURE').object = arm

# Os braços nascem colados ao corpo (mãos na cintura, objetos na mão), então giram pouco; o corpo inteiro faz o gesto.
def contido(f, nome):
    def g(t):
        pose = f(t)
        for n in list(pose):
            if 'braco' in n: pose[n] = tuple(x * J.get('braco_k', 0.18) for x in pose[n])
        if nome == 'lutar':  # bote para a frente e volta
            bote = max(0, math.sin(2 * math.pi * t - 0.6)) ** 2
            pose['anda'] = -0.16 * bote
            pose['raiz'] = (0.3 * bote, 0, 0)
        if nome == 'comemorar': pose['sobe'] = pose.get('sobe', 0) * 2.2
        return pose
    return g
P.ANIMACOES = {n: (contido(f, n), d, l) for n, (f, d, l) in P.ANIMACOES.items()}
for n, (f, _, _) in P.ANIMACOES.items(): setattr(P, n, f)

if len(a) > 4:  # fotos das poses para conferir
    cena = bpy.context.scene
    cena.render.engine = 'BLENDER_EEVEE'
    cena.world = bpy.data.worlds.new('w'); cena.world.use_nodes = True
    cena.world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.75, 0.75, 1)
    sol = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sol.data.energy = 3; cena.collection.objects.link(sol)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cena.collection.objects.link(cam); cena.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.7
    cam.location = (-1.5, -3.2, 1.0); alvo = Vector((0, 0, 0.55))
    cam.rotation_euler = (alvo - cam.location).to_track_quat('-Z', 'Y').to_euler(); sol.rotation_euler = cam.rotation_euler
    cena.render.resolution_x, cena.render.resolution_y = 420, 520
    cena.view_settings.view_transform = 'Standard'
    for k, (an, t) in enumerate((('parado', 0.25), ('andar', 0.25), ('lutar', 0.3), ('comemorar', 0.25), ('cavar', 0.25), ('pular', 0.5), ('cair', 1.0))):
        P.posar(arm, getattr(P, an)(t))
        cena.render.filepath = f'{a[4]}{k}.png'
        bpy.ops.render.render(write_still=True)
    P.posar(arm, {})

P.animar(arm)
def exportar(caminho):
    bpy.ops.export_scene.gltf(filepath=caminho, export_format='GLB', export_image_format='WEBP', export_image_quality=75, export_yup=True, export_tangents=False,
                              export_skins=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True, export_def_bones=False)
    with open(caminho, 'rb') as f, gzip.open(caminho + '.gz', 'wb', 9) as g: shutil.copyfileobj(f, g)
    print('ARQ', caminho, len(open(caminho + '.gz', 'rb').read()) // 1024, 'KB', sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris')
exportar(a[2] + '.glb')
leve = int(J.get('leve', 2500))
bpy.context.view_layer.objects.active = o
m = o.modifiers.new('d', 'DECIMATE'); m.ratio = leve / sum(len(p.vertices) - 2 for p in o.data.polygons)
bpy.ops.object.modifier_move_to_index(modifier='d', index=0)
bpy.ops.object.modifier_apply(modifier='d')
for im in bpy.data.images:
    if im.size[0] > 512: im.scale(512, 512)
exportar(a[2] + '.leve.glb')
