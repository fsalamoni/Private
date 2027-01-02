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


# Poses-chave: cada animação de gesto é uma lista de (instante, pose, jeito de chegar). 'bate' acelera até o fim (golpe, queda),
# 'solta' freia (subida, recuo) e 'suave' faz os dois. O que a pose não cita fica em zero.
_JEITOS = {'suave': lambda k: k * k * (3 - 2 * k), 'bate': lambda k: k ** 2.6, 'solta': lambda k: 1 - (1 - k) ** 2.6, 'reto': lambda k: k}


def _mistura(a, b, k):
    nomes = set(a) | set(b)
    zero = lambda n: 0.0 if n in ('sobe', 'anda') else (0.0, 0.0, 0.0)
    out = {}
    for n in nomes:
        x, y = a.get(n, zero(n)), b.get(n, zero(n))
        out[n] = x + (y - x) * k if n in ('sobe', 'anda') else tuple(p + (q - p) * k for p, q in zip(x, y))
    return out


def _chaves(t, chaves):
    for (t0, p0, _), (t1, p1, jeito) in zip(chaves, chaves[1:]):
        if t <= t1: return _mistura(p0, p1, _JEITOS[jeito]((t - t0) / (t1 - t0)))
    return dict(chaves[-1][1])


def _pernas(e=0.0, d=0.0, je=0.0, jd=0.0, abre=0.1):
    return {'coxa_e': (e, -abre, 0), 'coxa_d': (d, abre, 0), 'canela_e': (je, 0, 0), 'canela_d': (jd, 0, 0)}


def parado(t):
    r = math.sin(2 * T * t)  # respira duas vezes enquanto troca o peso de perna e olha em volta
    p = math.sin(T * t)
    olha = math.sin(T * t + 0.6) * 0.16 + 0.07 * math.sin(2 * T * t)
    return {'quadril': (0, 0.045 * p, 0.03 * p), 'tronco': (0.025 * r, -0.05 * p, -0.03 * p), 'cabeca': (-0.03 * r, 0.02 * p, olha), 'sobe': -0.005 * (1 + r) - 0.006 * abs(p),
            **_pernas(0.03 * p, -0.03 * p, 0.06 * max(0, p), 0.06 * max(0, -p), 0.06),
            **_bracos((0.05 * r, -0.06 - 0.03 * r, 0), (0.05 * r + 0.04 * p, 0.06 + 0.03 * r, 0), -0.2 - 0.05 * r, -0.2 - 0.05 * r)}


def andar(t):
    a, c = math.sin(T * t), math.cos(T * t)  # passo gingado: o quadril rola, os ombros respondem e os antebraços chegam atrasados
    atras = math.sin(T * t - 0.7)
    return {'coxa_e': (-0.62 * a, -0.04, 0), 'coxa_d': (0.62 * a, 0.04, 0), 'canela_e': (0.8 * max(0, c) ** 1.5 + 0.1, 0, 0), 'canela_d': (0.8 * max(0, -c) ** 1.5 + 0.1, 0, 0),
            'quadril': (0, 0.07 * a, -0.13 * a), 'tronco': (0.08, -0.06 * a, 0.2 * a), 'cabeca': (-0.05, 0.02 * a, -0.1 * a), 'sobe': 0.022 * abs(c) - 0.018,
            **_bracos((0.6 * a, -0.1, 0), (-0.6 * a, 0.1, 0), -0.4 - 0.3 * atras, -0.4 + 0.3 * atras)}


