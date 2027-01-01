"""Os 16 piratas do Maré de Saque, modelados um por um a partir das figuras de referência.

Todos têm 1 de altura, olham para -Y (no glTF, +Z), pisam na origem e usam o mesmo esqueleto e as mesmas animações.
`fino` = 1 é a miniatura da mesa; 2 dobra as curvas e liga os detalhes pequenos, para os vídeos.
"""
import math

from mathutils import Matrix, Vector

from malha import Malha

OURO, PRATA, COURO, COURO2, CREME, PRETO, BRANCO, VERMELHO = '#d2a23a', '#c9d2d8', '#6b4424', '#4a2d17', '#efe3c6', '#221c1a', '#f7f3ea', '#b5312a'
BOTA, CALCA, MADEIRA, BOCA, ACO = '#7a4a26', '#2b2623', '#9a6a3a', '#4a1d18', '#dfe6ea'
T = 2 * math.pi

# esqueleto único: nome → (início, fim, pai). Esquerda do personagem é +X.
OSSOS = {'raiz': ((0, 0, 0), (0, 0, 0.1), None), 'quadril': ((0, 0, 0.30), (0, 0, 0.40), 'raiz'),
         'tronco': ((0, 0, 0.40), (0, 0, 0.62), 'quadril'), 'cabeca': ((0, 0, 0.62), (0, 0, 0.95), 'tronco')}
for _s, _l in ((1, 'e'), (-1, 'd')):
    OSSOS |= {f'braco_{_l}': ((_s * 0.205, 0, 0.57), (_s * 0.245, 0, 0.45), 'tronco'), f'antebraco_{_l}': ((_s * 0.245, 0, 0.45), (_s * 0.28, 0, 0.33), f'braco_{_l}'),
              f'coxa_{_l}': ((_s * 0.088, 0, 0.30), (_s * 0.088, 0, 0.17), 'quadril'), f'canela_{_l}': ((_s * 0.088, 0, 0.17), (_s * 0.088, 0, 0), f'coxa_{_l}')}


def escuro(cor, k=0.7):
    return '#' + ''.join(f'{int(int(cor[i:i + 2], 16) * k):02x}' for i in (1, 3, 5))


def mistura(baixo, cima, z0, z1):
    return lambda v: {baixo: 1.0} if v.z <= z0 else {cima: 1.0} if v.z >= z1 else {baixo: (z1 - v.z) / (z1 - z0), cima: (v.z - z0) / (z1 - z0)}


