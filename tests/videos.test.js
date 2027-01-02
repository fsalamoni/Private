import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const pasta = new URL('../public/videos/', import.meta.url);
const arquivos = readdirSync(pasta);
const videos = arquivos.filter((a) => a.endsWith('.mp4'));

test('cada vídeo tem a imagem final e cabe no celular', () => {
  for (const nome of ['vitoria', 'derrota', 'abordagem', 'tempestade', 'canhoes', 'avaria', 'naufragio', 'tesouro', 'conquista',
    'kraken', 'erupcao', 'tratado', 'suborno', 'missao', 'estaleiro', 'roubo', 'enterro', 'ventos', 'calmaria', 'polvora', 'patrulha', 'feira', 'generosa', 'mares']) assert.ok(videos.includes(`${nome}.mp4`), `falta ${nome}`);
  const navios = readdirSync(new URL('../public/modelos/navios/', import.meta.url)).filter((a) => !a.includes('.leve.')).map((a) => a.split('.')[0]);
  for (const cena of ['canhoes', 'avaria', 'naufragio', 'kraken', 'estaleiro']) for (const n of navios) assert.ok(videos.includes(`${cena}_${n}.mp4`), `falta ${cena}_${n}`);
  assert.deepEqual(arquivos.filter((a) => a.endsWith('.webp')).map((a) => a.slice(0, -5)), videos.map((a) => a.slice(0, -4)));
  for (const a of videos) {
    const mp4 = readFileSync(new URL(a, pasta));
    assert.ok(mp4.length <= 900 * 1024, `${a} tem ${mp4.length} bytes`);
    assert.ok(mp4.indexOf('moov') < mp4.indexOf('mdat'), `${a}: o índice precisa vir antes, para tocar enquanto baixa`);
    assert.ok(mp4.includes('avc1') && !mp4.includes('mp4a'), `${a}: H.264 sem áudio`);
    // mvhd versão 0: escala de tempo e duração vêm 12 e 16 bytes depois do nome da caixa
    const i = mp4.indexOf('mvhd') + 4;
    assert.equal(mp4.readUInt32BE(i + 16) / mp4.readUInt32BE(i + 12), 5, `${a}: 5 segundos`);
  }
});

test('cada acontecimento do diário tem o seu vídeo', async () => {
  const { TITULO, videosDe } = await import('../src/game/videos.js');
  for (const a of videos) assert.ok(TITULO[a.slice(0, -4).split('_')[0]], `${a} não está ligado a nada`);
  const s = { navios: [{ casa: 7, dono: 'b' }], fim: { vencedores: ['a'] } };
  const luta = { tipo: 'batalha', quem: 'a', rival: 'b', venceu: true, casa: 7, ilha: null };
  assert.deepEqual(videosDe([luta], s, 'a'), ['abordagem', 'canhoes']);
  assert.deepEqual(videosDe([luta], s, 'b'), ['abordagem', 'avaria', 'canhoes']);
  assert.deepEqual(videosDe([luta], s, 'c'), [], 'batalha dos outros não interrompe');
  assert.deepEqual(videosDe([{ ...luta, ilha: 3 }, { tipo: 'afundou', quem: 'b', por: 'a' }], s, 'a'), ['naufragio', 'conquista', 'canhoes']);
  assert.deepEqual(videosDe([{ tipo: 'tesouro', quem: 'a' }, { tipo: 'tempestade' }], s, 'a'), ['tesouro', 'tempestade']);
  assert.deepEqual(videosDe([luta, { tipo: 'fim' }], s, 'b'), ['derrota']);
  assert.deepEqual(videosDe([{ tipo: 'fim' }], s, null), ['vitoria']);
});

test('canhões, avaria e naufrágio passam com o navio certo', async () => {
  const { videosDe } = await import('../src/game/videos.js');
  const { NAVIOS } = await import('../src/game/navios.js');
  for (const { arquivo } of NAVIOS) for (const v of ['canhoes', 'avaria', 'naufragio', 'kraken', 'estaleiro']) assert.ok(videos.includes(`${v}_${arquivo}.mp4`), `falta ${v}_${arquivo}`);
  const s = { navios: [{ casa: 7, dono: 'b' }], jogadores: [{ id: 'a', visual: { casco: 2 } }, { id: 'b' }] };
  const luta = { tipo: 'batalha', quem: 'a', rival: 'b', venceu: false, casa: 7, ilha: null };
  assert.deepEqual(videosDe([luta], s, 'a'), ['avaria_03_brigue', 'canhoes_03_brigue'], 'quem ataca e perde é o atingido');
  assert.deepEqual(videosDe([{ tipo: 'afundou', quem: 'b', por: 'a' }], s, 'a'), ['naufragio_02_escuna']);
  assert.deepEqual(videosDe([{ ...luta, venceu: true, ilha: 3 }], s, 'b'), ['conquista', 'canhoes_03_brigue'], 'perder a ilha não avaria o navio');
  assert.deepEqual(videosDe([{ ...luta, venceu: true }], s, 'b', true), [], 'a abordagem é vista ao vivo no mapa');
});