def pular(t):
    cima = _bracos((-2.7, -0.3, 0), (-2.7, 0.3, 0), -0.2, -0.2)
    return _chaves(t, [
        (0.0, {}, 'suave'),
        (0.2, {'sobe': -0.09, 'tronco': (0.38, 0, 0), 'cabeca': (-0.2, 0, 0), **_pernas(-0.85, -0.85, 1.55, 1.55), **_bracos((0.75, -0.15, 0), (0.75, 0.15, 0), -0.3, -0.3)}, 'suave'),
        (0.29, {'sobe': 0.07, 'tronco': (-0.08, 0, 0), **_pernas(0.1, 0.1, 0.05, 0.05), **_bracos((-2.0, -0.2, 0), (-2.0, 0.2, 0), -0.4, -0.4)}, 'bate'),
        (0.5, {'sobe': 0.33, 'tronco': (-0.12, 0, 0), 'cabeca': (-0.15, 0, 0), **_pernas(-0.65, -0.45, 1.1, 0.9), **cima}, 'solta'),
        (0.72, {'sobe': 0.07, 'tronco': (0.05, 0, 0), **_pernas(-0.2, -0.2, 0.2, 0.2), **_bracos((-0.6, -1.1, 0), (-0.6, 1.1, 0), -0.3, -0.3)}, 'bate'),
        (0.8, {'sobe': -0.1, 'tronco': (0.42, 0, 0), 'cabeca': (-0.25, 0, 0), **_pernas(-0.9, -0.9, 1.6, 1.6, 0.16), **_bracos((-0.5, -0.6, 0), (-0.5, 0.6, 0), -0.6, -0.6)}, 'reto'),
        (0.92, {'sobe': 0.006, 'tronco': (-0.03, 0, 0), **_bracos((0.1, -0.12, 0), (0.1, 0.12, 0), -0.15, -0.15)}, 'solta'),
        (1.0, {}, 'suave')])


# De guarda com o pé direito à frente: um talho de cima para baixo e, na volta, um revés de lado.
_GUARDA = {'tronco': (0.14, 0, 0.28), 'cabeca': (-0.06, 0, -0.26), 'sobe': -0.035, **_pernas(0.3, -0.38, 0.35, 0.45, 0.14),
           **_bracos((0.25, -0.55, 0), (-1.0, 0.15, 0), -0.9, -1.0)}


def lutar(t):
    def g(**k): return {**_GUARDA, **k}
    return _chaves(t, [
        (0.0, _GUARDA, 'suave'),
        (0.17, g(tronco=(-0.1, 0, -0.3), cabeca=(0.05, 0, 0.2), sobe=-0.01, anda=0.035, braco_d=(-2.75, 0.35, 0), antebraco_d=(-1.1, 0, 0), braco_e=(-0.5, -0.7, 0)), 'solta'),
        (0.25, g(tronco=(0.42, 0, 0.55), cabeca=(-0.25, 0, -0.45), sobe=-0.075, anda=-0.19, braco_d=(-0.85, -0.25, 0), antebraco_d=(-0.1, 0, 0), braco_e=(0.7, -0.8, 0),
                 **_pernas(0.55, -0.75, 0.25, 0.8, 0.14)), 'bate'),
        (0.33, g(tronco=(0.48, 0, 0.68), cabeca=(-0.28, 0, -0.5), sobe=-0.08, anda=-0.2, braco_d=(-0.3, -0.45, 0), antebraco_d=(-0.05, 0, 0), braco_e=(0.8, -0.85, 0),
                 **_pernas(0.55, -0.75, 0.25, 0.8, 0.14)), 'solta'),
        (0.5, g(anda=-0.06), 'suave'),
        (0.63, g(tronco=(0.1, 0, 0.75), cabeca=(-0.05, 0, -0.6), anda=-0.03, braco_d=(-1.45, -0.75, 0), antebraco_d=(-1.3, 0, 0), braco_e=(0.1, -0.9, 0)), 'solta'),
        (0.71, g(tronco=(0.2, 0, -0.45), cabeca=(-0.1, 0, 0.35), sobe=-0.06, anda=-0.15, braco_d=(-1.4, 0.95, 0), antebraco_d=(-0.05, 0, 0), braco_e=(-0.3, -0.5, 0),
                 **_pernas(0.45, -0.6, 0.25, 0.65, 0.16)), 'bate'),
        (0.8, g(tronco=(0.18, 0, -0.62), cabeca=(-0.1, 0, 0.45), sobe=-0.06, anda=-0.15, braco_d=(-1.15, 1.35, 0), antebraco_d=(-0.1, 0, 0), braco_e=(-0.4, -0.45, 0),
                **_pernas(0.45, -0.6, 0.25, 0.65, 0.16)), 'solta'),
        (1.0, _GUARDA, 'suave')])


