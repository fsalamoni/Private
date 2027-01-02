"""Esqueleto e animações comuns aos 16 piratas do Maré de Saque.

As malhas vêm de scripts/modelos/gerados, que prende cada personagem a estes ossos e grava estas animações.
Os personagens olham para -Y (no glTF, +Z) e pisam na origem; a esquerda deles é +X.
"""
import json
import math
from pathlib import Path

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


# ── jeito de cada um ────────────────────────────────────────────────
# As funções acima são o movimento básico. Daqui para baixo, o que faz cada pirata se mexer do jeito dele.
# MAOS guarda os ângulos que levam a mão de cada figura à cintura, à testa etc.; quem calcula é gerados/maos.py.
_arq = Path(__file__).parent / 'gerados/maos.json'
MAOS = json.loads(_arq.read_text(encoding='utf-8')) if _arq.exists() else {}


def _mao(quem, lugar, *lados):
    """Pose dos braços com a mão no lugar: _mao('05', 'muque', 'e', 'd')."""
    return {k: tuple(v) for l in lados for k, v in zip((f'braco_{l}', f'antebraco_{l}'), MAOS[quem][f'{lugar}_{l}'])}


def _soma(pose, **mais):
    return {**pose, **{n: pose.get(n, 0) + v if n in ('sobe', 'anda') else tuple(a + b for a, b in zip(pose.get(n, (0, 0, 0)), v)) for n, v in mais.items()}}