class Boneco(Malha):
    """Malha que também guarda de qual osso cada vértice é."""

    def __init__(self, nome, fino=1):
        super().__init__(nome)
        self.pesos, self.osso, self.fino = [], 'tronco', fino

    def _por(self, verts, faces, cor, **k):
        n = len(self.v)
        k.setdefault('liso', True)
        super()._por(verts, faces, cor, **k)
        self.pesos += [self.osso(v) if callable(self.osso) else {self.osso: 1.0} for v in self.v[n:]]

    def bola(self, c, r, cor, lados=10, aneis=6, giro=None, **k):
        a = aneis * self.fino
        perfil = [(math.sin(math.pi * i / a), -math.cos(math.pi * i / a)) for i in range(a + 1)]
        self.torno(perfil, cor, lados=lados * self.fino, m=Matrix.Translation(c) @ (giro or Matrix()) @ Matrix.Diagonal((*r, 1)), **k)

    def domo(self, p, n, r, cor, lados=8, aneis=2, **k):
        """Meia bola colada em p, olhando para n: r = (largura, altura, relevo)."""
        a = aneis * self.fino
        perfil = [(math.cos(math.pi / 2 * i / a), math.sin(math.pi / 2 * i / a)) for i in range(a + 1)]
        giro = Vector(n).to_track_quat('Z', 'Y').to_matrix().to_4x4()
        self.torno(perfil, cor, lados=lados * self.fino, m=Matrix.Translation(p) @ giro @ Matrix.Diagonal((*r, 1)), **k)

    def casca(self, perfil, cor, lados=12, m=None, dentro=None):
        """Torno com cor por (anel, ângulo até a frente); cor None abre um vão e `dentro` pinta o avesso."""
        lados *= self.fino
        vs = [(r * math.cos(T * j / lados), r * math.sin(T * j / lados), z) for r, z in perfil for j in range(lados)]
        fs, cs = [], []
        for i in range(len(perfil) - 1):
            for j in range(lados):
                d = abs(((j + 0.5) / lados - 0.75 + 0.5) % 1 - 0.5) * T
                c = cor(i, d, (j + 0.5) / lados) if callable(cor) else cor
                if c is None: continue
                n = (j + 1) % lados
                q = [i * lados + j, i * lados + n, (i + 1) * lados + n, (i + 1) * lados + j]
                if perfil[i][0] < 1e-4: q.pop(1)
                elif perfil[i + 1][0] < 1e-4: q.pop(2)
                fs.append(q)
                cs.append(c)
        self._por(vs, fs, lambda i: cs[i], m=m)
        if dentro: self._por([(x * 0.97, y * 0.97, z) for x, y, z in vs], [f[::-1] for f in fs], dentro, m=m)

    def dupla(self, pts, cor):
        """Folha de pontos [linha][coluna] visível dos dois lados: abas, caudas de lenço, penas."""
        n, c = len(pts), len(pts[0])
        fs = [(i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j) for i in range(n - 1) for j in range(c - 1)]
        tom = (lambda q: cor(q // (c - 1), q % (c - 1))) if callable(cor) else cor
        vs = [p for l in pts for p in l]
        self._por(vs, fs, tom)
        self._por(vs, [f[::-1] for f in fs], tom)

    def cano(self, pts, raios, cor, lados=6, **k):
        self.tubo(pts, raios, cor, lados=lados * self.fino, **k)

    def fita(self, pts, larg, cor, lado=(1, 0, 0)):
        """Tira de pano ao longo de pontos."""
        l = Vector(lado)
        self.dupla([[Vector(p) - l * w / 2, Vector(p) + l * w / 2] for p, w in zip(pts, larg if hasattr(larg, '__len__') else [larg] * len(pts))], cor)


def montar(e, fino=1):
    """Monta um personagem a partir da ficha `e`."""
    b = Boneco(e['nome'], fino)
    g = lambda k, padrao=None: e.get(k, padrao)
    pele, cab = e['pele'], g('cabelo_cor', '#3a2a20')
    larg, barriga, kc = g('larg', 1.0), g('barriga', 1.0), g('cabeca', 1.0)
    kc *= 1.12
    C = Vector((0, 0, 0.61 + 0.155 * kc))
    R = Vector((0.165, 0.148, 0.15)) * kc
    H = lambda x, y, z: C + Vector((x, y, z)) * kc
    K = lambda *r: tuple(x * kc for x in r)

    def F(ax, el, fora=0.0):
        """Ponto e normal no rosto: ax para a esquerda do personagem, el para cima."""
        d = Vector((math.sin(ax) * math.cos(el), -math.cos(ax) * math.cos(el), math.sin(el)))
        p = C + Vector((d.x * R.x, d.y * R.y, d.z * R.z))
        n = Vector((d.x / R.x, d.y / R.y, d.z / R.z)).normalized()
        return p + n * fora * kc, n

    # ── pernas e botas ──────────────────────────────────────────────
    calca, bota = g('calca', CALCA), g('bota', BOTA)
    for s, l in ((1, 'e'), (-1, 'd')):
        b.osso = mistura(f'canela_{l}', f'coxa_{l}', 0.15, 0.19)
        kp = g('perna', 1.0)
        perfil = [(0, 0.345), (0.084 * kp, 0.33), (0.08 * kp, 0.215), (0.104, 0.224), (0.108, 0.19), (0.088, 0.176), (0.082, 0.06), (0.088, 0.02), (0.07, 0.0), (0, 0)][::-1]
        cores = [escuro(bota, 0.6), bota, bota, bota, g('bota_punho', escuro(bota, 0.85)), g('bota_punho', escuro(bota, 0.85)), calca, calca, calca]
        b.torno(perfil, cores, lados=8 * fino, m=Matrix.Translation((s * 0.088, 0, 0)))
        b.osso = f'canela_{l}'
        b.bola((s * 0.094, -0.065, 0.048), (0.084, 0.125, 0.048), bota, lados=8, aneis=4)
        b.bola((s * 0.094, -0.06, 0.018), (0.088, 0.135, 0.02), escuro(bota, 0.6), lados=8, aneis=2)
        b.caixa((s * 0.094, -0.165, 0.078), (0.042, 0.014, 0.026), g('bota_fivela', OURO), liso=False)

    # ── tronco ──────────────────────────────────────────────────────
    camisa, colete = g('camisa', CREME), g('colete')
    chaves = [(0.27, 0.0), (0.285, 0.8), (0.33, 1.0 * barriga), (0.385, 0.93 * barriga * g('cintura', 1.0)), (0.5, 1.02 * larg), (0.57, 0.98 * larg), (0.605, 0.5), (0.625, 0.0)]

    def raio(z):
        for (z0, r0), (z1, r1) in zip(chaves, chaves[1:]):
            if z <= z1: return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        return 0.0
    rx, ry = 0.165, 0.118 * (1 + (barriga - 1) * 0.9)
    zs = [0.27, 0.285, 0.31, 0.335, 0.36, 0.385, 0.415, 0.445, 0.475, 0.505, 0.54, 0.57, 0.605, 0.625]
    listras = g('listras')

    def cor_tronco(i, d, _):
        z = (zs[i] + zs[i + 1]) / 2
        if z < 0.345: return calca
        if g('avental') and d < 1.0 and z < 0.56: return g('avental')
        if colete and d > (0.42 if z > 0.44 else 0.2) and z < 0.6: return colete
        if g('corpete') and z < 0.5: return g('corpete')
        if listras and i % 2: return listras
        if g('decote') and d < 0.26 and z > 0.55: return pele
        return camisa
    b.osso = mistura('quadril', 'tronco', 0.33, 0.41)
    tm = Matrix.Diagonal((rx, ry, 1, 1))
    b.casca([(raio(z), z) for z in zs], cor_tronco, lados=12, m=tm)
    cinto_z, rc = 0.362, raio(0.362)
    if g('faixa'):
        b.torno([(rc * 1.03, 0.335), (rc * 1.1, 0.345), (rc * 1.1, 0.385), (rc * 1.03, 0.395)], g('faixa'), lados=12 * fino, m=tm)
        b.osso = 'quadril'
        s = g('faixa_lado', 1)
        b.bola((s * rx * rc * 0.8, -ry * rc * 0.85, 0.355), (0.03, 0.025, 0.028), g('faixa'), lados=6, aneis=3)
        b.fita([(s * rx * rc * 0.82, -ry * rc * 0.95, 0.35), (s * rx * rc * 0.9, -ry * rc * 1.12, 0.27), (s * rx * rc * 0.86, -ry * rc * 1.1, 0.2)], [0.045, 0.06, 0.05], g('faixa_ponta', g('faixa')))
        b.osso = mistura('quadril', 'tronco', 0.33, 0.41)
    if g('cinto', COURO):
        b.torno([(rc * 1.08, 0.35), (rc * 1.14, 0.352), (rc * 1.14, 0.376), (rc * 1.08, 0.378)], g('cinto', COURO), lados=12 * fino, m=tm)
        b.caixa((0, -ry * rc * 1.14, 0.364), (0.052, 0.014, 0.042), g('fivela', OURO), liso=False)
        if fino > 1: b.caixa((0, -ry * rc * 1.15, 0.364), (0.03, 0.014, 0.022), g('cinto', COURO), liso=False)
    for s in g('bolsas', ()):
        b.osso = 'quadril'
        b.caixa((s * rx * rc * 0.95, -ry * rc * 0.55, 0.325), (0.055, 0.04, 0.06), COURO, chanfro=0.1, giro=(0, 0, -s * 0.5))
    b.osso = 'tronco'
    if g('bandoleira'):
        bz, bk = 0.475, raio(0.475)
        giro = Matrix.Translation((0, 0, bz)) @ Matrix.Rotation(g('bandoleira_giro', -0.62), 4, 'Y') @ Matrix.Diagonal((rx * bk * 1.12, ry * bk * 1.1, 1, 1))
        b.torno([(1.0, -0.018), (1.07, -0.018), (1.07, 0.018), (1.0, 0.018)], g('bandoleira'), lados=12 * fino, m=giro)
        b.caixa(giro @ Vector((0, -1.09, 0)), (0.045, 0.014, 0.05), g('fivela_peito', OURO), liso=False, giro=(0, -0.62, 0))
        if g('cartuchos'):
            for i in range(-3, 4):
                a = -T / 4 + i * 0.27
                if i: b.cano([giro @ Vector((1.1 * math.cos(a), 1.1 * math.sin(a), -0.02)), giro @ Vector((1.1 * math.cos(a), 1.1 * math.sin(a), 0.025))], 0.011, OURO, lados=5)
    if g('lenco_pescoco'):
        b.torno([(0.5, 0.585), (0.62, 0.6), (0.5, 0.625)], g('lenco_pescoco'), lados=10 * fino, m=tm)
        b.bola((0, -0.068, 0.585), (0.03, 0.02, 0.022), g('lenco_pescoco'), lados=6, aneis=3)
        b.fita([(-0.01, -0.075, 0.58), (-0.03, -0.092, 0.52)], [0.04, 0.012], g('lenco_pescoco'))
        b.fita([(0.01, -0.075, 0.58), (0.035, -0.09, 0.53)], [0.04, 0.012], g('lenco_pescoco'))
    if g('jabot'):
        for i, z in enumerate((0.595, 0.56, 0.53)): b.bola((0, -ry * raio(z) - 0.008, z), (0.05 - i * 0.008, 0.022, 0.024), g('jabot'), lados=8, aneis=3)
    if g('colar'):
        b.torno([(0.55, 0.588), (0.6, 0.592), (0.55, 0.6)], OURO, lados=10 * fino, m=Matrix.Translation((0, -0.012, -0.03)) @ Matrix.Rotation(0.35, 4, 'X') @ tm)
        b.domo((0, -ry * raio(0.55) - 0.004, 0.545), (0, -1, 0.1), (0.02, 0.02, 0.01), g('colar'), mat='luz' if g('colar_brilha') else 'solido')

    # ── casaco ──────────────────────────────────────────────────────
    casaco, galao = g('casaco'), g('galao', OURO)
    if casaco:
        fim = g('casaco_fim', 0.2)
        pz = [fim, fim + 0.05, 0.3, 0.345, 0.39, 0.45, 0.51, 0.565, 0.6, 0.618]
        pr = [1.42, 1.34, 1.24, 1.16, 1.1 * max(raio(0.39), 0.9), 1.1 * raio(0.45), 1.1 * raio(0.51), 1.1 * raio(0.565), 0.7, 0.45]
        vao = g('casaco_vao', 0.5)

        def cor_casaco(i, d, _):
            z = (pz[i] + pz[i + 1]) / 2
            if d < vao * (1.0 if z < 0.4 else 0.75 if z < 0.52 else 0.45): return None
            if d < vao + 0.17 or i == 0: return galao
            return casaco
        b.osso = mistura('quadril', 'tronco', 0.33, 0.41)
        b.casca(list(zip(pr, pz)), cor_casaco, lados=16, m=Matrix.Diagonal((rx * 1.06, ry * 1.12, 1, 1)), dentro=escuro(casaco, 0.55))
        b.osso = 'tronco'
        if fino > 1:
            for s in (1, -1):
                for z in (0.42, 0.47, 0.52): b.bola((s * rx * 1.1 * raio(z) * 0.74, -ry * 1.16 * raio(z) * 0.72, z), (0.011, 0.008, 0.011), galao, lados=5, aneis=2)
        if g('dragonas'):
            for s in (1, -1):
                b.bola((s * 0.2 * larg, 0, 0.612), (0.075, 0.07, 0.024), galao, lados=8, aneis=3)
                b.torno([(0.066, 0.57), (0.075, 0.602)], escuro(galao, 0.85), lados=8 * fino, m=Matrix.Translation((s * 0.2 * larg, 0, 0)))

    # ── braços ──────────────────────────────────────────────────────
    manga, luva = g('manga', 'longa'), g('luva')
    for s, l in ((1, 'e'), (-1, 'd')):
        b.osso = mistura(f'antebraco_{l}', f'braco_{l}', 0.43, 0.47)
        dx = s * 0.205 * (larg - 1)
        o, c, m = (Vector(p) + Vector((dx * k, 0, 0)) for p, k in ((OSSOS[f'braco_{l}'][0], 1), (OSSOS[f'braco_{l}'][1], 0.6), (OSSOS[f'antebraco_{l}'][1], 0.3)))
        kb = g('braco', 1.0)
        tecido = casaco or camisa
        if manga == 'nua' or (manga == 'curta'):
            pts, rs = [o + Vector((0, 0, 0.02)), o.lerp(c, 0.5), c, c.lerp(m, 0.55), m], [0.064 * kb, 0.07 * kb, 0.06 * kb, 0.062 * kb, 0.048 * kb]
            cs = [camisa if manga == 'curta' else pele, pele, luva or pele, luva or pele]
        else:
            pts, rs = [o + Vector((0, 0, 0.02)), o.lerp(c, 0.5), c, c.lerp(m, 0.6), c.lerp(m, 0.82), m], [0.062, 0.066, 0.064, 0.074 if not casaco else 0.066, 0.078 if casaco else 0.05, 0.046]
            cs = [tecido, tecido, tecido, g('punho', galao if casaco else tecido), pele if manga == 'arregacada' else g('punho_renda', tecido)]
            if manga == 'arregacada': cs[2], cs[3] = camisa, pele
        n = 6 * fino
        b.cano(pts, rs, lambda i: cs[min(i // n, len(cs) - 1)], lados=6)
        b.osso = f'antebraco_{l}'
        b.bola(m + Vector((s * 0.008, -0.004, -0.028)), (0.054, 0.058, 0.06), g('mao', pele), lados=8, aneis=4)
        if fino > 1: b.bola(m + Vector((-s * 0.03, -0.045, -0.025)), (0.02, 0.028, 0.03), g('mao', pele), lados=6, aneis=3)
    MD, ME = Vector((-0.288, -0.014, 0.3)), Vector((0.288, -0.014, 0.3))

    # ── cabeça ──────────────────────────────────────────────────────
    b.osso = 'cabeca'
    b.bola(C, R, pele, lados=14, aneis=8)
    b.bola(H(0, -0.03, -0.055), K(0.135, 0.115, 0.1), pele, lados=12, aneis=5)  # bochechas e queixo
    for s in (1, -1):
        if not g('capuz'):
            b.bola(H(s * 0.158, 0.012, -0.02), K(0.024, 0.03, 0.04), escuro(pele, 0.92), lados=6, aneis=4)
            if g('brinco') and (g('brinco') == 2 or s == 1): b.torno([(0.016, -0.006), (0.024, 0), (0.016, 0.006)], OURO, lados=8 * fino, m=Matrix.Translation(H(s * 0.172, 0.0, -0.075)) @ Matrix.Rotation(T / 4, 4, 'Y'))
    tapa = g('tapa_olho', 0)
    olho, sob = g('olho', '#5a3a22'), g('sobrancelha', escuro(cab, 0.8))
    for s in (1, -1):
        ax = s * 0.36
        if tapa == s:
            p, n = F(ax, -0.02, 0.004)
            b.domo(p, n, K(0.047, 0.05, 0.016), PRETO)
        else:
            p, n = F(ax, -0.03)
            b.domo(p - n * 0.004, n, K(0.04, 0.046, 0.014), BRANCO, lados=10)
            p, n = F(ax * 0.95, -0.045, 0.006)
            b.domo(p, n, K(0.026, 0.031, 0.009), olho)
            b.domo(p + n * 0.006 * kc, n, K(0.014, 0.018, 0.006), '#120c0a')
            p, n = F(ax * 0.95 + 0.05, 0.02, 0.016)
            b.domo(p, n, K(0.007, 0.008, 0.003), BRANCO, lados=5, aneis=1)
            if g('cilios'):
                b.cano([F(ax - s * 0.2, 0.08, 0.012)[0], F(ax, 0.17, 0.016)[0], F(ax + s * 0.22, 0.12, 0.012)[0], F(ax + s * 0.3, 0.17, 0.014)[0]], [0.004 * kc, 0.008 * kc, 0.007 * kc, 0.002], '#1a1210', lados=4)
        bravo = g('bravo', 0)
        b.cano([F(ax - s * 0.24, 0.3 - bravo * 0.1, 0.012)[0], F(ax, 0.36, 0.016)[0], F(ax + s * 0.26, 0.29 + bravo * 0.05, 0.012)[0]], [x * kc * g('sobrancelha_k', 1) for x in (0.011, 0.014, 0.006)], sob, lados=5)
    p, n = F(0, -0.2)
    b.bola(p + n * 0.012 * kc, K(*g('nariz', (0.027, 0.026, 0.024))), g('nariz_cor', escuro(pele, 0.9)), lados=8, aneis=4)
    if g('bochecha'):
        for s in (1, -1): b.domo(F(s * 0.75, -0.3)[0], F(s * 0.75, -0.3)[1], K(0.03, 0.024, 0.004), g('bochecha'), lados=8, aneis=1)
    if g('sardas') and fino > 1:
        for s in (1, -1):
            for dx, dy in ((0.5, -0.22), (0.62, -0.18), (0.58, -0.3)): b.domo(F(s * dx, dy, 0.001)[0], F(s * dx, dy)[1], K(0.005, 0.005, 0.002), '#b5703f', lados=5, aneis=1)
    if g('fuligem'):
        for dx, dy in ((0.8, -0.1), (-0.7, -0.35), (0.2, 0.25)): b.domo(F(dx, dy, 0.001)[0], F(dx, dy)[1], K(0.03, 0.022, 0.003), escuro(pele, 0.6), lados=7, aneis=1)

    # barba e boca
    barba, bc = g('barba'), g('barba_cor', cab)
    frente = 0.0
    if barba in ('cheia', 'longa'):
        b.bola(H(0, -0.05, -0.125), K(0.135, 0.105, 0.105), bc, lados=12, aneis=6)
        for s in (1, -1): b.bola(H(s * 0.125, -0.02, -0.045), K(0.04, 0.07, 0.09), bc, lados=6, aneis=4)
        frente = 0.03
        if barba == 'longa':
            for x in (-0.055, 0, 0.055): b.cano([H(x, -0.12, -0.17), H(x * 1.1, -0.135, -0.27), H(x * 1.15, -0.125, -0.35)], [0.03 * kc, 0.024 * kc, 0.01 * kc], lambda i: PRATA if (i // (6 * fino)) == 1 and i % 2 else bc)
    elif barba == 'cavanhaque':
        b.bola(H(0, -0.118, -0.135), K(0.034, 0.03, 0.04), bc, lados=7, aneis=4)
    elif barba == 'rala':
        b.bola(H(0, -0.032, -0.066), K(0.139, 0.119, 0.1), escuro(pele, 0.8), lados=12, aneis=5)
    tipo = g('boca', 'sorriso')
    frente += 0.022  # o queixo passa da bola da cabeça
    p, n = F(0, -0.74 if barba in ('cheia', 'longa') else -0.58, frente)
    if tipo == 'sorriso':
        el = -0.74 if barba in ('cheia', 'longa') else -0.6  # dentes em cima e o risco do sorriso subindo nas pontas
        b.domo(F(0, el + 0.07, frente)[0], n, K(0.045, 0.017, 0.007), BRANCO, lados=10)
        b.cano([F(x, el + 0.2 * abs(x) / 0.34, frente + 0.004 - 0.006 * abs(x) / 0.34)[0] for x in (-0.34, -0.2, 0, 0.2, 0.34)], [0.003, 0.007 * kc, 0.008 * kc, 0.007 * kc, 0.003], BOCA, lados=4)
    elif tipo == 'aberta':
        b.domo(p, n, K(0.05, 0.036, 0.006), BOCA, lados=10)
        b.domo(p + Vector((0, 0, 0.018 * kc)) + n * 0.002, n, K(0.038, 0.011, 0.008), BRANCO, lados=10)
        b.domo(p - Vector((0, 0, 0.016 * kc)) + n * 0.002, n, K(0.026, 0.013, 0.007), '#d9605a', lados=8)
    else:  # linha: 'leve' sobe nas pontas, 'serio' desce
        k = 0.12 if tipo == 'leve' else -0.09
        b.cano([F(-0.22, -0.58 + k, frente - 0.002)[0], F(0, -0.6, frente + 0.004)[0], F(0.22, -0.58 + k, frente - 0.002)[0]], [0.004, 0.008 * kc, 0.004], BOCA, lados=4)
    big = g('bigode')
    if big:
        z, y = -0.062, -0.155 - (0.02 if barba in ('cheia', 'longa') else 0)
        for s in (1, -1):
            pts = {'grosso': [H(0, y, z), H(s * 0.05, y + 0.006, z - 0.014), H(s * 0.095, y + 0.03, z - 0.03), H(s * 0.12, y + 0.05, z - 0.005)],
                   'fino': [H(0, y, z), H(s * 0.045, y + 0.004, z - 0.004), H(s * 0.085, y + 0.02, z + 0.012), H(s * 0.1, y + 0.03, z + 0.04)]}[big]
            b.cano(pts, [x * kc * (1 if big == 'grosso' else 0.55) for x in (0.02, 0.022, 0.016, 0.004)], g('bigode_cor', bc), lados=5)
    if g('cicatriz') and fino > 1:
        b.cano([F(-0.55, 0.45, 0.003)[0], F(-0.5, 0.1, 0.004)[0], F(-0.52, -0.25, 0.003)[0]], 0.004, escuro(pele, 0.7), lados=4)

    # cabelo
    estilo = g('cabelo')
    if estilo in ('curto', 'longo', 'dreads', 'coque', 'preso'):
        b.bola(H(0, 0.032, 0.03), K(0.173, 0.142, 0.152), cab, lados=12, aneis=6)
    if estilo in ('baguncado', 'branco'):
        k = 1.12 if estilo == 'branco' else 1.0
        b.pedra(H(0, 0.04, 0.05), K(0.186 * k, 0.155, 0.16 * k), cab, semente=e['n'], rugas=0.22, detalhe=2 * fino, liso=True, varia=0.04)
        b.pedra(H(0, 0.09, -0.07), K(0.16 * k, 0.085, 0.12), cab, semente=e['n'] + 3, rugas=0.25, detalhe=2 * fino - 1, liso=True, varia=0.04)
        for s in (1, -1): b.pedra(H(s * 0.15, 0.0, -0.01), K(0.045 * k, 0.07, 0.09), cab, semente=e['n'] + s, rugas=0.3, detalhe=2 * fino - 1, liso=True, varia=0.04)
    if estilo == 'undercut':
        b.bola(H(0, 0.012, 0.085), K(0.12, 0.135, 0.085), cab, lados=10, aneis=5)
        b.bola(H(0, 0.03, 0.02), K(0.169, 0.14, 0.14), escuro(pele, 0.8), lados=12, aneis=6)
    if estilo in ('longo', 'preso'):
        comp = g('cabelo_comp', 1.0)
        b.pedra(H(0, 0.095, -0.1 * comp), K(0.17, 0.08, 0.17 * comp), cab, semente=e['n'], rugas=0.18, detalhe=2 * fino, liso=True, varia=0.04)
        if estilo == 'longo':
            for s in (1, -1): b.pedra(H(s * 0.15, 0.05, -0.1 * comp), K(0.042, 0.065, 0.14 * comp), cab, semente=e['n'] + s, rugas=0.25, detalhe=2 * fino - 1, liso=True, varia=0.04)
    if estilo in ('dreads', 'coque'):
        n = 11 if estilo == 'dreads' else 7
        for i in range(n):
            a = (i / (n - 1) - 0.5) * (4.4 if estilo == 'dreads' else 3.4)
            x, y = math.sin(a), math.cos(a)
            q = 0.25 + 0.06 * ((i * 7) % 3) if estilo == 'dreads' else 0.16 + 0.04 * (i % 2)
            conta = (i * 5) % 4 == 0
            b.cano([H(x * 0.15, 0.03 + y * 0.12, 0.04), H(x * 0.175, 0.035 + y * 0.135, -0.08), H(x * 0.17, 0.04 + y * 0.13, -q), H(x * 0.165, 0.03 + y * 0.125, -q - 0.05)],
                   [0.02 * kc, 0.021 * kc, 0.019 * kc, 0.012 * kc], (lambda i: g('conta', OURO) if i // (5 * fino) == 2 else cab) if conta else cab, lados=5)
        if estilo == 'coque':
            b.pedra(H(0, 0.05, 0.165), K(0.1, 0.1, 0.075), cab, semente=e['n'], rugas=0.2, detalhe=2 * fino, liso=True, varia=0.05)
    for s, x in g('trancas', ()):  # tranças caindo no peito
        b.cano([H(s * 0.13, -0.06, -0.06), H(s * 0.125, -0.095, -0.17), H(s * 0.1, -0.1, -0.27)], [0.018, 0.02, 0.008], lambda i: g('conta', VERMELHO) if i // (5 * fino) == 1 and x else cab, lados=5)

    # chapéus e lenços
    ch = g('chapeu')
    if ch in ('tricornio', 'aba'):
        cc, kh = g('chapeu_cor', '#3b2e22'), g('chapeu_k', 1.0) * 1.08
        base = Matrix.Translation(H(0, 0.012, 0.07)) @ Matrix.Rotation(g('chapeu_tomba', -0.06), 4, 'X') @ Matrix.Scale(kh * kc, 4)
        alto = 0.125 if ch == 'tricornio' else 0.14
        b.torno([(0.152, -0.01), (0.15, 0.03), (0.138, alto * 0.75), (0.1, alto), (0, alto + 0.008)], [g('chapeu_fita', cc), cc, cc, cc], lados=12 * fino, m=base @ Matrix.Diagonal((1, 0.95, 1, 1)))
        n, pts = 24 * fino, []
        for u in range(6):
            linha = []
            for j in range(n + 1):
                a = T * j / n
                q = u / 5
                if ch == 'tricornio':
                    ponta = (1 + math.cos(3 * (a + T / 4))) / 2  # 1 nas três pontas: frente e dois cantos de trás
                    r = 0.15 + q * (0.085 + 0.1 * ponta ** 1.5) - q * q * 0.06 * (1 - ponta)
                    z = q * q * 0.1 * (1 - ponta) ** 0.8 + 0.012 * q * ponta
                else:
                    lado = max(0, math.cos(a - 0.2)) ** 2  # levanta do lado esquerdo
                    r = 0.15 + q * 0.15 - q * q * 0.035 * lado
                    z = q * q * 0.07 * lado - 0.01 * q * (1 - lado)
                linha.append(base @ Vector((r * math.cos(a), r * math.sin(a), z)))
            pts.append(linha)
        b.dupla(pts, lambda i, j: g('chapeu_galao', OURO) if i == 4 and g('chapeu_galao', OURO) else cc)
        if g('pena'):
            s = g('pena_lado', 1)
            eixo = [Vector((s * 0.13, 0.02, 0.06)), Vector((s * 0.2, 0.09, 0.13)), Vector((s * 0.21, 0.19, 0.17)), Vector((s * 0.15, 0.27, 0.15)), Vector((s * 0.08, 0.31, 0.1))]
            b.dupla([[base @ (p + Vector((0, 0, w * k))) for p, w in zip(eixo, (0.012, 0.04, 0.05, 0.04, 0.008))] for k in (-1, 0, 1)], g('pena'))
            b.cano([base @ p for p in eixo], [0.006, 0.006, 0.005, 0.004, 0.002], escuro(g('pena'), 0.85), lados=4)
    if ch == 'bandana' or g('lenco'):
        lc = g('lenco', g('chapeu_cor', VERMELHO))
        if ch == 'bandana':
            b.bola(H(0, 0.022, 0.048), K(0.176, 0.156, 0.128), lc, lados=14, aneis=6)
        else:  # faixa na testa, por cima do cabelo
            b.torno([(1.0, -0.022), (1.035, 0), (1.0, 0.022)], lc, lados=14 * fino, m=Matrix.Translation(H(0, 0.02, 0.085)) @ Matrix.Rotation(-0.12, 4, 'X') @ Matrix.Diagonal((*K(0.176, 0.158), 1, 1)))
        s = g('lenco_lado', 1)
        b.bola(H(s * 0.155, 0.075, 0.03), K(0.03, 0.03, 0.028), lc, lados=6, aneis=3)
        b.fita([H(s * 0.16, 0.085, 0.03), H(s * 0.215, 0.12, -0.02), H(s * 0.235, 0.13, -0.1)], [0.03, 0.055, 0.02], lc, lado=(0.3, 0, 1))
        b.fita([H(s * 0.16, 0.09, 0.02), H(s * 0.19, 0.15, -0.06), H(s * 0.18, 0.16, -0.14)], [0.03, 0.05, 0.02], escuro(lc, 0.85), lado=(0.3, 0, 1))
    if g('capuz'):
        cc = g('capuz')
        b.bola(H(0, 0.06, 0.03), K(0.205, 0.185, 0.2), cc, lados=14, aneis=7)
        b.bola(H(0, 0.1, 0.17), K(0.09, 0.1, 0.09), cc, lados=8, aneis=4)
        b.bola(H(0, 0.012, 0.0), K(0.17, 0.146, 0.16), escuro(cab, 0.9), lados=12, aneis=6)  # cabelo na sombra do capuz
        b.osso = 'tronco'
        pz, pr = [0.47, 0.5, 0.56, 0.61, 0.66], [1.55, 1.5, 1.3, 0.95, 0.6]
        b.casca(list(zip(pr, pz)), lambda i, d, t: cc if i or int(t * 12 * fino) % 2 else None, lados=12, m=Matrix.Diagonal((rx, ry * 1.1, 1, 1)), dentro=escuro(cc, 0.6))
        b.osso = 'cabeca'
    if tapa:
        b.torno([(1.0, -0.008), (1.012, 0), (1.0, 0.008)], PRETO, lados=14 * fino, m=Matrix.Translation(H(0, 0.01, 0.03)) @ Matrix.Rotation(-tapa * 0.35, 4, 'Y') @ Matrix.Diagonal((*K(0.178, 0.16), 1, 1)))
    if g('cachimbo'):
        p = F(0.3, -0.6, 0.03)[0]
        q = p + Vector((0.06, -0.09, -0.05)) * kc
        b.cano([p, p.lerp(q, 0.6) - Vector((0, 0, 0.012)), q], 0.008 * kc, '#3a2415', lados=5)
        b.torno([(0.016, -0.01), (0.022, 0), (0.024, 0.04), (0.015, 0.04), (0.013, 0.01)], MADEIRA, lados=8 * fino, m=Matrix.Translation(q))

    # ── o que cada um leva ──────────────────────────────────────────
    for coisa in g('leva', ()):
        if coisa == 'sabre':
            b.osso = 'antebraco_d'
            h = MD + Vector((0, -0.02, 0))
            b.cano([h + Vector((0, 0.045, -0.012)), h + Vector((0, -0.04, 0.01))], 0.014, COURO2, lados=5)
            b.bola(h + Vector((0, -0.045, 0.012)), (0.03, 0.012, 0.03), OURO, lados=8, aneis=3)
            fio = [h + Vector((0, -0.05, 0.012)), h + Vector((0, -0.17, 0.05)), h + Vector((0, -0.29, 0.115)), h + Vector((0, -0.37, 0.19))]
            b.dupla([[p + Vector((0, 0.008 * k, w * k)) for p, w in zip(fio, (0.016, 0.022, 0.024, 0.002))] for k in (-1, 1)], lambda i, j: ACO)
            if fino > 1: b.cano([h + Vector((0, -0.045, -0.015)), h + Vector((0, -0.01, -0.05)), h + Vector((0, 0.04, -0.025))], 0.006, OURO, lados=4)
        elif coisa == 'bengala':
            b.osso = 'antebraco_d'
            b.cano([MD + Vector((0, -0.02, 0.025)), Vector((MD.x - 0.015, -0.05, 0.0))], [0.013, 0.01], MADEIRA, lados=5)
            b.bola(MD + Vector((0, -0.02, 0.03)), (0.02, 0.03, 0.018), MADEIRA, lados=6, aneis=3)
        elif coisa == 'colher':
            b.osso = 'antebraco_e'
            b.cano([ME + Vector((0, -0.02, -0.04)), ME + Vector((0.02, -0.03, 0.2))], 0.011, MADEIRA, lados=5)
            b.bola(ME + Vector((0.026, -0.033, 0.25)), (0.036, 0.016, 0.05), MADEIRA, lados=8, aneis=4)
        elif coisa == 'luneta':
            b.osso = 'antebraco_e'
            for i, (r, cor) in enumerate(((0.026, OURO), (0.021, '#c79a3a'), (0.017, OURO))):
                b.cano([ME + Vector((0, 0.03 - i * 0.07, 0)), ME + Vector((0, -0.045 - i * 0.07, 0.01))], r, cor, lados=8)
            b.osso = 'antebraco_d'
            b.torno([(0.034, -0.008), (0.038, 0), (0.034, 0.008), (0, 0.009)], OURO, lados=10 * fino, m=Matrix.Translation(MD + Vector((0, -0.03, 0.045))))
            b.domo(MD + Vector((0, -0.03, 0.053)), (0, 0, 1), (0.028, 0.028, 0.003), CREME, lados=10, aneis=1)
        elif coisa == 'pendulo':
            b.osso = 'antebraco_d'
            b.cano([MD + Vector((0, -0.03, 0)), MD + Vector((0, -0.04, -0.12))], 0.004, OURO, lados=4)
            b.bola(MD + Vector((0, -0.04, -0.14)), (0.014, 0.014, 0.024), OURO, lados=6, aneis=3)
        elif coisa == 'adaga':
            b.osso = 'tronco'
            b.cano([(-0.1, 0.09, 0.52), (-0.15, 0.1, 0.66)], [0.012, 0.012], COURO2, lados=5)
            b.bola((-0.155, 0.1, 0.675), (0.014, 0.014, 0.014), PRATA, lados=6, aneis=3)
            b.caixa((-0.135, 0.097, 0.62), (0.055, 0.014, 0.012), PRATA, giro=(0, -0.35, 0), liso=False)
        elif coisa == 'arara':
            b.osso = 'tronco'
            o = Vector((0.225, 0.01, 0.63))
            b.bola(o + Vector((0, 0.005, 0.07)), (0.042, 0.048, 0.075), '#d3322a', lados=8, aneis=5)
            b.bola(o + Vector((0, -0.012, 0.155)), (0.038, 0.042, 0.04), '#d3322a', lados=8, aneis=5)
            b.domo(o + Vector((0, -0.045, 0.16)), (0, -1, 0.1), (0.024, 0.024, 0.01), BRANCO, lados=8)
            b.cano([o + Vector((0, -0.045, 0.16)), o + Vector((0, -0.075, 0.15)), o + Vector((0, -0.078, 0.125))], [0.02, 0.016, 0.004], '#3a3436', lados=5)
            for s in (1, -1):
                b.bola(o + Vector((s * 0.02, -0.046, 0.168)), (0.007, 0.005, 0.007), PRETO, lados=5, aneis=2)
                b.bola(o + Vector((s * 0.04, 0.02, 0.06)), (0.014, 0.045, 0.06), '#2c5fb8', lados=6, aneis=4)
                b.bola(o + Vector((s * 0.043, 0.012, 0.09)), (0.012, 0.035, 0.03), '#e8c23a', lados=6, aneis=3)
            b.dupla([[o + Vector((k * 0.02, 0.03, 0.02)), o + Vector((k * 0.03, 0.07, -0.1)), o + Vector((k * 0.008, 0.08, -0.2))] for k in (-1, 0, 1)], lambda i, j: ('#d3322a', '#2c5fb8')[j])
        elif coisa == 'macaco':
            b.osso = 'tronco'
            o, pelo, cara = Vector((0.225, 0.02, 0.64)), '#7a5232', '#d9b48a'
            b.bola(o + Vector((0, 0.01, 0.045)), (0.045, 0.045, 0.055), pelo, lados=8, aneis=5)
            b.bola(o + Vector((0.005, -0.005, 0.13)), (0.047, 0.045, 0.045), pelo, lados=8, aneis=5)
            b.domo(o + Vector((0.005, -0.04, 0.122)), (0, -1, 0), (0.034, 0.032, 0.014), cara, lados=8)
            for s in (1, -1):
                b.bola(o + Vector((0.005 + s * 0.048, 0, 0.135)), (0.016, 0.008, 0.018), cara, lados=6, aneis=3)
                b.bola(o + Vector((0.005 + s * 0.016, -0.052, 0.132)), (0.007, 0.005, 0.008), PRETO, lados=5, aneis=2)
                b.cano([o + Vector((s * 0.035, -0.01, 0.07)), o + Vector((s * 0.05, -0.045, 0.03)), o + Vector((s * 0.03, -0.06, 0.0))], 0.013, pelo, lados=5)
            b.cano([o + Vector((0, 0.05, 0.02)), o + Vector((0.03, 0.09, -0.03)), o + Vector((0.05, 0.08, -0.09)), o + Vector((0.04, 0.05, -0.1))], [0.012, 0.011, 0.01, 0.006], pelo, lados=5)
    if g('avental'):
        b.osso = 'quadril'
        av = g('avental')
        b.dupla([[Vector((x * (1 + 0.15 * (0.345 - z) / 0.15), -ry * raio(max(z, 0.31)) * 1.03 - (0.345 - z) * 0.12, z)) for x in (-0.1, -0.035, 0.035, 0.1)] for z in (0.35, 0.29, 0.21)], av)
    return b


# ── fichas ──────────────────────────────────────────────────────────
def ficha(n, nome, **k):
    return {'n': n, 'nome': f'{n:02d}_{nome}', **k}


FICHAS = [
    ficha(1, 'capitao_tricornio', pele='#c98f62', cabelo='longo', cabelo_cor='#3a2a20', barba='cheia', bigode='grosso', chapeu='tricornio', chapeu_cor='#3b2e22', chapeu_fita=VERMELHO,
          pena='#e9dcc0', casaco='#2f4f86', dragonas=True, faixa=VERMELHO, bandoleira=COURO, brinco=1, leva=['sabre'], sobrancelha_k=1.3),
    ficha(2, 'capita_bandana_vermelha', pele='#b9784e', cabelo='longo', cabelo_cor='#2e211c', cabelo_comp=1.25, chapeu='bandana', chapeu_cor=VERMELHO, brinco=2, cilios=True,
          camisa=BRANCO, corpete=COURO, decote=True, faixa=VERMELHO, faixa_lado=-1, larg=0.9, cintura=0.85, braco=0.9, leva=['sabre'], trancas=[(-1, 1)], nariz=(0.02, 0.02, 0.018)),
    ficha(3, 'espadachim_jovem', pele='#d9a273', cabelo='baguncado', cabelo_cor='#2e2320', barba='rala', manga='arregacada', colete=COURO, decote=True, bolsas=(-1,), brinco=1,
          leva=['sabre'], trancas=[(1, 1)], olho='#6b6a2a'),
    ficha(4, 'contramestre_arara', pele='#cf9a72', chapeu='bandana', chapeu_cor='#2a2624', tapa_olho=-1, barba='cheia', barba_cor='#b9b6b0', bigode='grosso', sobrancelha='#8a8783',
          colete=COURO, bandoleira=COURO2, bolsas=(1,), boca='serio', bravo=0.6, brinco=1, leva=['bengala', 'arara'], barriga=1.1, cinto='#3d4650'),
]


# ── esqueleto ───────────────────────────────────────────────────────
def armar(b, alt=1.0):
    """Cria o objeto da malha e o esqueleto, e prende um no outro. Devolve (malha, esqueleto)."""
    import bpy
    o = b.objeto()
    o.name = b.nome + '_malha'
    for nome in OSSOS: o.vertex_groups.new(name=nome)
    for i, p in enumerate(b.pesos):
        for nome, w in p.items(): o.vertex_groups[nome].add([i], w, 'REPLACE')
    arm = bpy.data.objects.new(b.nome, bpy.data.armatures.new(b.nome))
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for nome, (ini, fim, pai) in OSSOS.items():
        osso = arm.data.edit_bones.new(nome)
        osso.head, osso.tail = ini, fim
        if pai: osso.parent = arm.data.edit_bones[pai]
    bpy.ops.object.mode_set(mode='OBJECT')
    o.parent = arm
    o.modifiers.new('esqueleto', 'ARMATURE').object = arm
    arm.scale = (alt, alt, alt)
    return o, arm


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
