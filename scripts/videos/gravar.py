"""Grava os vídeos das situações do jogo em public/videos, com os mesmos modelos do tabuleiro.

  python scripts/videos/gravar.py vitoria [derrota ...] [--so 0,75,149] [--quadros PASTA]
  python scripts/videos/gravar.py canhoes_03_brigue      # canhoes, avaria e naufragio aceitam um navio de public/modelos/navios

Precisa do Blender 5 (na variável BLENDER ou no PATH; opções extras em BLENDER_OPCOES) e do ffmpeg. --so grava só alguns quadros, para conferir a cena.
Cada vídeo: 5 s, 960 × 540, 30 quadros por segundo, H.264 sem áudio, até 900 KB, mais o último quadro em WebP.
"""
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
SAIDA = AQUI.parents[1] / 'public/videos'
QUADROS, FPS, TETO = 150, 30, 900 * 1024
args = sys.argv[1:]


def opcao(nome, padrao=None):
    if nome not in args: return padrao
    i = args.index(nome)
    v = args[i + 1]
    del args[i:i + 2]
    return v


def no_blender():
    import bpy  # noqa: F401
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(AQUI), str(AQUI.parent / 'modelos')]
    import cenas
    nome, quadros, pasta = sys.argv[sys.argv.index('--') + 1:][:3]
    cena, _, navio = nome.partition('_')
    palco = getattr(cenas, cena)(*[navio] if navio else [])
    for q in quadros.split(','): palco.gravar(Path(pasta) / f'{nome}-{int(q):03d}.png', int(q) / FPS)


def comprimir(nome, pasta):
    """Brilho nas partes claras, cantos mais escuros e a melhor qualidade que cabe no teto."""
    SAIDA.mkdir(parents=True, exist_ok=True)
    fonte = ['-framerate', str(FPS), '-i', str(pasta / f'{nome}-%03d.png')]
    luz = "format=gbrp,split[a][b];[b]curves=all='0/0 0.72/0 1/1',gblur=sigma=14[c];[a][c]blend=all_mode=screen:all_opacity=0.55,vignette=angle=0.3,eq=saturation=1.1"
    alvo = SAIDA / f'{nome}.mp4'
    roda = lambda *x: subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *x], check=True)
    for crf in range(19, 40):
        roda(*fonte, '-vf', luz + ',scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryslow', '-profile:v', 'high', '-crf', str(crf),
             '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-an', '-movflags', '+faststart', str(alvo))
        if alvo.stat().st_size <= TETO: break
    roda('-i', str(pasta / f'{nome}-{QUADROS - 1:03d}.png'), '-vf', luz, '-c:v', 'libwebp', '-quality', '84', str(SAIDA / f'{nome}.webp'))
    print(f'{nome}: {alvo.stat().st_size // 1024} KB com crf {crf}, imagem {(SAIDA / (nome + ".webp")).stat().st_size // 1024} KB')


def main():
    so, pasta = opcao('--so'), opcao('--quadros')
    pasta = Path(pasta) if pasta else Path(tempfile.mkdtemp())
    pasta.mkdir(parents=True, exist_ok=True)
    blender = os.environ.get('BLENDER') or shutil.which('blender')
    for nome in args:
        r = subprocess.run([blender, *os.environ.get('BLENDER_OPCOES', '').split(), '--background', '--factory-startup', '--python-exit-code', '1', '--python', __file__, '--', nome, so or ','.join(map(str, range(QUADROS))), str(pasta)],
                           capture_output=True, text=True, encoding='utf-8', errors='replace')
        if r.returncode: sys.exit(r.stdout[-3000:] + r.stderr[-3000:])
        if not so: comprimir(nome, pasta)


no_blender() if '--' in sys.argv else main()