def _gestos(quem):
    """(o que ele faz o tempo todo, [(começo, fim, pose de k)]); k vai de 0 a 1 dentro do gesto."""
    m = lambda *a: _mao(quem, *a)
    onda = lambda k, n=1: math.sin(T * n * k)
    return {
        '01': (m('cintura', 'e'), [(0.3, 0.75, lambda k: {'tronco': (-0.07, 0, 0.22), 'cabeca': (-0.1, 0, 0.1 * onda(k)), 'braco_d': (-1.75, 0.1, 0.06 * onda(k)), 'antebraco_d': (-0.1, 0, 0)})]),  # aponta o rumo
        '02': (m('cintura', 'e'), [(0.1, 0.4, lambda k: {'quadril': (0, 0.12, 0.1), 'cabeca': (-0.16, 0.16, 0.4)}), (0.55, 0.9, lambda k: {'quadril': (0, -0.1, -0.1), 'braco_d': (-0.9, 0.1, 0), 'antebraco_d': (-1.5 + 0.25 * onda(k, 2), 0, 0.2), 'cabeca': (0.12, 0, -0.3)})]),  # joga o cabelo, confere o fio do sabre
        '03': ({}, [(0.15, 0.7, lambda k: {'sobe': -0.02 + 0.016 * abs(onda(k, 2)), **_pernas(0.25, -0.3, 0.3, 0.35, 0.12), 'tronco': (0.06, 0, 0.3), 'cabeca': (0, 0, -0.25), 'braco_d': (-1.3 + 0.35 * math.cos(T * 2 * k), 0.15 + 0.4 * onda(k, 2), 0), 'antebraco_d': (-0.5 - 0.3 * onda(k, 2), 0, 0), 'braco_e': (0.5, -0.8, 0)})]),  # floreio de esgrima, quicando
        '04': ({}, [(0.08, 0.5, lambda k: {'cabeca': (0.05 * onda(k, 3) - 0.05, 0.12, 0.75), 'tronco': (0, -0.05, 0.05), **m('queixo', 'd')}), (0.62, 0.9, lambda k: {'cabeca': (-0.18 + 0.07 * onda(k, 4), 0, 0.5), 'tronco': (-0.07, 0, 0)})]),  # conversa com a arara e ri
        '05': ({}, [(0.12, 0.78, lambda k: {**_soma(m('muque', 'e', 'd'), antebraco_e=(0.16 * onda(k, 3), 0, 0), antebraco_d=(-0.16 * onda(k, 3), 0, 0)), 'tronco': (-0.1, 0, 0.14 * onda(k)), 'cabeca': (-0.05, 0, 0.5 * onda(k))})]),  # mostra os músculos
        '06': (m('cintura', 'e'), [(0.1, 0.72, lambda k: {**m('testa', 'd'), 'tronco': (0.12, 0, 0.42 * onda(k)), 'cabeca': (-0.06, 0, 0.3 * onda(k)), 'sobe': -0.01})]),  # procura terra
        '07': ({}, [(0.1, 0.6, lambda k: {**_soma(m('queixo', 'd'), antebraco_d=(0.13 * onda(k, 3), 0, 0)), 'cabeca': (0.03, 0.08, -0.1), 'tronco': (0.05, 0, 0)}), (0.68, 0.92, lambda k: {'tronco': (-0.1, 0, 0), 'cabeca': (-0.3, 0, 0.1)})]),  # alisa a barba e cheira o vento
        '08': (_mao(quem, 'cintura', 'e'), [(0.25, 0.7, lambda k: {'cabeca': (-0.2, 0.06, 0.3 * math.cos(T * k / 2)), 'tronco': (-0.1, 0, 0), 'braco_d': (-0.7, 0.55, 0), 'antebraco_d': (-0.35 + 0.15 * onda(k, 2), 0, 0)})]),  # nariz empinado
        '09': ({}, [(0.08, 0.42, lambda k: {**_soma(m('testa', 'e'), antebraco_e=(0, 0, 0.2 * onda(k, 2))), 'cabeca': (-0.08, 0.06, 0)}), (0.5, 0.9, lambda k: {**m('cintura', 'e', 'd'), 'tronco': (-0.06, 0, 0.16 * onda(k)), 'cabeca': (-0.05, 0, -0.3 * onda(k))})]),  # enxuga a testa e confere os canhões
        '10': ({}, [(0.06, 0.48, lambda k: {**_soma(m('barriga', 'e'), braco_e=(0.07 * onda(k, 3), 0, 0.1 * math.cos(T * 3 * k))), 'tronco': (-0.1, 0, 0), 'cabeca': (-0.06, 0, 0.1)}), (0.55, 0.92, lambda k: {'braco_d': (-1.1 + 0.14 * math.cos(T * 2 * k), 0.14 * onda(k, 2), 0), 'antebraco_d': (-0.5, 0, 0.3 * onda(k, 2)), 'tronco': (0.14, 0, 0), 'cabeca': (0.16, 0, -0.1)})]),  # alisa a barriga e mexe o caldo
        '11': ({}, [(0.05, 0.9, lambda k: {'sobe': 0.03 * onda(k / 2), **_bracos((-0.9 - 0.4 * onda(k / 2), -0.35, 0.16 * onda(k, 2)), (-0.9 - 0.4 * onda(k / 2), 0.35, 0.16 * onda(k, 2)), -0.5 - 0.15 * onda(k, 2), -0.5 + 0.15 * onda(k, 2)), 'cabeca': (0.14, 0.05 * onda(k, 2), 0), 'tronco': (-0.04, 0, 0.1 * onda(k, 2))})]),  # lê a maré nas mãos
        '12': ({}, [(0.06, 0.5, lambda k: {'sobe': 0.035 * abs(onda(k, 2)) - 0.01, 'braco_e': (-0.3, -2.1 + 0.3 * onda(k, 3), 0), 'antebraco_e': (-0.25, 0, 0), 'cabeca': (-0.14, 0, 0.1), 'tronco': (0, -0.07, 0)}), (0.6, 0.9, lambda k: {'coxa_d': (-0.55 * onda(k / 2), 0.08, 0), 'canela_d': (0.5 * (1 - k), 0, 0), 'cabeca': (0.3, 0, -0.1), 'tronco': (0.04, 0, 0)})]),  # acena e chuta uma pedrinha
        '13': ({}, [(0.1, 0.5, lambda k: {**_soma(m('queixo', 'e'), antebraco_e=(0.15 * onda(k, 2), 0, 0)), 'cabeca': (0.06, 0, 0.15)}), (0.58, 0.92, lambda k: {'tronco': (0.16, 0, 0.1 * onda(k)), 'cabeca': (-0.1, 0.14 * onda(k), 0), **_bracos((0.15, -0.5, 0), (0.1, 0.5, 0), -0.5, -0.5)})]),  # alisa a trança, estala o pescoço
        '14': (m('cintura', 'e'), [(0.2, 0.8, lambda k: {'braco_d': (-1.15, 0.5, 0), 'antebraco_d': (-0.5, 0, 0.35 * onda(k)), 'tronco': (-0.07, 0, 0.1 * onda(k)), 'cabeca': (-0.12, 0, 0.45 * onda(k)), 'quadril': (0, 0.08 * onda(k), 0)})]),  # corre o sabre pela corte
        '15': ({}, [(0.08, 0.72, lambda k: {'braco_e': (-1.15 - 0.22 * onda(k), -0.1, 0), 'braco_d': (-1.15 + 0.22 * onda(k), 0.1, 0), 'antebraco_e': (-0.25, 0, -0.15), 'antebraco_d': (-0.25, 0, 0.15), 'tronco': (0.03, 0.16 * onda(k), 0.08 * onda(k)), 'cabeca': (-0.06, -0.08 * onda(k), 0), 'sobe': -0.015})]),  # mãos no timão imaginário
        '16': ({'tronco': (0.14, 0, 0), 'sobe': -0.02}, [(0.08, 0.3, lambda k: {'cabeca': (-0.1, 0, 0.85), 'tronco': (0.2, 0, 0.3), 'sobe': -0.035}), (0.38, 0.6, lambda k: {'cabeca': (-0.1, 0, -0.85), 'tronco': (0.2, 0, -0.3), 'sobe': -0.035}), (0.66, 0.94, lambda k: {**_soma(m('queixo', 'e'), antebraco_e=(0.12 * onda(k, 4), 0, 0)), 'cabeca': (0.05, 0.05, 0.1)})]),  # olha para os lados e trama
    }[quem]


