"""Esqueleto e animações comuns aos 16 piratas do Maré de Saque.

As malhas vêm de scripts/modelos/gerados, que prende cada personagem a estes ossos e grava estas animações.
Os personagens olham para -Y (no glTF, +Z) e pisam na origem; a esquerda deles é +X.
"""
import math

from mathutils import Matrix, Vector

T = 2 * math.pi
OSSOS = ['raiz', 'quadril', 'tronco', 'cabeca'] + [f'{o}_{l}' for l in 'ed' for o in ('braco', 'antebraco', 'coxa', 'canela')]

# ── animações ───────────────────────────────────────────────────────
# Cada uma devolve, para t de 0 a 1, {osso: (x, y, z)} em radianos nos eixos do mundo, e 'sobe'/'anda' para o quadril.
# Em X, positivo curva para a frente o que aponta para cima e leva para trás o que pende.
def _bracos(e=(0, 0, 0), d=(0, 0, 0), ce=0.0, cd=0.0):
    return {'braco_e': e, 'braco_d': d, 'antebraco_e': (ce, 0, 0), 'antebraco_d': (cd, 0, 0)}


def parado(t):
    a = math.sin(T * t)
    return {'tronco': (0.02 * a, 0, 0.03 * math.sin(T * t + 1)), 'cabeca': (-0.02 * a, 0, 0.05 * math.sin(T * t + 0.5)), 'sobe': -0.004 * (1 + a),
            **_bracos((0.04 * a, -0.05 - 0.03 * a, 0), (0.04 * a, 0.05 + 0.03 * a, 0), -0.15, -0.15)}


def andar(t):
    a, c = math.sin(T * t), math.cos(T * t)
    return {'coxa_e': (-0.6 * a, 0, 0), 'coxa_d': (0.6 * a, 0, 0), 'canela_e': (0.5 * max(0, c) + 0.1, 0, 0), 'canela_d': (0.5 * max(0, -c) + 0.1, 0, 0),
            'tronco': (0.06, 0, 0.12 * a), 'cabeca': (-0.03, 0, -0.08 * a), 'quadril': (0, 0.05 * a, -0.08 * a), 'sobe': 0.018 * abs(c) - 0.012,
            **_bracos((0.55 * a, -0.08, 0), (-0.55 * a, 0.08, 0), -0.35 - 0.2 * a, -0.35 + 0.2 * a)}


def pular(t):
    k = min(1, t / 0.25) if t < 0.25 else 0 if t < 0.8 else (1 - (t - 0.8) / 0.2) * 0.8 if t > 0.88 else (t - 0.8) / 0.08 * 0.8  # agacha, voa, amortece
    ar = math.sin(math.pi * (t - 0.25) / 0.55) if 0.25 < t < 0.8 else 0
    sobe = 0.3 * ar - 0.07 * k
    return {'coxa_e': (-0.7 * k - 0.25 * ar, 0, 0), 'coxa_d': (-0.7 * k - 0.25 * ar, 0, 0), 'canela_e': (1.3 * k + 0.5 * ar, 0, 0), 'canela_d': (1.3 * k + 0.5 * ar, 0, 0),
            'tronco': (0.25 * k - 0.1 * ar, 0, 0), 'cabeca': (-0.15 * k, 0, 0), 'sobe': sobe,
            **_bracos((0.5 * k - 2.4 * ar, -0.2 - 0.3 * ar, 0), (0.5 * k - 2.4 * ar, 0.2 + 0.3 * ar, 0), -0.3, -0.3)}


def lutar(t):
    g = math.sin(T * t)  # arma o braço direito e desce o golpe
    corte = max(0, math.sin(T * t - 0.6)) ** 2
    return {'tronco': (0.12 + 0.1 * corte, 0, 0.35 * g), 'cabeca': (-0.05, 0, -0.25 * g), 'quadril': (0, 0, 0.12 * g), 'sobe': -0.02 - 0.015 * corte,
            'coxa_e': (-0.45, -0.12, 0), 'coxa_d': (0.3, 0.12, 0), 'canela_e': (0.45, 0, 0), 'canela_d': (0.2, 0, 0),
            **_bracos((-0.5, -0.5, 0), (-1.5 - 0.9 * g, 0.25, 0), -0.9, -0.5 + 0.4 * g)}