def comemorar(t):
    alto = _bracos((0, -2.6, 0), (0, 2.6, 0), -0.25, -0.25)
    def soco(k, lado):  # punho direito no ar, mão esquerda na cintura, quadril para um lado
        return {'sobe': -0.012 + 0.03 * k, 'quadril': (0, 0.06 * lado, 0.1 * lado), 'tronco': (-0.1, -0.05 * lado, 0.16 * lado), 'cabeca': (-0.22, 0, -0.1 * lado),
                **_pernas(0.04 * lado, -0.04 * lado, 0.12, 0.12), **_bracos((0.1, -0.75, 0), (-3.0 + 1.1 * (1 - k), 0.25, 0), -1.5, -0.2 - 1.3 * (1 - k))}
    return _chaves(t, [
        (0.0, {'sobe': -0.07, 'tronco': (0.25, 0, 0), 'cabeca': (-0.1, 0, 0), **_pernas(-0.6, -0.6, 1.1, 1.1), **_bracos((0.5, -0.2, 0), (0.5, 0.2, 0), -0.5, -0.5)}, 'suave'),
        (0.1, {'sobe': 0.2, 'tronco': (-0.16, 0, 0), 'cabeca': (-0.3, 0, 0), **_pernas(-0.45, -0.25, 0.9, 0.6), **alto}, 'solta'),
        (0.2, {'sobe': -0.05, 'tronco': (0.12, 0, 0), 'cabeca': (-0.15, 0, 0), **_pernas(-0.5, -0.5, 0.9, 0.9), **_bracos((0, -2.3, 0), (0, 2.3, 0), -0.6, -0.6)}, 'bate'),
        (0.3, {'sobe': 0.16, 'tronco': (-0.14, 0, 0.25), 'cabeca': (-0.3, 0, 0.1), **_pernas(-0.25, -0.45, 0.6, 0.9), **alto}, 'solta'),
        (0.4, {'sobe': -0.045, 'tronco': (0.1, 0, 0.1), **_pernas(-0.45, -0.45, 0.85, 0.85), **_bracos((0, -2.2, 0), (0, 2.2, 0), -0.7, -0.7)}, 'bate'),
        (0.5, soco(1, 1), 'solta'), (0.58, soco(0, 1), 'suave'), (0.66, soco(1, -1), 'solta'), (0.74, soco(0, -1), 'suave'), (0.82, soco(1, 1), 'solta'), (0.9, soco(0.3, 0), 'suave'),
        (1.0, {'sobe': -0.07, 'tronco': (0.25, 0, 0), 'cabeca': (-0.1, 0, 0), **_pernas(-0.6, -0.6, 1.1, 1.1), **_bracos((0.5, -0.2, 0), (0.5, 0.2, 0), -0.5, -0.5)}, 'suave')])


def cavar(t):
    pes = _pernas(-0.5, 0.15, 0.6, 0.35, 0.15)  # ergue a pá, crava, pisa, alavanca e joga a areia por cima do ombro esquerdo
    ergue = {'tronco': (0.22, 0, -0.18), 'cabeca': (-0.1, 0, 0.1), 'sobe': -0.02, **pes, **_bracos((-1.3, -0.2, 0), (-1.5, 0.2, 0), -0.9, -0.7)}
    return _chaves(t, [
        (0.0, ergue, 'suave'),
        (0.16, {'tronco': (0.78, 0, 0.08), 'cabeca': (-0.3, 0, 0), 'sobe': -0.07, **_pernas(-0.6, 0.15, 0.8, 0.4, 0.15), **_bracos((-0.45, -0.15, 0), (-0.65, 0.1, 0), -0.35, -0.3)}, 'bate'),
        (0.3, {'tronco': (0.86, 0, 0.1), 'cabeca': (-0.32, 0, 0), 'sobe': -0.095, **_pernas(-0.7, 0.15, 1.0, 0.45, 0.15), **_bracos((-0.35, -0.15, 0), (-0.55, 0.1, 0), -0.3, -0.25)}, 'solta'),
        (0.48, {'tronco': (0.5, 0, 0.0), 'cabeca': (-0.2, 0, 0), 'sobe': -0.05, **pes, **_bracos((-0.8, -0.15, 0), (-1.0, 0.1, 0), -1.0, -0.9)}, 'suave'),
        (0.62, {'tronco': (0.08, 0, 0.72), 'cabeca': (-0.05, 0, 0.3), 'sobe': 0.0, **_pernas(-0.35, 0.2, 0.4, 0.3, 0.15), **_bracos((-1.9, -0.5, 0), (-1.9, -0.2, 0), -0.6, -0.5)}, 'bate'),
        (0.74, {'tronco': (0.02, 0, 0.9), 'cabeca': (-0.05, 0, 0.35), 'sobe': 0.005, **_pernas(-0.35, 0.2, 0.4, 0.3, 0.15), **_bracos((-2.2, -0.6, 0), (-2.1, -0.3, 0), -0.4, -0.3)}, 'solta'),
        (1.0, ergue, 'suave')])