def _parado(quem):
    sempre, gestos = _gestos(quem)
    def f(t):
        pose = {**parado(t), **sempre}
        for a, b, g in gestos:
            if a < t < b:
                k = (t - a) / (b - a)
                e = _JEITOS['suave'](min(1, k / 0.22, (1 - k) / 0.22))
                pose = _mistura(pose, {**pose, **g(k)}, e)
        return pose
    return f


def _andar(passo=1.0, ginga=1.0, inclina=0.0, braco=1.0, abre=0.0, agacha=0.0, cabeca=0.0, sempre=()):
    def f(t):
        p = andar(t)
        for n in p:
            if n.startswith(('coxa', 'canela')): p[n] = (p[n][0] * passo, p[n][1] + (abre if n == 'coxa_d' else -abre if n == 'coxa_e' else 0), 0)
            elif 'braco' in n: p[n] = (p[n][0] * braco, p[n][1] * (1 + 3 * abre), p[n][2])
        p['quadril'] = tuple(x * ginga for x in p['quadril'])
        p['tronco'] = (p['tronco'][0] + inclina, p['tronco'][1] * ginga, p['tronco'][2] * ginga)
        p['cabeca'] = (p['cabeca'][0] - inclina * 0.8 + cabeca, *p['cabeca'][1:])
        p['sobe'] = p['sobe'] * (0.5 + passo / 2) - agacha
        for l in 'ed':
            if agacha: p[f'coxa_{l}'], p[f'canela_{l}'] = (p[f'coxa_{l}'][0] - agacha * 6, *p[f'coxa_{l}'][1:]), (p[f'canela_{l}'][0] + agacha * 12, 0, 0)
        return {**p, **dict(sempre)}
    return f


def _mortal(t):
    """Salto com cambalhota para a frente."""
    p = pular(t)
    k = _JEITOS['suave'](min(1, max(0, (t - 0.3) / 0.42)))
    junto = math.sin(math.pi * k)
    p = _mistura(p, {**p, **_pernas(-1.5, -1.5, 2.0, 2.0), **_bracos((-1.2, 0.1, 0), (-1.2, -0.1, 0), -1.0, -1.0), 'tronco': (0.55, 0, 0), 'cabeca': (0.35, 0, 0), 'sobe': 0.36}, junto)
    return {**p, 'quadril': (T * k, 0, 0)}


