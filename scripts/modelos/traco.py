"""O traço das figuras do Flavio, para as peças do cenário: contorno a tinta, veio na madeira, lasca na pedra e brilho no metal.

Uma folha de 1024 px (traco.webp, nesta pasta) guarda um quadro para cada matéria. Os quadros são claros: quem dá a cor é a
peça, que multiplica a figura. Cada tábua, bloco ou aro usa um quadro inteiro e por isso sai com o contorno na beirada dele.

  blender --background --factory-startup --python scripts/modelos/traco.py     # desenha a folha de novo

Depois gere `figuras` com gerar.py.
"""
import colorsys
from pathlib import Path

import numpy as np

LADO, X2 = 1024, 2  # desenha no dobro do tamanho e reduz
FIGURA = Path(__file__).with_name('traco.webp')
TINTA = np.array((0.16, 0.085, 0.05))
# quadro → (x, y, largura, altura) em pixels, com y para baixo
LUGAR = {**{f'tabua{i}': (i % 2 * 512, i // 2 * 72, 512, 72) for i in range(6)},
         **{f'curta{i}': (i * 128, 216, 128, 128) for i in range(3)}, 'tora': (384, 216, 128, 128), 'metal0': (512, 216, 256, 128), 'metal1': (768, 216, 128, 128), 'bola': (896, 216, 128, 128),
         **{f'bloco{i}': (i % 3 * 170, 344 + i // 3 * 112, 170, 112) for i in range(6)}, 'alvenaria': (512, 344, 512, 224),
         'aduela': (0, 568, 384, 128), 'faixa': (384, 568, 256, 64), 'corda': (384, 632, 256, 64), 'palha': (640, 568, 384, 128),
         'lasca': (0, 696, 512, 328), 'gelo0': (512, 696, 164, 164), 'rosto': (676, 696, 164, 164), 'osso': (840, 696, 184, 164),
         'pano': (512, 860, 256, 164), 'pele': (768, 860, 128, 164), 'liso': (896, 860, 128, 82), 'nada': (896, 942, 128, 82)}
VARIAS = {'tabua': 6, 'curta': 3, 'metal': 1, 'bloco': 6, 'gelo': 1}


def uv(fig, u, v):
    """Ponto do quadro, de 0 a 1, com v para cima."""
    x, y, w, h = LUGAR[fig]
    return (x + 1.5 + u * (w - 3)) / LADO, 1 - (y + 1.5 + (1 - v) * (h - 3)) / LADO


def materia(cor):
    """De que é feita uma peça, pela cor dela."""
    if cor in ('#f2fbff', '#ffffff'): return 'nada'
    if cor in ('#dcb764', '#c9a24f', '#b98f42'): return 'palha'
    if cor in ('#a98555', '#c9a066', '#b58a50'): return 'corda'
    if cor in ('#fff6df', '#f6ebd0', '#f3e7c9', '#cfc6b2', '#bfb5a0'): return 'osso'
    r, g, b = (int(cor[i:i + 2], 16) / 255 for i in (1, 3, 5))
    h, s, v = colorsys.rgb_to_hsv(r, g, b); h *= 360
    if s > 0.6 and v > 0.7 and 34 <= h <= 50: return 'metal'  # ouro e latão
    if s < 0.3 and v < 0.5 or 190 < h < 225 and s < 0.25 and v < 0.85: return 'metal'  # ferro
    if 12 <= h <= 42 and s >= 0.3 and v < 0.9: return 'tabua'
    if s < 0.3 and 20 <= h <= 60 and v < 0.82: return 'bloco'
    return 'liso'


# ------------------------------------------------------------------ desenho (só quando este arquivo roda sozinho)

def risco(t, pts, larg, tinta=TINTA, forca=0.9, fino=0.15):
    """Traço de pena: engrossa no meio e afina nas pontas. Pontos em pixels do quadro, y para baixo."""
    p = np.asarray(pts, float) * X2
    passo = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    n = max(4, int(passo[-1] / 1.5))
    s = np.linspace(0, passo[-1], n)
    p = np.stack([np.interp(s, passo, p[:, k]) for k in (0, 1)], 1)
    w = larg * X2 / 2 * (fino + (1 - fino) * np.sin(np.linspace(0.08, np.pi - 0.08, n)) ** 0.6)
    h, l = t.shape[:2]
    for a in range(0, n, 60):  # aos pedaços, para a conta caber numa janela pequena
        q, e = p[a:a + 62], w[a:a + 62]
        x0, y0 = np.maximum(0, (q - e[:, None]).min(0) - 2).astype(int)
        x1, y1 = np.minimum((l, h), (q + e[:, None]).max(0) + 3).astype(int)
        if x1 <= x0 or y1 <= y0: continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        d = (e - np.hypot(xx[..., None] - q[:, 0], yy[..., None] - q[:, 1])).max(-1)
        k = (np.clip(d + 0.5, 0, 1) * forca)[..., None]
        t[y0:y1, x0:x1] = np.minimum(t[y0:y1, x0:x1], t[y0:y1, x0:x1] * (1 - k) + tinta * k) if tinta is not CLARO else t[y0:y1, x0:x1] * (1 - k) + tinta * k


CLARO = np.array((1.0, 0.98, 0.92))


def onda(r, x0, x1, y, treme, n=9):
    x = np.linspace(x0, x1, n)
    return np.stack([x, y + np.cumsum(r.normal(0, treme, n))], 1)


def contorno(t, r, larg=5, tinta=TINTA, raio=5, lados='cbed'):
    """Beirada do quadro a tinta, com a mão um pouco trêmula, e um fio de luz por dentro em cima."""
    h, w = (k / X2 for k in t.shape[:2])
    m = larg * 0.32
    if 'c' in lados: risco(t, [(raio * 0.5, m + 3.2), (w - raio, m + 3)], 1.5, CLARO, 0.55)
    for lado, pts in (('c', [(0, m), (w, m)]), ('b', [(0, h - m), (w, h - m)]), ('e', [(m, 0), (m, h)]), ('d', [(w - m, 0), (w - m, h)])):
        if lado not in lados: continue
        a, b = np.array(pts, float)
        q = np.linspace(0, 1, 9)[:, None]
        eixo = 1 if lado in 'cb' else 0
        linha = a * (1 - q) + b * q
        linha[:, eixo] += r.normal(0, 0.35, 9)
        risco(t, linha, larg, tinta, 0.95, fino=0.8)
    if len(lados) == 4:
        for x, y in ((0, 0), (w, 0), (0, h), (w, h)): risco(t, [(x - 2, y), (x + 2, y)], raio * 1.4, tinta, 0.95, fino=1)


def fundo(w, h, r, alto=1.0, baixo=0.78, mancha=0.05, escala=7):
    """Base pintada: clara em cima, mais escura embaixo, com manchas largas de pincel."""
    H, W = h * X2, w * X2
    yy = np.linspace(0, 1, H)[:, None]
    fx, fy = np.fft.fftfreq(W) * W, np.fft.fftfreq(H) * H * W / H
    f = np.hypot(*np.meshgrid(fx, fy))
    n = np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(H, W))) * np.exp(-(f / escala) ** 2)))
    n = np.round(n / n.std() * 1.5) / 1.5  # degraus: pincelada, e não neblina
    k = alto + (baixo - alto) * yy ** 1.4 + mancha * n
    t = np.repeat(k[..., None], 3, 2)
    t *= 1 + np.array((0.02, 0, -0.04)) * (1 - yy[..., None])  # luz quente em cima
    return np.clip(t, 0, 1)