def cair(t):
    chao = {'raiz': (-(T / 4), 0, 0), 'anda': -0.11, 'cabeca': (0.25, 0, 0), **_pernas(-0.5, -0.3, 0.4, 0.2, 0.22), **_bracos((-0.6, -1.2, 0), (-0.4, 1.3, 0), -0.3, -0.5)}
    return _chaves(t, [  # leva o golpe, cambaleia um passo, tomba de costas, quica e sossega
        (0.0, {}, 'suave'),
        (0.09, {'tronco': (-0.38, 0, 0.25), 'cabeca': (-0.35, 0, 0.15), 'anda': 0.03, **_pernas(0.1, 0.45, 0.1, 0.5), **_bracos((-1.1, -0.9, 0), (-0.8, 0.7, 0), -0.5, -0.7)}, 'solta'),
        (0.24, {'raiz': (-0.3, 0, 0), 'tronco': (-0.3, 0, -0.15), 'cabeca': (-0.2, 0, -0.1), 'anda': 0.07, **_pernas(-0.5, 0.35, 0.3, 0.7), **_bracos((-1.7, -1.1, 0), (-1.5, 1.0, 0), -0.4, -0.4)}, 'suave'),
        (0.5, {**chao, 'cabeca': (-0.2, 0, 0), **_pernas(-0.9, -0.7, 0.5, 0.4, 0.22)}, 'bate'),
        (0.6, {**chao, 'raiz': (-(T / 4) + 0.13, 0, 0), 'anda': -0.13, 'cabeca': (-0.05, 0, 0), **_pernas(-1.1, -0.9, 0.8, 0.6, 0.22), **_bracos((-0.9, -1.0, 0), (-0.7, 1.1, 0), -0.6, -0.8)}, 'solta'),
        (0.72, chao, 'bate'),
        (0.79, {**chao, 'raiz': (-(T / 4) + 0.035, 0, 0), **_pernas(-0.62, -0.42, 0.5, 0.3, 0.22)}, 'solta'),
        (0.86, chao, 'bate'),
        (1.0, {**chao, 'cabeca': (0.25, 0, 0.3)}, 'suave')])


# nome → (função, segundos, em laço)
ANIMACOES = {'parado': (parado, 3.0, True), 'andar': (andar, 0.9, True), 'pular': (pular, 1.0, False), 'lutar': (lutar, 1.8, True),
             'comemorar': (comemorar, 2.4, True), 'cavar': (cavar, 1.8, True), 'cair': (cair, 1.5, False)}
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
        for q in range(n + 1):
            posar(arm, f((q / n) % 1 if laco else q / n))
            for o in arm.pose.bones:
                o.keyframe_insert('rotation_quaternion', frame=q)
                if o.name == 'quadril': o.keyframe_insert('location', frame=q)
        faixa = arm.animation_data.nla_tracks.new()
        faixa.name = nome
        faixa.strips.new(nome, 0, acao)
        arm.animation_data.action = None
    posar(arm, {})