# Os golpes de todas as lutas acertam em 0,25 e 0,71: a cena 3D solta a faísca nesses dois pontos.
def _golpes(guarda, arma1, bate1, arma2, bate2):
    g = lambda d: {**guarda, **d}
    segue = lambda d: _mistura(g(d), guarda, 0.18)
    return lambda t: _chaves(t, [(0.0, guarda, 'suave'), (0.16, g(arma1), 'solta'), (0.25, g(bate1), 'bate'), (0.33, segue(bate1), 'solta'), (0.48, guarda, 'suave'),
                                 (0.62, g(arma2), 'solta'), (0.71, g(bate2), 'bate'), (0.79, segue(bate2), 'solta'), (1.0, guarda, 'suave')])


_BOXE = {'tronco': (0.2, 0, 0.3), 'cabeca': (-0.05, 0, -0.28), 'sobe': -0.045, **_pernas(-0.4, 0.35, 0.5, 0.4, 0.14), **_bracos((-1.15, -0.05, 0), (-1.0, 0.1, 0), -1.25, -1.35)}
_socos = _golpes(_BOXE,
    {'tronco': (0.1, 0, -0.35), 'cabeca': (0, 0, 0.3), 'braco_d': (-0.5, 0.5, 0), 'antebraco_d': (-1.7, 0, 0)},
    {'tronco': (0.38, 0, 0.8), 'cabeca': (-0.2, 0, -0.7), 'anda': -0.16, 'sobe': -0.07, 'braco_d': (-1.65, -0.35, 0), 'antebraco_d': (-0.05, 0, 0), 'braco_e': (-0.7, -0.3, 0), **_pernas(-0.75, 0.6, 0.6, 0.25, 0.14)},
    {'tronco': (0.5, 0, 0.75), 'cabeca': (-0.25, 0, -0.6), 'sobe': -0.11, 'braco_e': (0.3, -0.35, 0), 'antebraco_e': (-1.6, 0, 0), **_pernas(-0.9, 0.2, 1.3, 0.9, 0.16)},
    {'tronco': (-0.16, 0, -0.5), 'cabeca': (-0.05, 0, 0.45), 'anda': -0.1, 'sobe': 0.02, 'braco_e': (-2.2, 0.15, -0.75), 'antebraco_e': (-0.7, 0, -0.3), 'braco_d': (-0.4, 0.5, 0), **_pernas(-0.25, 0.4, 0.15, 0.3, 0.14)})

_ESGRIMA = {'tronco': (0.02, 0, 0.5), 'cabeca': (0, 0, -0.48), 'sobe': -0.035, **_pernas(0.35, -0.4, 0.4, 0.45, 0.1), **_bracos((0.3, -1.2, 0), (-1.25, 0.05, 0), -1.4, -0.5)}
_esgrima = _golpes(_ESGRIMA,
    {'tronco': (-0.08, 0, 0.1), 'cabeca': (0.02, 0, -0.1), 'anda': 0.05, 'braco_d': (-0.9, 0.35, 0), 'antebraco_d': (-1.2, 0, 0)},
    {'tronco': (0.38, 0, 0.72), 'cabeca': (-0.3, 0, -0.68), 'anda': -0.24, 'sobe': -0.1, 'braco_d': (-1.8, -0.2, 0), 'antebraco_d': (0.1, 0, 0), 'braco_e': (1.0, -0.9, 0), 'antebraco_e': (-0.1, 0, 0), **_pernas(0.85, -1.05, 0.1, 1.0, 0.1)},
    {'tronco': (-0.1, 0, 0.9), 'cabeca': (0.02, 0, -0.8), 'anda': 0.02, 'braco_d': (-1.9, -0.5, 0), 'antebraco_d': (-1.0, 0, 0)},
    {'tronco': (0.2, 0, 0.1), 'cabeca': (-0.12, 0, -0.1), 'anda': -0.17, 'sobe': -0.07, 'braco_d': (-1.35, 0.6, 0), 'antebraco_d': (0, 0, 0), 'braco_e': (0.8, -1.0, 0), **_pernas(0.65, -0.8, 0.15, 0.8, 0.12)})