def tabua(w, h, r, no=False):
    t = fundo(w, h, r, 1.0, 0.76, 0.05)
    for i in range(6):
        y = (i + 0.5 + r.uniform(-0.25, 0.25)) * h / 6
        x0 = r.uniform(0, 0.35) * w; x1 = x0 + r.uniform(0.3, 0.75) * w
        risco(t, onda(r, x0, min(x1, w - 6), y, h * 0.011), r.uniform(1.0, 2.2), forca=r.uniform(0.35, 0.7))
        if i % 2: risco(t, onda(r, x0 + 12, min(x1, w - 8), y + 2.2, h * 0.008), 1.3, CLARO, 0.35)
    if no:
        cx, cy = r.uniform(0.3, 0.7) * w, r.uniform(0.4, 0.6) * h
        a = np.linspace(0, 2 * np.pi, 24)
        for k, e in ((0.2, 1.7), (0.11, 1.4), (0.04, 3)): risco(t, np.stack([cx + np.cos(a) * h * k * 1.8, cy + np.sin(a) * h * k], 1), e, forca=0.75, fino=0.6)
    for x in (4, w - 4):  # rachas nas pontas
        for _ in range(2):
            y = r.uniform(0.2, 0.8) * h
            risco(t, [(x, y), (x + np.sign(w / 2 - x) * r.uniform(8, 26), y + r.uniform(-2, 2))], 2, forca=0.8)
    if w > 300:
        for x in (11, w - 11):
            for y in (h * 0.28, h * 0.72): risco(t, [(x - 1.2, y), (x + 1.2, y)], 4.4, forca=0.9, fino=1); risco(t, [(x - 1.4, y - 1.3), (x, y - 1.5)], 1.3, CLARO, 0.8)
    contorno(t, r)
    return t