def comemorar(t):
    a = abs(math.sin(T * t))
    b = math.sin(2 * T * t)
    return {'sobe': 0.07 * a - 0.01, 'tronco': (-0.08, 0, 0.1 * b), 'cabeca': (-0.18, 0, 0.12 * b), 'coxa_e': (-0.25 * a, -0.08, 0), 'coxa_d': (-0.25 * a, 0.08, 0),
            'canela_e': (0.5 * a, 0, 0), 'canela_d': (0.5 * a, 0, 0), **_bracos((0, -2.55 + 0.25 * b, 0), (0, 2.55 + 0.25 * b, 0), -0.25 - 0.3 * a, -0.25 - 0.3 * a)}


def cavar(t):
    a = math.sin(T * t)  # enfia a pá e joga a areia para o lado
    joga = max(0, -a)
    return {'tronco': (0.55 + 0.25 * a, 0, 0.45 * joga), 'cabeca': (-0.25, 0, 0.2 * joga), 'sobe': -0.03 - 0.02 * a,
            'coxa_e': (-0.5, -0.15, 0), 'coxa_d': (0.1, 0.15, 0), 'canela_e': (0.6, 0, 0), 'canela_d': (0.35, 0, 0),
            **_bracos((-0.5 - 0.5 * a, -0.15, 0), (-0.7 - 0.5 * a, 0.1, 0), -0.7, -0.5)}


def cair(t):
    k = min(1, t / 0.55) ** 2  # tomba de costas e quica
    quique = math.sin(math.pi * min(1, max(0, (t - 0.55) / 0.25))) * 0.12
    return {'raiz': (-(T / 4) * k + quique, 0, 0), 'anda': -0.11 * k - 0.2 * quique, 'cabeca': (0.25 * k - 2 * quique, 0, 0),
            'coxa_e': (-0.5 * k - 2 * quique, -0.2 * k, 0), 'coxa_d': (-0.3 * k - 2 * quique, 0.25 * k, 0), 'canela_e': (0.4 * k, 0, 0), 'canela_d': (0.2 * k, 0, 0),
            **_bracos((-0.6 * k, -1.2 * k, 0), (-0.4 * k, 1.3 * k, 0), -0.3 * k, -0.5 * k)}


# nome → (função, segundos, em laço)
ANIMACOES = {'parado': (parado, 2.0, True), 'andar': (andar, 0.8, True), 'pular': (pular, 1.0, False), 'lutar': (lutar, 0.9, True),
             'comemorar': (comemorar, 1.2, True), 'cavar': (cavar, 1.5, True), 'cair': (cair, 1.5, False)}
QPS = 24


def posar(arm, pose):
    """Aplica ao esqueleto uma pose dada nos eixos do mundo."""
    for nome in OSSOS:
        osso = arm.pose.bones[nome]
        rep = arm.data.bones[nome].matrix_local.to_3x3()
        x, y, z = pose.get(nome, (0, 0, 0))
        giro = Matrix.Rotation(z, 3, 'Z') @ Matrix.Rotation(y, 3, 'Y') @ Matrix.Rotation(x, 3, 'X')
        osso.rotation_mode = 'QUATERNION'
        osso.rotation_quaternion = (rep.inverted() @ giro @ rep).to_quaternion()
        if nome == 'quadril': osso.location = rep.inverted() @ Vector((0, pose.get('anda', 0), pose.get('sobe', 0)))


def animar(arm):
    """Grava as animações como faixas do esqueleto, uma por nome."""
    import bpy
    arm.animation_data_create()
    for nome, (f, dura, laco) in ANIMACOES.items():
        acao = bpy.data.actions.new(nome)
        arm.animation_data.action = acao
        n = round(dura * QPS)
        for q in range(0, n + 1, 2):
            posar(arm, f((q / n) % 1 if laco else q / n))
            for o in arm.pose.bones:
                o.keyframe_insert('rotation_quaternion', frame=q)
                if o.name == 'quadril': o.keyframe_insert('location', frame=q)
        faixa = arm.animation_data.nla_tracks.new()
        faixa.name = nome
        faixa.strips.new(nome, 0, acao)
        arm.animation_data.action = None
    posar(arm, {})
