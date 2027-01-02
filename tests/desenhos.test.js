import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RECURSOS, TESOUROS } from '../src/engine/data.js';
import { EVENTOS, MISSOES } from '../src/engine/extras.js';

test('toda carta tem desenho próprio', () => {
  const fonte = readFileSync(new URL('../src/game/artes.jsx', import.meta.url), 'utf8');
  const ids = ['ponto_saque', ...RECURSOS.map((r) => `recurso_${r}`), ...TESOUROS.map((t) => `tesouro_${t.id}`),
    ...Object.keys(EVENTOS).map((e) => `evento_${e}`), ...Object.keys(MISSOES).map((m) => `missao_${m}`)];
  assert.deepEqual(ids.filter((id) => !fonte.includes(`\n  ${id}: () =>`)), []);
});
