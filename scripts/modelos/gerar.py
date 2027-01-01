"""Gera public/modelos/*.glb.gz no Blender 5, sem janela:

  blender --background --factory-startup --python scripts/modelos/gerar.py -- [navio] [navio-mapa] [ilhas] [pecas] [cenario] [personagens] [--ver PASTA] [--so 01,02]

Sem nome, gera todos. --ver também salva uma foto de cada um. Tudo é modelado por este código; não há arquivo de terceiros.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
import malha  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ver = Path(args[args.index('--ver') + 1]) if '--ver' in args else None
TODOS = ['navio', 'navio-mapa', 'ilhas', 'pecas', 'cenario', 'personagens']
pedidos = [a for a in args if a in TODOS] or TODOS
so = args[args.index('--so') + 1].split(',') if '--so' in args else None  # só estes personagens
fino = 2 if '--fino' in args else 1


def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    malha.ligar_gpu()


def foto(objs, nome, olho, alvo, campo, cores=None, tam=(1100, 900), ceu=(0.2, 0.42, 0.55, 1)):
    cena = bpy.context.scene
    for o in bpy.data.objects: o.hide_render = o not in objs
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type, cam.data.ortho_scale, cam.data.clip_end = 'ORTHO', campo, 2000
    cam.location = olho
    cam.rotation_euler = (Vector(alvo) - Vector(olho)).to_track_quat('-Z', 'Y').to_euler()
    sol = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN'))
    sol.data.energy, sol.rotation_euler = 3.2, (0.75, 0.2, -0.5)
    for o in (cam, sol): cena.collection.objects.link(o)
    cena.camera = cam
    cena.world = cena.world or bpy.data.worlds.new('Mundo')
    cena.world.use_nodes = True
    fundo = next(n for n in cena.world.node_tree.nodes if n.type == 'BACKGROUND')
    fundo.inputs[0].default_value, fundo.inputs[1].default_value = ceu, 0.9
    cena.view_settings.view_transform = 'Standard'
    cena.render.resolution_x, cena.render.resolution_y = tam
    cena.cycles.samples, cena.cycles.use_denoising = 48, True
    for m, c in (cores or {}).items():  # na cena do jogo quem pinta é o three.js
        if m not in bpy.data.materials: continue
        a = bpy.data.materials[m].node_tree
        b = next(n for n in a.nodes if n.type == 'BSDF_PRINCIPLED')
        for l in list(b.inputs['Base Color'].links): a.links.remove(l)
        b.inputs['Base Color'].default_value = (*malha.rgb(c), 1)
    cena.render.filepath = str(ver / f'{nome}.png')
    bpy.ops.render.render(write_still=True)
    for o in (cam, sol): bpy.data.objects.remove(o)


def navio(nome, fino):
    import navio as n
    limpar()
    casa, conj, resto = n.montar(fino)
    casco = casa[0].objeto()
    fixos = [m.objeto() for m in resto]
    mastros = [(m.objeto(), [b.objeto() for b in bs]) for m, bs in conj]
    malha.sombrear([casco], alcance=7)
    for o in fixos: malha.sombrear([o], [casco], alcance=5)
    for m, _ in mastros: malha.sombrear([m], [casco], alcance=7, piso=0.55)
    marcos = [n.vazio(k, p) for k, p in n.MARCOS.items()]
    todos = [casco, *fixos, *[m for m, _ in mastros], *[b for _, bs in mastros for b in bs]]
    malha.exportar(todos + marcos, str(RAIZ / f'public/modelos/{nome}.glb'))
    relatar(nome, [casco, mastros[2][0], *mastros[2][1], fixos[1], fixos[3]])
    if ver:
        cores = {'pintura': '#e0483e', 'bandeira': '#e0483e'}
        m2 = [casco, mastros[2][0], *mastros[2][1], fixos[1]]
        foto(m2, f'{nome}-proa', (70, -75, 45), (1, 0, 12), 46, cores)
        foto(m2, f'{nome}-popa', (-80, -50, 38), (0, 0, 12), 46, cores)
        foto([casco, mastros[1][0], *mastros[1][1], fixos[0], fixos[2]], f'{nome}-1', (20, -80, 62), (1, 0, 11), 46, cores)
        foto([casco, mastros[0][0], *mastros[0][1], fixos[3]], f'{nome}-0', (20, -80, 62), (1, 0, 9), 42, cores)


def relatar(nome, visiveis):
    kb = (RAIZ / f'public/modelos/{nome}.glb.gz').stat().st_size / 1024
    print(f'MODELO {nome}: {kb:.0f} KB, {malha.triangulos(visiveis)} triângulos visíveis ao mesmo tempo')


# arquivo → (alcance da sombra, passo entre as miniaturas na foto)
COLECOES = {'ilhas': (8, 42), 'pecas': (4, 15), 'cenario': (7, 100)}


def colecao(nome):
    """Várias miniaturas no mesmo arquivo, cada uma com a base na origem."""
    import cenario
    import pecas
    limpar()
    alcance, passo = COLECOES[nome]
    grupos = [[m.objeto() for m in g] for g in {'ilhas': pecas.ILHAS, 'pecas': pecas.PECAS, 'cenario': cenario.CENARIO}[nome]()]
    for g in grupos: malha.sombrear(g, alcance=alcance, chao=True)
    if nome == 'cenario':  # aqui a parte móvel é filha da peça e vem junto na cópia
        for g in grupos:
            for o in g[1:]: o.parent = g[0]
    objs = [o for g in grupos for o in g]
    malha.exportar(objs, str(RAIZ / f'public/modelos/{nome}.glb'))
    relatar(nome, objs)
    for g in grupos: print('  ', g[0].name, malha.triangulos(g))
    if not ver: return
    if nome == 'cenario':
        for g in grupos: retrato(g)
        folha(grupos[:10], 'cenario-grandes', 5, 100)
        folha(grupos[10:], 'cenario-pequenos', 5, 26)
    else:
        folha(grupos, nome, 5, passo)


def retrato(g):
    cantos = [g[0].matrix_world @ v.co for v in g[0].data.vertices]
    a, b = (Vector([f(c[i] for c in cantos) for i in range(3)]) for f in (min, max))
    c = (a + b) / 2
    foto(g, g[0].name, c + Vector((-60, -200, 200)), c, (b - a).length * 0.95, tam=(700, 600))


def folha(grupos, nome, colunas, passo):
    objs = [o for g in grupos for o in g]
    for i, g in enumerate(grupos):
        for o in g:
            if not o.parent: o.location += Vector((i % colunas * passo, -(i // colunas) * passo * 1.25, 0))
    linhas = math.ceil(len(grupos) / colunas)
    c = Vector(((colunas - 1) * passo / 2, -(linhas - 1) * passo * 0.625, 4))
    bpy.context.view_layer.update()
    foto(objs, nome, c + Vector((-40, -230, 240)) * (passo / 42), c, passo * colunas * 1.08, {'bandeira': '#e0483e'}, (1500, 1100))


def personagens():
    import personagens as p
    for e in p.FICHAS:
        if so and e['nome'][:2] not in so: continue
        limpar()
        o, arm = p.armar(p.montar(e, fino), e.get('alt', 1.0))
        if '--sem-ao' not in args: malha.sombrear([o], alcance=0.25, piso=0.45, chao=True)
        print(f"PERSONAGEM {e['nome']}: {malha.triangulos([o])} triângulos")
        if ver:
            foto([o], e['nome'], (-1.1, -3.6, 1.35), (0, 0, 0.55), 1.35, tam=(700, 800), ceu=(0.75, 0.75, 0.75, 1))
            foto([o], e['nome'] + '-lado', (3.2, -1.6, 1.0), (0, 0, 0.55), 1.35, tam=(700, 800), ceu=(0.75, 0.75, 0.75, 1))
            for k, (an, t) in enumerate((('andar', 0.25), ('lutar', 0.3), ('comemorar', 0.25), ('cavar', 0.25), ('pular', 0.5), ('cair', 1.0))) if '--poses' in args else ():
                p.posar(arm, getattr(p, an)(t))
                foto([o], f"{e['nome']}-pose{k}", (-1.6, -3.4, 1.35), (0, 0, 0.5), 1.5, tam=(600, 700), ceu=(0.75, 0.75, 0.75, 1))
            p.posar(arm, {})
        if fino == 1:
            p.animar(arm)
            destino = RAIZ / 'public/modelos/personagens'
            destino.mkdir(exist_ok=True)
            malha.exportar([o, arm], str(destino / f"{e['nome']}.glb"), export_skins=True, export_animations=True, export_animation_mode='NLA_TRACKS',
                           export_force_sampling=True, export_optimize_animation_size=True, export_def_bones=False)
            print(f"  {(destino / (e['nome'] + '.glb.gz')).stat().st_size / 1024:.0f} KB")


for nome in pedidos:
    if nome == 'personagens':
        personagens()
        continue
    navio(nome, 2 if nome == 'navio' else 1) if nome.startswith('navio') else colecao(nome)