def bloco(w, h, r, borda=True):
    t = fundo(w, h, r, 1.0, 0.76, 0.07, 5)
    for _ in range(3):  # lascas
        x, y = r.uniform(0.12, 0.8) * w, r.uniform(0.2, 0.8) * h
        a, c = r.uniform(-0.8, 0.8), r.uniform(0.1, 0.24) * w
        risco(t, [(x, y), (x + np.cos(a) * c * 0.5, y + np.sin(a) * c * 0.5 + 2), (x + np.cos(a) * c, y + np.sin(a) * c)], 1.9, forca=0.65)
        risco(t, [(x + 1, y + 2.6), (x + np.cos(a) * c * 0.8, y + np.sin(a) * c * 0.8 + 3)], 1.5, CLARO, 0.45)
    for i in range(5):  # hachura na sombra, embaixo à direita
        x = w * 0.96 - i * 6
        risco(t, [(x, h * (0.66 + 0.03 * i)), (x - h * 0.16, h * 0.95)], 1.3, forca=0.5)
    for _ in range(7): x, y = r.uniform(0.08, 0.92) * w, r.uniform(0.12, 0.88) * h; risco(t, [(x - 0.7, y), (x + 0.7, y)], r.uniform(1.4, 2.4), forca=0.5, fino=1)
    if borda: contorno(t, r, 5.5, raio=8)
    return t


def rachado(w, h, r, n, torto, larg=0.02):
    """Lascas de um mosaico torto, cada uma num tom, com fenda a tinta. Emenda na horizontal."""
    H, W = h * X2, w * X2
    yy, xx = np.mgrid[0:H, 0:W]; xx = xx / W; yy = yy / W
    def ruido(c):
        f = np.hypot(*np.meshgrid(np.fft.fftfreq(W) * W, np.fft.fftfreq(H) * W))
        x = np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(H, W))) * np.exp(-(f / c) ** 2))); return x / x.std()
    qx, qy = xx + ruido(7) * torto, yy + ruido(7) * torto
    p = r.random((n, 2)) * (1, h / w * 1.1)
    d = np.stack([np.hypot((qx - a + 0.5) % 1 - 0.5, qy - b) for a, b in p]); dono = d.argmin(0); d.sort(0)
    vao = d[1] - d[0]
    gy, gx = np.gradient(vao); vao = vao / np.maximum(np.hypot(gx, gy) * W, 0.6)  # distância até a fenda, para ela não virar borrão
    t = np.repeat((0.84 + r.normal(0, 0.07, n)[dono] + 0.05 * np.round(ruido(16)))[..., None], 3, 2)
    fio = larg * (0.55 + 0.45 * np.clip(ruido(9), -1, 1))
    t += (0.16 * ((vao > fio) & (vao < fio + larg * 0.8)))[..., None]
    k = np.clip((fio - vao) / larg * 6, 0, 0.9)[..., None]
    return np.clip(t, 0, 1) * (1 - k) + TINTA * k