_BRUTO = {'tronco': (0.16, 0, 0), 'cabeca': (-0.1, 0, 0), 'sobe': -0.04, **_pernas(-0.3, 0.3, 0.45, 0.35, 0.2), **_bracos((-1.0, 0.1, 0), (-1.0, -0.1, 0), -0.8, -0.8)}
_pancadas = _golpes(_BRUTO,
    {'tronco': (-0.35, 0, 0), 'cabeca': (0.1, 0, 0), 'anda': 0.04, 'sobe': 0.01, **_bracos((-2.9, 0.0, 0), (-2.9, 0.0, 0), -0.7, -0.7), **_pernas(-0.1, 0.2, 0.15, 0.2, 0.2)},
    {'tronco': (0.75, 0, 0), 'cabeca': (-0.45, 0, 0), 'anda': -0.13, 'sobe': -0.11, **_bracos((-0.75, 0.15, 0), (-0.75, -0.15, 0), -0.05, -0.05), **_pernas(-0.95, 0.35, 1.0, 0.7, 0.2)},
    {'tronco': (0.1, 0, -0.95), 'cabeca': (0, 0, 0.7), 'anda': 0.0, **_bracos((-1.3, 0.6, 0), (-1.2, 0.8, 0), -0.6, -0.4)},
    {'tronco': (0.25, 0, 0.9), 'cabeca': (-0.15, 0, -0.7), 'anda': -0.1, 'sobe': -0.07, **_bracos((-1.3, -0.8, 0), (-1.35, -0.4, 0), -0.1, -0.1), **_pernas(-0.6, 0.45, 0.7, 0.4, 0.22)})

_arremessos = _golpes({**_BOXE, 'tronco': (0.08, 0, 0.1), 'cabeca': (-0.05, 0, -0.1), **_bracos((-0.5, -0.4, 0), (-0.6, 0.4, 0), -0.9, -0.9)},
    {'tronco': (-0.28, 0, -0.5), 'cabeca': (0.1, 0, 0.45), 'anda': 0.05, 'braco_e': (-1.6, -0.1, 0), 'antebraco_e': (-0.1, 0, 0), 'braco_d': (-2.5, 0.75, 0), 'antebraco_d': (-1.2, 0, 0), **_pernas(-0.75, 0.25, 0.7, 0.3, 0.12)},
    {'tronco': (0.55, 0, 0.6), 'cabeca': (-0.35, 0, -0.5), 'anda': -0.15, 'sobe': -0.06, 'braco_d': (-1.5, -0.1, 0), 'antebraco_d': (-0.05, 0, 0), 'braco_e': (0.6, -0.5, 0), **_pernas(-0.5, 0.7, 0.3, 0.3, 0.12)},
    {'tronco': (-0.28, 0, 0.5), 'cabeca': (0.1, 0, -0.45), 'anda': 0.03, 'braco_d': (-1.6, 0.1, 0), 'antebraco_d': (-0.1, 0, 0), 'braco_e': (-2.5, -0.75, 0), 'antebraco_e': (-1.2, 0, 0)},
    {'tronco': (0.55, 0, -0.6), 'cabeca': (-0.35, 0, 0.5), 'anda': -0.13, 'sobe': -0.06, 'braco_e': (-1.5, 0.1, 0), 'antebraco_e': (-0.05, 0, 0), 'braco_d': (0.6, 0.5, 0)})

_feiticos = _golpes({'tronco': (0.0, 0, 0), 'cabeca': (0.1, 0, 0), 'sobe': 0.015, **_pernas(0.05, -0.05, 0.1, 0.1, 0.08), **_bracos((-0.9, -0.3, 0), (-0.9, 0.3, 0), -0.7, -0.7)},
    {'tronco': (-0.25, 0, 0), 'cabeca': (-0.2, 0, 0), 'sobe': 0.07, **_bracos((-2.5, -0.9, 0), (-2.5, 0.9, 0), -0.4, -0.4)},
    {'tronco': (0.4, 0, 0), 'cabeca': (-0.25, 0, 0), 'anda': -0.08, 'sobe': -0.03, **_bracos((-1.6, 0.35, 0), (-1.6, -0.35, 0), 0, 0), **_pernas(-0.35, 0.35, 0.3, 0.2, 0.08)},
    {'tronco': (0.05, 0, -0.9), 'cabeca': (0, 0, 0.6), 'sobe': 0.03, **_bracos((-1.3, 0.3, 0), (-1.0, 0.9, 0), -1.0, -0.8)},
    {'tronco': (0.15, 0, 0.85), 'cabeca': (-0.1, 0, -0.5), 'anda': -0.06, 'sobe': 0.0, **_bracos((-0.6, -1.2, 0), (-1.5, -0.1, 0), -0.1, 0)})


