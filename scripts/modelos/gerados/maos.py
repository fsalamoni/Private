"""Calcula os ângulos que levam a mão de cada pirata à cintura, à testa, ao queixo etc. e grava maos.json.

  blender -b --factory-startup -P scripts/modelos/gerados/maos.py

Lê os modelos prontos de public/modelos/personagens. Rode de novo se o corpo de alguma figura mudar, antes de armar.py.
"""
import gzip
import json
import tempfile
from pathlib import Path

import bpy
import numpy as np

AQUI = Path(__file__).resolve().parent
J = json.loads((AQUI / 'juntas.json').read_text(encoding='utf-8'))


def giro(x, y, z):
    (cx, cy, cz), (sx, sy, sz) = np.cos((x, y, z)), np.sin((x, y, z))
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])


def resolve(ombro, cotovelo, mao, alvo, cot, s, rng):
    """Busca os cinco ângulos: a mão no alvo, o cotovelo perto de `cot`, giros pequenos."""
    def custo(a):
        r1 = giro(*a[:3])
        c = ombro + r1 @ (cotovelo - ombro)
        m = c + r1 @ giro(a[3], 0, a[4]) @ (mao - cotovelo)
        return 40 * np.sum((m - alvo) ** 2) + 3 * np.sum((c - cot) ** 2) + 0.004 * np.sum(a ** 2)
    melhor = None
    for _ in range(12):
        a = np.array([rng.uniform(-2, 0.3), -s * rng.uniform(-0.5, 1), rng.uniform(-0.8, 0.8), rng.uniform(-2, 0), rng.uniform(-0.8, 0.8)])
        v, passo = custo(a), 0.5
        while passo > 0.004:
            tentativas = a + rng.normal(0, passo, (40, 5))
            tentativas[:, 3] = np.clip(tentativas[:, 3], -2.3, 0.05)
            vs = [custo(t) for t in tentativas]
            i = int(np.argmin(vs))
            if vs[i] < v: a, v = tentativas[i], vs[i]
            else: passo *= 0.6
        if melhor is None or v < melhor[0]: melhor = (v, a)
    a = melhor[1]
    r1 = giro(*a[:3])
    erro = np.linalg.norm(ombro + r1 @ (cotovelo - ombro) + r1 @ giro(a[3], 0, a[4]) @ (mao - cotovelo) - alvo)
    return a, erro


saida = {}
for glb in sorted((AQUI.parents[2] / 'public/modelos/personagens').glob('*.glb.gz')):
    if '.leve.' in glb.name: continue
    nome = glb.name[:-7]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with tempfile.TemporaryDirectory() as d:
        (Path(d) / 'p.glb').write_bytes(gzip.decompress(glb.read_bytes()))
        bpy.ops.import_scene.gltf(filepath=str(Path(d) / 'p.glb'))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    o = next(o for o in bpy.data.objects if o.type == 'MESH' and len(o.vertex_groups) > 5)
    osso = lambda n: np.array(arm.data.bones[n].head_local)
    v = np.array([x.co for x in o.data.vertices])
    donos = np.array([max(x.groups, key=lambda g: g.weight).group if x.groups else -1 for x in o.data.vertices])
    grupo = {g.name: g.index for g in o.vertex_groups}
    tronco = v[np.isin(donos, [grupo[n] for n in ('tronco', 'quadril', 'cabeca')])]
    pz, qz = J[nome]['pescoco'], J[nome]['quadril']
    def frente(x, z):  # onde o corpo termina, visto de frente, naquele ponto
        p = tronco[(abs(tronco[:, 0] - x) < 0.05) & (abs(tronco[:, 2] - z) < 0.05)]
        return p[:, 1].min() if len(p) else -0.1
    def lado(z):
        p = tronco[abs(tronco[:, 2] - z) < 0.04]
        return np.quantile(abs(p[:, 0]), 0.95)
    rng = np.random.default_rng(1)
    d = {}
    for l, s in (('e', 1), ('d', -1)):
        om, co = osso(f'braco_{l}'), osso(f'antebraco_{l}')
        braco = v[donos == grupo[f'antebraco_{l}']]
        longe = np.linalg.norm(braco - co, axis=1)
        mao = braco[longe > np.quantile(longe, 0.7)].mean(0)
        for lugar, alvo, cot in (
            ('cintura', (s * (lado(qz + 0.1) + 0.01), -0.03, qz + 0.1), (s * 0.36, 0.08, qz + 0.2)),
            ('testa', (s * 0.1, frente(s * 0.1, pz + 0.17) - 0.03, pz + 0.17), (s * 0.36, -0.15, pz + 0.02)),
            ('queixo', (s * 0.04, frente(s * 0.04, pz - 0.01) - 0.035, pz - 0.01), (s * 0.25, -0.12, pz - 0.2)),
            ('barriga', (s * 0.08, frente(s * 0.08, qz + 0.14) - 0.035, qz + 0.14), (s * 0.3, 0.0, qz + 0.16)),
            ('peito', (s * 0.07, frente(s * 0.07, pz - 0.12) - 0.035, pz - 0.12), (s * 0.3, -0.06, pz - 0.18)),
            ('muque', (s * 0.27, -0.08, pz + 0.12), (s * 0.36, -0.03, pz - 0.05)),
        ):
            a, erro = resolve(om, co, mao, np.array(alvo), np.array(cot), s, rng)
            if erro > 0.06: print('LONGE', nome, lugar, l, round(float(erro), 3))
            a = [round(float(x), 2) for x in a]
            d[f'{lugar}_{l}'] = [a[:3], [a[3], 0, a[4]]]
    saida[nome[:2]] = d
(AQUI / 'maos.json').write_text('{\n' + ',\n'.join(f'"{k}": {json.dumps(d)}' for k, d in saida.items()) + '\n}\n', encoding='utf-8')
print('GRAVADO', len(saida))
