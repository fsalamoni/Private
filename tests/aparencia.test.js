import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cadaUmSeuNavio } from '../src/game/local.js';

test('quem não escolheu navio recebe um que ninguém na mesa usa', () => {
  const mesa = cadaUmSeuNavio([{ id: 'a' }, { id: 'b', visual: { casco: 0, dado: 'gelo' } }, { id: 'c', visual: { vela: 'lona' } }, { id: 'd' }, { id: 'e' }, { id: 'f' }]);
  assert.equal(new Set(mesa.map((j) => j.visual.casco)).size, 6);
  assert.deepEqual(mesa[1].visual, { casco: 0, dado: 'gelo' });
  assert.equal(mesa[2].visual.vela, 'lona');
});