def _jiga(quem):
    """Dança de convés: quica de uma perna para a outra, mão na cintura e a outra no ar, e troca."""
    def f(t):
        q = 8 * t  # oito pulinhos por volta
        i, k = int(q) % 2, q % 1
        ar = math.sin(math.pi * k)
        lado = 1 if i == 0 else -1
        alto = 0.5 - 0.5 * math.cos(T * t)  # 0: direita em cima; 1: esquerda em cima
        alto = _JEITOS['suave'](min(1, max(0, (alto - 0.3) / 0.4)))
        cima = lambda s: {f'braco_{"e" if s > 0 else "d"}': (-2.75, 0.25, 0) if s < 0 and quem in ('02', '16') else (-0.15, -1.85 * s, 0.2 * lado * ar), f'antebraco_{"e" if s > 0 else "d"}': (-0.35, 0, 0)}
        bracos = _mistura({**cima(-1), **_mao(quem, 'cintura', 'e')}, {**cima(1), **_mao(quem, 'cintura', 'd')}, alto)
        ergue, apoia = ('e', 'd') if i == 0 else ('d', 'e')
        s = 1 if ergue == 'e' else -1
        return {'sobe': 0.075 * ar - 0.025, 'quadril': (0, 0.06 * lado * ar, 0.12 * math.sin(math.pi * q)), 'tronco': (-0.05, -0.08 * lado * ar, 0.16 * math.sin(math.pi * q)), 'cabeca': (-0.08, 0.1 * lado * ar, 0),
                f'coxa_{ergue}': (-1.15 * ar - 0.1, -0.25 * s * ar - 0.06 * s, 0), f'canela_{ergue}': (1.35 * ar + 0.2, 0, 0), f'coxa_{apoia}': (-0.18 * (1 - ar) - 0.05, 0.06 * s, 0), f'canela_{apoia}': (0.4 * (1 - ar) + 0.08, 0, 0), **bracos}
    return f


def _reverencia(quem):
    """Ergue o sabre, abre o braço e se curva para a plateia; termina brindando."""
    alto = {'tronco': (-0.14, 0, 0.12), 'cabeca': (-0.25, 0, -0.05), 'sobe': 0.012, 'braco_d': (-2.95, 0.2, 0), 'antebraco_d': (-0.1, 0, 0), **_mao(quem, 'cintura', 'e'), **_pernas(0.05, -0.05, 0.05, 0.05)}
    curva = {'tronco': (0.62, 0, 0), 'cabeca': (-0.12, 0, 0), 'sobe': -0.06, 'anda': 0.05, 'braco_d': (-0.35, 1.0, 0), 'antebraco_d': (-0.15, 0, 0), **_mao(quem, 'barriga', 'e'), **_pernas(-0.55, 0.35, 0.15, 0.9, 0.08)}
    return lambda t: _chaves(t, [(0.0, alto, 'suave'), (0.07, _soma(alto, sobe=-0.03, braco_d=(0.3, 0, 0)), 'suave'), (0.14, _soma(alto, sobe=0.02), 'solta'), (0.21, _soma(alto, sobe=-0.03, braco_d=(0.3, 0, 0)), 'suave'), (0.28, _soma(alto, sobe=0.02), 'solta'),
                                 (0.5, curva, 'suave'), (0.68, _soma(curva, tronco=(0.06, 0, 0), braco_d=(0, 0.15, 0)), 'suave'), (0.86, _soma(alto, tronco=(-0.08, 0, 0)), 'suave'), (1.0, alto, 'suave')])