def quadros():
    r = np.random.default_rng(21)
    q = {f'tabua{i}': tabua(512, 72, r, i % 2 == 0) for i in range(6)}
    q |= {f'curta{i}': tabua(128, 128, r, i == 1) for i in range(3)}
    q |= {f'bloco{i}': bloco(170, 112, r) for i in range(6)}
    a = np.linspace(0, 2 * np.pi, 40)
    t = fundo(128, 128, r, 1, 0.88)  # topo de tora, com os anéis
    for k in (10, 19, 28, 38, 47): risco(t, np.stack([64 + np.cos(a) * (k + np.sin(a * 3) * 1.5), 64 + np.sin(a) * k], 1), 1.7, forca=0.6, fino=0.5)
    for b in (0.4, 2.5, 4.4): risco(t, [(64 + np.cos(b) * 12, 64 + np.sin(b) * 12), (64 + np.cos(b) * 55, 64 + np.sin(b) * 55)], 2.2, forca=0.75)
    risco(t, np.stack([64 + np.cos(a) * 61, 64 + np.sin(a) * 61], 1), 5, fino=1); q['tora'] = t
    for nome, w in (('metal0', 256), ('metal1', 128)):  # brilho em faixa, reflexo embaixo e riscos
        t = fundo(w, 128, r, 0.86, 0.62, 0.02)
        y = np.linspace(0, 1, 256)[:, None, None]
        t += 0.3 * np.exp(-((y - 0.24) / 0.09) ** 2) + 0.14 * np.exp(-((y - 0.86) / 0.05) ** 2)
        for _ in range(w // 32): x = r.uniform(0.05, 0.8) * w; risco(t, [(x, 128 * r.uniform(0.5, 0.72))] + [(x + r.uniform(14, 34), 128 * r.uniform(0.5, 0.74))], 1.5, forca=0.45)
        for _ in range(4): x = r.uniform(0.05, 0.8) * w; risco(t, [(x, 26), (x + r.uniform(10, 40), 26)], 2.2, CLARO, 0.8)
        contorno(t, r, 5.5); q[nome] = np.clip(t, 0, 1)
    yy, xx = np.mgrid[0:256, 0:256] / 128 - 1  # bola: luz em cima à esquerda, meia-lua de sombra embaixo
    t = np.repeat((1 - 0.26 * np.clip((np.hypot(xx + 0.25, yy + 0.35) - 0.55) / 0.25, 0, 1))[..., None], 3, 2)
    for i in range(7): b = 0.25 + i * 0.16; risco(t, [(64 + np.cos(b) * 46, 64 + np.sin(b) * 46), (64 + np.cos(b) * 58, 64 + np.sin(b) * 58)], 2, forca=0.5)
    t = np.where((np.hypot((xx + 0.34) / 1.3, yy + 0.45) < 0.17)[..., None], 1.0, t); q['bola'] = t
    # parede de pedra: três fiadas que emendam na volta da torre
    t = fundo(512, 224, r, 1, 0.9, 0.0) * 0.3
    for f in range(3):
        cortes = np.sort((np.arange(6) + 0.5 * (f % 2) + r.uniform(-0.14, 0.14, 6)) / 6 * 512).astype(int)
        y0, y1 = [round(k * 224 / 3) for k in (f, f + 1)]
        for i in range(6):
            x0, larg = cortes[i], (cortes[(i + 1) % 6] - cortes[i]) % 512
            b = bloco(int(larg), y1 - y0, r) * r.uniform(0.86, 1)
            ix = (np.arange(larg * X2) + x0 * X2) % 1024
            t[y0 * X2:y1 * X2, ix] = b
    q['alvenaria'] = t
    t = fundo(384, 128, r, 0.98, 0.8)  # barril: dez aduelas em pé
    for i in range(10):
        x = (i + 0.5) * 38.4
        t[:, round(i * 38.4) * X2:round((i + 1) * 38.4) * X2] *= r.uniform(0.86, 1.04)
        for _ in range(3): xx0 = x + r.uniform(-13, 13); y0 = r.uniform(6, 50); risco(t, [(xx0, y0), (xx0 + r.uniform(-1.5, 1.5), y0 + r.uniform(25, 65))], 1.6, forca=0.5)
    for i in range(11): risco(t, [(i * 38.4, 0), (i * 38.4, 128)], 5, fino=1)
    contorno(t, r, 4, lados='cb'); q['aduela'] = np.clip(t, 0, 1)
    t = fundo(256, 64, r, 1, 0.8, 0.03)
    for i in range(5): x = 20 + i * 50; risco(t, [(x, 46), (x + 22, 47)], 1.6, forca=0.35)
    contorno(t, r, 4, lados='cb'); q['faixa'] = t
    t = fundo(256, 64, r, 1, 0.72, 0)  # corda torcida, que emenda
    for i in range(-2, 9):
        x = i * 32
        risco(t, [(x, 66), (x + 9, 44), (x + 30, 20), (x + 40, -2)], 4.5, fino=1)
        for k in (10, 19): risco(t, [(x + k, 62), (x + k + 9, 42), (x + k + 26, 18)], 1.4, forca=0.5)
    q['corda'] = t
    t = fundo(384, 128, r, 1, 0.8, 0.05, 10)  # palha
    for _ in range(190):
        x, y, c = r.uniform(0, 384), r.uniform(-20, 110), r.uniform(18, 50)
        risco(t, [(x, y), (x + r.uniform(-3, 3), y + c * 0.6), (x + r.uniform(-7, 7), y + c)], r.uniform(1.2, 2.2), TINTA if r.random() < 0.55 else CLARO, r.uniform(0.35, 0.75))
    for i in range(40): x = i * 9.8; risco(t, [(x, 128), (x + 5, 116 - r.uniform(0, 8)), (x + 10, 128)], 3, forca=0.9)
    contorno(t, r, 3, lados='c'); q['palha'] = t
    q['lasca'] = rachado(512, 328, r, 46, 0.012, 0.009)
    AZUL = np.array((0.2, 0.42, 0.6))
    for i in range(1):  # face de cristal
        t = fundo(164, 164, r, 1, 0.84, 0.02)
        for k in range(4): x = 20 + k * 30 + r.uniform(-6, 6); risco(t, [(x, 30 + r.uniform(0, 50)), (x + r.uniform(20, 40), 8 + r.uniform(0, 20))], 2.6, CLARO * 1.0 if k % 2 else AZUL, 0.5)
        for k in range(3): x, y = r.uniform(20, 120), r.uniform(70, 140); risco(t, [(x, y), (x + 9, y - 14), (x + 24, y - 20)], 1.7, AZUL, 0.55)
        contorno(t, r, 7, AZUL); q[f'gelo{i}'] = t
    t = fundo(184, 164, r, 1, 0.86, 0.03)
    for _ in range(4): x, y = r.uniform(15, 150), r.uniform(20, 130); risco(t, [(x, y), (x + 7, y + 8), (x + 5, y + 17), (x + 13, y + 26)], 1.7, forca=0.55)
    for i in range(8): risco(t, [(130 + i * 6, 150 - i * 2), (120 + i * 6, 162 - i * 2)], 1.4, forca=0.4)
    q['osso'] = t
    t = fundo(164, 164, r, 1, 0.9, 0.02)  # rosto da caveira: olhos fundos e zangados, nariz e dentes
    yy, xx = np.mgrid[0:328, 0:328] / 2
    for s in (-1, 1):
        x, y = xx - 82 - s * 32, yy - 78
        x, y = x * 0.94 + s * y * 0.34, y * 0.94 - s * x * 0.34  # cantos de dentro mais baixos
        d = np.hypot(x / 23, y / 21)
        t *= (1 - 0.3 * np.exp(-((np.maximum(d, 1) - 1) / 0.16) ** 2))[..., None]
        k = np.clip((1.02 - d) * 12, 0, 1)[..., None]
        t = t * (1 - k) + np.array((0.09, 0.05, 0.05)) * k
        risco(t, [(82 + s * 9, 66), (82 + s * 32, 51), (82 + s * 58, 54)], 5)
        for i in range(5): risco(t, [(82 + s * (44 + i * 5), 108 - i * 3), (82 + s * (36 + i * 5), 121 - i * 3)], 1.7, forca=0.6)
        risco(t, [(82 + s * 8, 113), (82, 95)], 7, fino=0.7)
    risco(t, [(38, 121), (60, 126), (82, 127), (104, 126), (126, 121)], 3)
    risco(t, [(40, 143), (82, 147), (124, 143)], 3.2)
    for i in range(7): risco(t, [(49 + i * 11, 126), (49 + i * 11, 161)], 3, fino=0.6)
    risco(t, [(98, 4), (92, 16), (101, 25), (95, 38)], 2.4)
    risco(t, [(101, 25), (111, 30)], 1.8)
    q['rosto'] = t
    t = fundo(256, 164, r, 1, 0.84, 0.03)  # pano: dobras
    for _ in range(9): x = r.uniform(8, 240); risco(t, [(x, r.uniform(4, 50)), (x + r.uniform(-5, 5), r.uniform(70, 110)), (x + r.uniform(-10, 10), r.uniform(120, 160))], 1.9, forca=0.4)
    contorno(t, r, 11); q['pano'] = t
    t = fundo(128, 164, r, 1, 0.8, 0.07, 6)  # pele de polvo: pintas e pregas
    for _ in range(12): x, y = r.uniform(6, 122), r.uniform(6, 158); risco(t, [(x - 1.5, y), (x + 1.5, y)], r.uniform(2, 5), forca=0.35, fino=1)
    for i in range(6): risco(t, [(0, 14 + i * 27), (30, 18 + i * 27)], 2.2, forca=0.5)
    q['pele'] = t
    t = fundo(128, 82, r, 1, 0.86, 0.03)
    for i in range(3): risco(t, [(84 + i * 9, 62), (74 + i * 9, 76)], 1.4, forca=0.35)
    q['liso'] = t; q['nada'] = np.ones((164, 256, 3))
    return q


def desenhar():
    import bpy
    folha = np.ones((LADO, LADO, 4), np.float32)
    q = quadros()
    for nome, (x, y, w, h) in LUGAR.items():
        t = q[nome]; assert t.shape == (h * X2, w * X2, 3), (nome, t.shape)
        folha[y:y + h, x:x + w, :3] = t.reshape(h, X2, w, X2, 3).mean((1, 3))
    i = bpy.data.images.new('traco', LADO, LADO); i.pixels = np.clip(folha[::-1], 0, 1).ravel()
    i.file_format = 'WEBP'; i.filepath_raw = str(FIGURA); i.save(quality=84)
    print('TRAÇO', FIGURA.stat().st_size // 1024, 'KB')


if __name__ == '__main__': desenhar()
