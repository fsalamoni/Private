import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const pasta = new URL('../public/cartas/', import.meta.url);
const grupos = {
  recurso: ['madeira', 'ferro', 'rum', 'ouro'],
  tesouro: ['dobroes', 'lendario', 'deriva', 'forja', 'barris', 'contrabando', 'vela', 'bronze', 'carpinteiro', 'vento', 'dedos', 'tributo', 'perdida', 'vazia', 'casco', 'motim', 'ressaca', 'maldicao', 'redemoinho', 'netuno'],
  evento: ['ventos', 'calmaria', 'polvora', 'patrulha', 'feira', 'generosa', 'kraken', 'mares', 'tormenta'],
  missao: ['frota', 'armada', 'imperio', 'fortaleza', 'fartura', 'cacador', 'terror', 'feirante', 'trovao'],
};

test('cada carta tem a sua ilustração, leve e no tamanho certo', () => {
  const nomes = ['ponto_saque', 'verso', ...Object.entries(grupos).flatMap(([g, l]) => l.map((n) => `${g}_${n}`))];
  assert.deepEqual(readdirSync(pasta).sort(), nomes.map((n) => `${n}.webp`).sort());
  for (const n of nomes) {
    const b = readFileSync(new URL(`${n}.webp`, pasta));
    assert.ok(b.length <= 150 * 1024, `${n} tem ${b.length} bytes`);
    assert.equal(b.toString('latin1', 12, 16), 'VP8 ', `${n}: WebP com perda e sem transparência`);
    assert.deepEqual([b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff], n === 'verso' ? [900, 1200] : [1200, 900], n);
  }
});
