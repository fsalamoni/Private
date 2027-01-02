# Prende um personagem reduzido (.blend de reduzir.py) ao esqueleto comum, grava as animações e exporta as duas versões.
# Uso: blender -b --factory-startup -P armar.py -- scripts/modelos entrada.blend saida/NN_nome juntas.json [prefixo_das_fotos_de_pose]
import bpy, sys, json, math, gzip, shutil
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]
sys.path.insert(0, a[0])
import personagens as P
import os
J0 = json.load(open(a[3]))[os.path.basename(a[2])]
J = dict(J0)  # só as alturas: pescoco, quadril, joelho; e pe (afastamento dos pés). O resto sai delas.
J = {'pe': 0.11, 'y': 0.0, **J}
pz, qz, y0 = J['pescoco'], J['quadril'], J['y']
J = {'ombro': [0.17, y0, pz - 0.03], 'cotovelo': [0.24, y0, pz - 0.14], 'mao': [0.17, y0 - 0.04, pz - 0.2], **J,
     'pescoco': [0, y0, pz], 'quadril': [J['pe'] * 0.7, y0, qz], 'joelho': [J['pe'] * 0.9, y0, J['joelho']], 'pe': [J['pe'], y0, 0.03]}
_ = ''  #  # ombro, cotovelo, mao (lado esquerdo do personagem, +X; 'ombro_d' etc. para o direito se for diferente), quadril, joelho, pe, pescoco, cabeca
bpy.ops.wm.open_mainfile(filepath=a[1])
o = bpy.data.objects['personagem']
if 'ombro' not in J0:  # figura de braços abertos: acha ombro e mão na própria malha, de cada lado
    for l, s_ in (('e', 1), ('d', -1)):
        lado = [v.co for v in o.data.vertices if v.co.x * s_ > 0]
        fora = max(p.x * s_ for p in lado)
        ponta = [p for p in lado if p.x * s_ > fora - 0.05 and p.z < pz]
        mao = sum(ponta, Vector()) / len(ponta)
        ox = max(p.x * s_ for p in lado if pz - 0.09 < p.z < pz - 0.03) - 0.05
        ombro = Vector((ox * s_, mao.y * 0.3, pz - 0.05))
        J[f'ombro_{l}'], J[f'mao_{l}'], J[f'cotovelo_{l}'] = list(ombro), list(mao), list((ombro + mao) / 2 + Vector((0, 0.01, 0)))
        print('BRACO', l, [round(x, 2) for x in (*ombro, *mao)])
    J.setdefault('braco_k', 1.0); J.setdefault('braco_raio', 0.07)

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
solto = set()
if J.get('solta'):  # separa os braços do corpo: corta onde a mão e o antebraço encostam e tampa os dois lados
    import bmesh
    def ao_longo(p, s): return (p - j('ombro', s)).dot((j('cotovelo', s) - j('ombro', s)).normalized())
    def no_braco(p):
        s = 1 if p.x > 0 else -1
        fim = j('mao', s) + (j('mao', s) - j('cotovelo', s)) * 0.5
        return min(dist(p, j('ombro', s), j('cotovelo', s)), dist(p, j('cotovelo', s), fim)) < rb and ao_longo(p, s) > 0.02
    bm = bmesh.new(); bm.from_mesh(o.data)
    uv = bm.loops.layers.uv.active
    dentro = {v for v in bm.verts if no_braco(v.co)}
    corta = [f for f in bm.faces if 0 < sum(v in dentro for v in f.verts) < len(f.verts)
             and ao_longo(f.calc_center_median(), 1 if f.calc_center_median().x > 0 else -1) > J.get('solta_de', 0.09)]
    bmesh.ops.delete(bm, geom=corta, context='FACES')
    cor = {v: v.link_loops[0][uv].uv.copy() for v in bm.verts if v.link_loops}
    velhas = set(bm.faces)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    novas = [f for f in bm.faces if f not in velhas]
    for f in novas:
        for l in f.loops: l[uv].uv = cor.get(l.vert, (0.5, 0.5))
    bmesh.ops.triangulate(bm, faces=novas)
    bm.normal_update()
    solto = {v.index for v in bm.verts if no_braco(v.co)}
    print('SOLTA', len(corta), 'faces cortadas,', len(novas), 'tampas,', len(solto), 'vértices nos braços')
    bm.to_mesh(o.data); bm.free()