def _peito(quem):
    """Bate no peito com os dois punhos, um de cada vez, e abre os braços num urro."""
    bate = _mao(quem, 'peito', 'e', 'd')
    def f(t):
        p = {'tronco': (-0.1, 0, 0), 'cabeca': (-0.22, 0, 0), 'sobe': -0.03, **_pernas(-0.2, -0.2, 0.4, 0.4, 0.24)}
        b = math.sin(T * 6 * t)
        bum = {**p, **_soma(bate, braco_e=(0.05, -0.38 * max(0, b), 0), braco_d=(0.05, 0.38 * max(0, -b), 0)), 'tronco': (-0.06, 0, 0.14 * b)}
        urro = {**p, 'tronco': (-0.3, 0, 0.05 * math.sin(T * 9 * t)), 'cabeca': (-0.4, 0, 0.12 * math.sin(T * 9 * t)), 'sobe': -0.05, **_mao(quem, 'muque', 'e', 'd')}
        if quem == '13': bum['braco_d'] = urro['braco_d'] = (-2.8, 0.35, 0); bum['antebraco_d'] = urro['antebraco_d'] = (-0.3, 0, 0)  # o sabre fica no alto, longe do rosto
        return _mistura(bum, urro, _JEITOS['suave'](min(1, max(0, min((t - 0.52) / 0.1, (1 - t) / 0.12)))))
    return f


def _gargalhada(quem):
    """Mãos na barriga, joga o corpo para trás e sacode; dobra-se de rir e volta."""
    maos = _mao(quem, 'barriga', 'e', 'd')
    def f(t):
        vai = math.sin(T * t)
        ri = math.sin(T * 9 * t)
        return {'tronco': (-0.1 - 0.2 * vai + 0.05 * ri, 0, 0.05 * math.sin(2 * T * t)), 'cabeca': (-0.16 - 0.18 * vai + 0.06 * ri, 0.05 * ri, 0), 'sobe': -0.02 + 0.012 * ri, 'quadril': (0, 0.05 * math.sin(2 * T * t), 0),
                **_pernas(-0.12, -0.12, 0.25, 0.25, 0.14), **_soma(maos, braco_e=(0.05 * ri, 0, 0), braco_d=(0.05 * ri, 0, 0))}
    return f


def _rodopio(t):
    """Gira o corpo inteiro com os braços abertos e para de braços ao alto."""
    k = _JEITOS['suave'](min(1, t / 0.55))
    fim = _JEITOS['suave'](min(1, max(0, min((t - 0.45) / 0.15, (1 - t) / 0.15))))
    gira = {'sobe': 0.03 * math.sin(math.pi * k), 'tronco': (-0.06, 0, 0), 'cabeca': (-0.1, 0, 0), **_pernas(0.05, -0.25, 0.1, 0.6, 0.06), **_bracos((0, -0.9, 0), (0, 0.9, 0), -0.15, -0.15)}
    alto = {'sobe': 0.01, 'tronco': (-0.16, 0, 0.08 * math.sin(T * 3 * t)), 'cabeca': (-0.28, 0, 0), **_pernas(), **_bracos((-0.4, -2.3, 0), (-0.4, 2.3, 0), -0.2, -0.2)}
    return {**_mistura(gira, alto, fim), 'raiz': (0, 0, T * k)}


def _de_frente(t):
    """Leva o golpe na barriga, cai de joelhos, balança e desaba de bruços."""
    chao = {'raiz': (T / 4, 0, 0), 'anda': 0.15, 'cabeca': (-0.3, 0, 0.5), **_pernas(0.12, 0.05, 0.1, 0.3, 0.16), **_bracos((-2.3, -0.5, 0), (-2.0, 0.7, 0), -0.3, -0.6)}
    joelhos = {'sobe': -0.17, 'tronco': (0.3, 0, 0), 'cabeca': (0.3, 0, 0), **_pernas(-0.12, 0.05, 1.6, 1.5, 0.14), **_bracos((-0.3, -0.1, 0), (-0.3, 0.1, 0), -1.0, -1.0)}
    return _chaves(t, [(0.0, {}, 'suave'), (0.1, {'tronco': (0.55, 0, 0.1), 'cabeca': (-0.2, 0, 0), 'anda': 0.06, 'sobe': -0.03, **_pernas(-0.4, 0.1, 0.5, 0.4), **_bracos((-0.5, 0.2, 0), (-0.5, -0.2, 0), -1.1, -1.1)}, 'solta'),
                       (0.34, joelhos, 'bate'), (0.5, _soma(joelhos, tronco=(-0.35, 0.1, 0), cabeca=(-0.5, 0, 0)), 'suave'), (0.72, chao, 'bate'), (0.79, _soma(chao, raiz=(-0.06, 0, 0)), 'solta'), (0.86, chao, 'bate'), (1.0, chao, 'suave')])


