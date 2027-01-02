import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ler = (f) => readFileSync(new URL(f, raiz), 'utf8');

test('a prévia do link existe, tem o tamanho anunciado e cabe no WhatsApp', () => {
  const html = ler('index.html');
  const arquivo = /og:image" content="https:\/\/[^/]+\/([^"]+)"/.exec(html)[1];
  const jpg = readFileSync(new URL(`public/${arquivo}`, raiz));
  assert.ok(jpg.length < 300 * 1024, `${jpg.length} bytes`);
  let i = 2; // anda pelos blocos do JPEG até o que traz altura e largura
  while (![0xc0, 0xc2].includes(jpg[i + 1])) i += 2 + jpg.readUInt16BE(i + 2);
  assert.deepEqual([jpg.readUInt16BE(i + 7), jpg.readUInt16BE(i + 5)], [1200, 630]);
});

test('o filme e as fotos da página de entrada existem e são leves', () => {
  for (const f of ['partida.mp4', 'partida.webp', 'navegar.webp', 'atacar.webp', 'conquistar.webp']) {
    assert.ok(statSync(new URL(`public/entrada/${f}`, raiz)).size < 700 * 1024, f);
  }
});
