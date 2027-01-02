/** Gera dist-demo/index.html: o jogo local inteiro em um arquivo só, sem servidor (os vídeos ficam em dist-demo/videos). */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const foto = `data:image/jpeg;base64,${await readFile('public/mapa.jpg', 'base64')}`;
const { output } = await build({
  configFile: false, plugins: [react()], logLevel: 'warn',
  define: { 'import.meta.env.VITE_DEMO': '"true"' },
  build: { write: false, copyPublicDir: false, rolldownOptions: { output: { codeSplitting: false } } },
});
const css = output.filter((o) => o.fileName.endsWith('.css')).map((o) => o.source).join('');
const js = output.filter((o) => o.type === 'chunk').map((o) => o.code).join('\n')
  .replaceAll('/mapa.jpg', foto).replaceAll('</script', '<\\/script');
const modelos = {};
for (const m of ['navio', 'navio-mapa', 'ilhas', 'pecas', 'cenario']) modelos[m] = await readFile(`public/modelos/${m}.glb.gz`, 'base64');
const fontes =(await readFile('index.html', 'utf8')).match(/<link rel="stylesheet"[^>]+>/)[0];
await rm('dist-demo', { recursive: true, force: true });
await mkdir('dist-demo');
// os vídeos vão ao lado do arquivo, não dentro dele: a demonstração só baixa o clipe que for passar
await cp('public/videos', 'dist-demo/videos', { recursive: true });
await cp('public/dados', 'dist-demo/dados', { recursive: true });
await cp('public/personagens', 'dist-demo/personagens', { recursive: true });
await cp('public/modelos/personagens', 'dist-demo/modelos/personagens', { recursive: true });
await cp('public/modelos/navios', 'dist-demo/modelos/navios', { recursive: true });
await writeFile('dist-demo/index.html', `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Maré de Saque</title>
<meta name="claude:search" content="Jogo de tabuleiro pirata em português para 2 a 6 capitães, contra a IA ou em turma no mesmo aparelho. A pessoa escolhe uma ilha, navega em um mapa de 18 por 12 casas, conquista ilhas, afunda navios, cava tesouros e negocia cartas até somar 10 pontos. Visual de carta náutica à noite, com mapa azul, ilhas verdes e detalhes dourados. Estratégia naval, piratas, board game.">
<meta name="viewport" content="width=device-width, initial-scale=1">
${fontes}
<style>${css}</style></head><body><div id="raiz"></div>
<script>MODELOS = ${JSON.stringify(modelos)}; VIDEOS = 'videos/'</script>
<script type="module">${js}</script></body></html>
`);