_ANDARES = {  # jeito de andar → (função, segundos)
    'altivo': (_andar(0.95, 1.0, -0.13, 0.75, cabeca=-0.05), 0.98), 'pesado': (_andar(0.85, 1.7, 0.05, 0.8, abre=0.12, agacha=0.01), 1.12), 'leve': (_andar(1.12, 0.7, 0.07, 1.25), 0.74),
    'sorrateiro': (_andar(0.9, 0.5, 0.3, 0.45, agacha=0.035), 1.05), 'desliza': (_andar(0.55, 0.35, 0.0, 0.2, sempre={'braco_e': (-0.5, -0.15, 0), 'braco_d': (-0.5, 0.15, 0), 'antebraco_e': (-0.9, 0, 0), 'antebraco_d': (-0.9, 0, 0)}), 1.1)}
_LUTAS = {'talho': (lutar, 1.8), 'veloz': (lutar, 1.45), 'esgrima': (_esgrima, 1.6), 'soco': (_socos, 1.5), 'pancada': (_pancadas, 2.1), 'arremesso': (_arremessos, 1.9), 'feitico': (_feiticos, 2.2)}
_FESTAS = {'pulos': (lambda q: comemorar, 2.4), 'jiga': (_jiga, 3.0), 'reverencia': (_reverencia, 3.6), 'peito': (_peito, 3.0), 'gargalhada': (_gargalhada, 3.0), 'rodopio': (lambda q: _rodopio, 2.8)}
JEITOS = {  # personagem → andar, lutar, comemorar, pular, cair
    '01': ('altivo', 'talho', 'reverencia', pular, cair), '02': ('altivo', 'veloz', 'jiga', pular, _de_frente), '03': ('leve', 'esgrima', 'pulos', _mortal, cair), '04': ('pesado', 'soco', 'gargalhada', pular, cair),
    '05': ('pesado', 'soco', 'peito', pular, _de_frente), '06': ('leve', 'arremesso', 'jiga', pular, cair), '07': ('pesado', 'soco', 'gargalhada', pular, _de_frente), '08': ('altivo', 'esgrima', 'reverencia', pular, cair),
    '09': ('leve', 'arremesso', 'pulos', pular, _de_frente), '10': ('pesado', 'pancada', 'gargalhada', pular, cair), '11': ('desliza', 'feitico', 'rodopio', pular, _de_frente), '12': ('leve', 'soco', 'jiga', _mortal, cair),
    '13': ('pesado', 'pancada', 'peito', pular, _de_frente), '14': ('altivo', 'talho', 'rodopio', pular, cair), '15': ('pesado', 'soco', 'peito', pular, _de_frente), '16': ('sorrateiro', 'veloz', 'jiga', _mortal, cair)}


def animacoes(nome):
    """As sete animações de um personagem (NN_nome): nome → (função, segundos, em laço)."""
    q = nome[:2]
    anda, luta, festa, pula, cai = JEITOS[q]
    f, dura = _FESTAS[festa]
    return {'parado': (_parado(q), 5.0, True), 'andar': (*_ANDARES[anda], True), 'pular': (pula, 1.0, False), 'lutar': (*_LUTAS[luta], True),
            'comemorar': (f(q), dura, True), 'cavar': (cavar, {'pesado': 2.0, 'leve': 1.6}.get(anda, 1.8), True), 'cair': (cai, 1.5, False)}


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


def animar(arm, animacoes):
    """Grava as animações como faixas do esqueleto, uma por nome."""
    import bpy
    arm.animation_data_create()
    for nome, (f, dura, laco) in animacoes.items():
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
