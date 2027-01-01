"""Gera public/modelos/*.glb.gz no Blender 5, sem janela:

  blender --background --factory-startup --python scripts/modelos/gerar.py -- [navio] [navio-mapa] [ilhas] [pecas] [--ver PASTA]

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
pedidos = [a for a in args if a in ('navio', 'navio-mapa', 'ilhas', 'pecas')] or ['navio', 'navio-mapa', 'ilhas', 'pecas']


def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    malha.ligar_gpu()


def foto(objs, nome, olho, alvo, campo, cores=None, tam=(1100, 900)):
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
    fundo.inputs[0].default_value, fundo.inputs[1].default_value = (0.2, 0.42, 0.55, 1), 0.9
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


def colecao(nome):
    """ilhas e pecas: várias miniaturas no mesmo arquivo, cada uma com a base na origem."""
    import pecas as p
    limpar()
    grupos = [[m.objeto() for m in g] for g in (p.ILHAS if nome == 'ilhas' else p.PECAS)()]
    for g in grupos: malha.sombrear(g, alcance=8 if nome == 'ilhas' else 4, chao=True)
    objs = [o for g in grupos for o in g]
    malha.exportar(objs, str(RAIZ / f'public/modelos/{nome}.glb'))
    relatar(nome, objs)
    if ver:
        colunas = 5
        passo = 42 if nome == 'ilhas' else 15
        for i, g in enumerate(grupos):
            for o in g: o.location += Vector((i % colunas * passo, -(i // colunas) * passo * 1.25, 0))
        linhas = math.ceil(len(grupos) / colunas)
        c = Vector(((colunas - 1) * passo / 2, -(linhas - 1) * passo * 0.625, 4))
        foto(objs, nome, c + Vector((-40, -230, 240)), c, passo * colunas * 1.08, {'bandeira': '#e0483e'}, (1500, 1100))


for nome in pedidos:
    navio(nome, nome == 'navio') if nome.startswith('navio') else colecao(nome)
