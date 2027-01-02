# Tira os restos de fundo branco entre as cordas e em volta; aumenta 2x e centra em 1024 com fundo transparente.
# Uso: limpar.py pasta-das-figuras pasta-de-saida (precisa de Pillow e numpy)
import sys, pathlib
import numpy as np
from PIL import Image
ent, sai = map(pathlib.Path, sys.argv[1:3]); sai.mkdir(exist_ok=True)
for a in sorted(ent.glob('*.png')):
    im = Image.open(a).convert('RGBA'); q = np.asarray(im).astype(int).copy()
    r, g, b, al = (q[..., i] for i in range(4))
    branco = (al > 0) & (np.minimum(np.minimum(r, g), b) > 236) & (b >= r - 9)   # o pano das velas é creme: b bem menor que r
    # cresce para o halo claro e pouco saturado em volta do branco
    for _ in range(3):
        v = branco.copy()
        v[1:] |= branco[:-1]; v[:-1] |= branco[1:]; v[:, 1:] |= branco[:, :-1]; v[:, :-1] |= branco[:, 1:]
        branco |= v & (np.minimum(np.minimum(r, g), b) > 195) & (b >= r - 14)
    if a.name.startswith('04'):   # a caveira da vela é pano pintado, não fundo
        h, w = branco.shape; branco[int(h * .27):int(h * .44), int(w * .36):int(w * .56)] = False
    q[branco, 3] = 0
    print(a.name, im.size, int(branco.sum()))
    o = Image.fromarray(q.astype('uint8')); o = o.crop(o.getbbox()); k = 940 / max(o.size)
    o = o.resize((round(o.width * k), round(o.height * k)), Image.LANCZOS)
    f = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); f.paste(o, ((1024 - o.width) // 2, (1024 - o.height) // 2)); f.save(sai / a.name)
fs = sorted(sai.glob('0*.png')); t = Image.new('RGB', (2240, 1120), (58, 122, 138))
for i, a in enumerate(fs):
    m = Image.open(a).resize((560, 560)); t.paste(m, (i % 4 * 560, i // 4 * 560), m)
t.save(sai / 'folha.png')
