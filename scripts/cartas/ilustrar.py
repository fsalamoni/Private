"""Ilustrações das cartas em public/cartas, feitas no Blender com os modelos do jogo e o palco dos vídeos.

  python scripts/cartas/ilustrar.py recurso_ouro tesouro_lendario [--quadros PASTA]

Precisa do Blender 5 (variável BLENDER ou no PATH) e do ffmpeg. Cada carta: WebP de 1200 × 900 (o verso, 900 × 1200), só a ilustração, com o assunto no centro e folga nas bordas para a moldura.
"""
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
SAIDA = AQUI.parents[1] / 'public/cartas'
TAMANHO = (1200, 900)


def no_blender():
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(AQUI), str(AQUI.parent / 'videos'), str(AQUI.parent / 'modelos')]
    import cartas as cenas
    import malha
    nome, pasta = sys.argv[sys.argv.index('--') + 1:][:2]
    palco, t = getattr(cenas, nome)()
    palco.cena.render.resolution_x, palco.cena.render.resolution_y = TAMANHO[::-1] if nome == 'verso' else TAMANHO
    cenas.fino.areia()
    malha.ligar_gpu()
    c = palco.cena.cycles
    c.samples, c.use_denoising, c.max_bounces, c.transparent_max_bounces = 160, True, 6, 24
    palco.gravar(Path(pasta) / f'{nome}.png', t)


def main():
    args = sys.argv[1:]
    pasta = Path(args.pop(args.index('--quadros') + 1)) if '--quadros' in args else Path(tempfile.mkdtemp())
    args = [a for a in args if a != '--quadros']
    pasta.mkdir(parents=True, exist_ok=True)
    SAIDA.mkdir(parents=True, exist_ok=True)
    blender = os.environ.get('BLENDER') or shutil.which('blender')
    # o mesmo acabamento dos vídeos: brilho nas partes claras, cantos mais escuros
    luz = "format=gbrp,split[a][b];[b]curves=all='0/0 0.72/0 1/1',gblur=sigma=14[c];[a][c]blend=all_mode=screen:all_opacity=0.55,vignette=angle=0.45,eq=saturation=1.12"
    for nome in args:
        r = subprocess.run([blender, '--background', '--factory-startup', '--python-exit-code', '1', '--python', __file__, '--', nome, str(pasta)],
                           capture_output=True, text=True, encoding='utf-8', errors='replace')
        if r.returncode: sys.exit(r.stdout[-3000:] + r.stderr[-3000:])
        alvo = SAIDA / f'{nome}.webp'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(pasta / f'{nome}.png'), '-vf', luz, '-c:v', 'libwebp', '-quality', '85', str(alvo)], check=True)
        print(f'{nome}: {alvo.stat().st_size // 1024} KB')


no_blender() if '--' in sys.argv else main()
