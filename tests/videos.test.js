import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const pasta = new URL('../public/videos/', import.meta.url);
const arquivos = readdirSync(pasta);
const videos = arquivos.filter((a) => a.endsWith('.mp4'));

test('cada vídeo tem a imagem final e cabe no celular', () => {
  for (const nome of ['vitoria', 'derrota', 'abordagem', 'tempestade', 'canhoes', 'avaria', 'naufragio', 'tesouro', 'conquista']) assert.ok(videos.includes(`${nome}.mp4`), `falta ${nome}`);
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