nobraco = {1: set(), -1: set()}
if 'ombro' not in J0:  # braços abertos: parte do lado de fora do braço e cresce pela malha até a face de dentro, sem passar para o tronco
    viz = {}
    for e in o.data.edges:
        a_, b_ = e.vertices
        viz.setdefault(a_, []).append(b_); viz.setdefault(b_, []).append(a_)
    for s_ in (1, -1):
        om, ma = j('ombro', s_), j('mao', s_)
        def fora(p):  # quanto o ponto está para fora do eixo do braço
            return (p.x - (om.x + (ma.x - om.x) * min(1, max(0, (om.z - p.z) / (om.z - ma.z))))) * s_
        def cabe(p, folga): return fora(p) > folga and p.x * s_ > om.x * s_ - J.get('braco_x', 0.02) and (p - om).dot((ma - om).normalized()) > -0.03 and dist(p, om, ma + (ma - om) * 0.4) < J.get('braco_gordo', 0.12) and p.z < pesc.z
        co = [v.co for v in o.data.vertices]
        pilha = [i for i, p in enumerate(co) if p.x * s_ > 0 and cabe(p, -0.02)]
        dentro = set(pilha)
        while pilha:
            for n_ in viz.get(pilha.pop(), ()):
                if n_ not in dentro and cabe(co[n_], J.get('braco_dentro', -0.11)): dentro.add(n_); pilha.append(n_)
        nobraco[s_] = dentro
        # onde o gerador colou o braço ao tronco longe do ombro, corta a ponte em vez de esticá-la
        import bmesh
        bm = bmesh.new(); bm.from_mesh(o.data)
        ponte = [f for f in bm.faces if 0 < sum(v.index in dentro for v in f.verts) < len(f.verts)
                 and min((v.co - om).dot((ma - om).normalized()) for v in f.verts) > J.get('ponte', 0.1)]
        bmesh.ops.delete(bm, geom=ponte, context='FACES_ONLY')
        bm.to_mesh(o.data); bm.free()
        print('PONTE', len(ponte))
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
        if 'ombro' not in J0: k, corte = float(v.index in nobraco[s]) * rampa((p - j('ombro', s)).dot((j('mao', s) - j('ombro', s)).normalized()), -0.03, 0.05), 1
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
# Peças à parte (sabre, colher, arara, macaco): formas simples pintadas num canto da mesma textura e presas a um osso.
pecas, EXTRA, NOMES = None, 0, list(ossos)
if J.get('item') or J.get('bicho'):
    import bmesh, numpy as np
    K = 0.9
    img = bpy.data.images['pintura']; L = img.size[0]; M = int(L * K)
    peq = img.copy(); peq.scale(M, M)
    px = np.zeros((L, L, 4), 'f'); px[..., 3] = 1
    g = np.empty(M * M * 4, 'f'); peq.pixels.foreach_get(g); px[:M, :M] = g.reshape(M, M, 4)
    ACO, OURO, MADEIRA, COURO, VERMELHO, AMARELO, AZUL, PRETO, BRANCO, PELE = range(10)
    for i, c in enumerate(('#cfd8dd', '#d2a23a', '#8a5a2b', '#3a2415', '#d8332a', '#f2c230', '#2b6fc2', '#1d1d1d', '#f2efe6', '#e0b48c')):
        px[M:, i * (L // 10):(i + 1) * (L // 10), :3] = [(int(c[k:k + 2], 16) / 255) ** 2.2 for k in (1, 3, 5)]
    img.pixels.foreach_set(px.ravel()); img.pack(); bpy.data.images.remove(peq)
    uvs = o.data.uv_layers[0]
    for l in uvs.data: l.uv = l.uv * K
    def malha_nova():
        global bm, uv, pesos
        bm = bmesh.new(); uv = bm.loops.layers.uv.new(uvs.name); pesos = bm.verts.layers.int.new('osso')
    def fecha(nome):
        global EXTRA
        bm.normal_update()
        me = bpy.data.meshes.new(nome); bm.to_mesh(me); bm.free()
        me.materials.append(o.data.materials[0])
        for pol in me.polygons: pol.use_smooth = True
        EXTRA += sum(len(p.vertices) - 2 for p in me.polygons)
        return me
    OSSO = [0]  # índice em ossos do osso que leva o que for desenhado a seguir
    def pinta(faces, cor):
        for f in faces:
            for l in f.loops: l[uv].uv = ((cor + 0.5) / 10, (1 + K) / 2)
            for v in f.verts: v[pesos] = OSSO[0]
    def fita(pontos, cor):  # pontos: (posição, meia altura em Z, meia espessura em X)
        aneis = [[bm.verts.new(Vector(p) + Vector(d)) for d in ((0, 0, w), (t, 0, 0), (0, 0, -w), (-t, 0, 0))] for p, w, t in pontos]
        pinta([bm.faces.new((r0[k], r0[(k + 1) % 4], r1[(k + 1) % 4], r1[k])) for r0, r1 in zip(aneis, aneis[1:]) for k in range(4)] + [bm.faces.new(aneis[0][::-1]), bm.faces.new(aneis[-1])], cor)
    def tubo(pontos, r, cor):  # caminho qualquer, seção quadrada
        pontos = [Vector(p) for p in pontos]; aneis = []
        for i, p in enumerate(pontos):
            d = (pontos[min(i + 1, len(pontos) - 1)] - pontos[max(i - 1, 0)]).normalized()
            n = d.cross(Vector((1, 0, 0))); n = n.normalized() if n.length > 0.01 else Vector((0, 1, 0)); m = d.cross(n)
            aneis.append([bm.verts.new(p + v * r) for v in (n, m, -n, -m)])
        pinta([bm.faces.new((r0[k], r0[(k + 1) % 4], r1[(k + 1) % 4], r1[k])) for r0, r1 in zip(aneis, aneis[1:]) for k in range(4)] + [bm.faces.new(aneis[0][::-1]), bm.faces.new(aneis[-1])], cor)
    def bola(c, e, cor):
        e = (e, e, e) if isinstance(e, (int, float)) else e
        vs = bmesh.ops.create_uvsphere(bm, u_segments=7, v_segments=5, radius=1, matrix=Matrix.Translation(c) @ Matrix.Diagonal((*e, 1)))['verts']
        pinta({f for v in vs for f in v.link_faces}, cor)
    if J.get('item'):
        malha_nova(); h = j('mao', -1)
        def de(y, z=0.0): return (h.x, h.y - y, h.z + z)
        if J['item'] == 'sabre':
            fita([(de(-0.05), 0.014, 0.014), (de(0.045), 0.014, 0.014)], COURO)
            fita([(de(0.045), 0.05, 0.02), (de(0.06), 0.05, 0.02)], OURO)
            fita([(de(0.06), 0.036, 0.011), (de(0.17, 0.012), 0.04, 0.011), (de(0.28, 0.04), 0.039, 0.009), (de(0.36, 0.08), 0.024, 0.006), (de(0.4, 0.105), 0.005, 0.003)], ACO)  # larga para não sumir de longe
        else:
            fita([(de(-0.05), 0.011, 0.011), (de(0.16, 0.02), 0.011, 0.011), (de(0.19, 0.025), 0.035, 0.012), (de(0.24, 0.035), 0.045, 0.014), (de(0.29, 0.045), 0.03, 0.01)], MADEIRA)
        # O que vai na mão é um objeto à parte, `acessorio`, filho do osso antebraco_d, para a cena poder escondê-lo (ao cavar, por exemplo).
        ac = bpy.data.objects.new('acessorio', fecha('acessorio')); bpy.context.scene.collection.objects.link(ac)
        ac.data.attributes.remove(ac.data.attributes['osso'])
        ac.parent, ac.parent_type, ac.parent_bone = arm, 'BONE', 'antebraco_d'
        bpy.context.view_layer.update(); ac.matrix_world = Matrix.Identity(4)
    if J.get('bicho'):  # pousado no ombro esquerdo, olhando para a frente (-Y); fica na malha do corpo, preso ao tronco
        malha_nova(); OSSO[0] = NOMES.index('tronco'); om = j('ombro', 1)
        topo = max((v.co.z for v in o.data.vertices if abs(v.co.x - om.x) < 0.03 and abs(v.co.y - om.y) < 0.05 and v.co.z < om.z + 0.12), default=om.z)
        B = Vector((om.x + J.get('bicho_x', 0.0), om.y, topo - 0.008))
        def em(x, y, z): return B + Vector((x, y, z))
        if J['bicho'] == 'arara':
            bola(em(0, 0.005, 0.07), (0.04, 0.045, 0.062), VERMELHO)
            bola(em(0, -0.012, 0.145), 0.038, VERMELHO)
            for l in (-1, 1):
                bola(em(l * 0.024, -0.03, 0.15), (0.012, 0.016, 0.018), BRANCO)
                bola(em(l * 0.032, -0.038, 0.153), 0.006, PRETO)
                bola(em(l * 0.038, 0.012, 0.085), (0.012, 0.036, 0.04), AMARELO)
                bola(em(l * 0.04, 0.03, 0.055), (0.012, 0.034, 0.042), AZUL)
                tubo([em(l * 0.015, -0.01, 0.02), em(l * 0.015, -0.025, 0.0)], 0.007, PRETO)
            bola(em(0, -0.048, 0.14), (0.015, 0.024, 0.02), PRETO)
            bola(em(0, -0.06, 0.124), (0.009, 0.012, 0.016), PRETO)
            fita([(em(0, 0.03, 0.04), 0.012, 0.03), (em(0, 0.075, -0.04), 0.008, 0.024)], VERMELHO)
            fita([(em(0, 0.075, -0.04), 0.008, 0.022), (em(0, 0.11, -0.13), 0.004, 0.008)], AZUL)
        else:  # macaco
            bola(em(0, 0.005, 0.06), (0.042, 0.04, 0.058), MADEIRA)
            bola(em(0, -0.008, 0.148), 0.042, MADEIRA)
            bola(em(0, -0.03, 0.14), (0.03, 0.022, 0.03), PELE)
            bola(em(0, 0.0, 0.185), (0.03, 0.03, 0.012), VERMELHO)  # gorro
            for l in (-1, 1):
                bola(em(l * 0.044, 0.0, 0.155), (0.01, 0.016, 0.018), PELE)
                bola(em(l * 0.013, -0.048, 0.152), 0.006, PRETO)
                tubo([em(l * 0.036, -0.005, 0.095), em(l * 0.05, -0.03, 0.055), em(l * 0.04, -0.045, 0.02)], 0.011, MADEIRA)
                tubo([em(l * 0.03, 0.0, 0.03), em(l * 0.04, -0.045, 0.02), em(l * 0.04, -0.05, 0.0)], 0.013, MADEIRA)
            tubo([em(0, 0.035, 0.02), em(0, 0.08, 0.0), em(0, 0.11, 0.05), em(0, 0.1, 0.11), em(0, 0.075, 0.12)], 0.008, MADEIRA)
        pecas = fecha('pecas')

def reduz(alvo):  # corta o corpo para que corpo e peças somem `alvo` triângulos
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if tris + EXTRA <= alvo: return
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = (alvo - EXTRA) / tris
    bpy.ops.object.modifier_move_to_index(modifier='d', index=0)
    bpy.ops.object.modifier_apply(modifier='d')
def junta():
    if not pecas: return
    me = pecas.copy(); it = bpy.data.objects.new('pecas', me); bpy.context.scene.collection.objects.link(it)
    camada = me.attributes['osso'].data
    for i in {x.value for x in camada}: it.vertex_groups.new(name=NOMES[i]).add([k for k, x in enumerate(camada) if x.value == i], 1, 'REPLACE')
    me.attributes.remove(me.attributes['osso'])
    bpy.ops.object.select_all(action='DESELECT'); it.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()
reduz(12000)
so_corpo = o.data.copy()
junta()
o.parent = arm
o.modifiers.new('esqueleto', 'ARMATURE').object = arm

# braco_k diminui o giro dos braços; só serve a figuras de braços colados ao corpo (as atuais usam 1).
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
o.data = so_corpo
reduz(int(J.get('leve', 2500)))
junta()
for im in bpy.data.images:
    if im.size[0] > 512: im.scale(512, 512)
exportar(a[2] + '.leve.glb')
