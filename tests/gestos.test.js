import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carga, entregas, mudou } from '../src/game/gestos.js';

const mao = (m) => ({ madeira: 0, ferro: 0, rum: 0, ouro: 0, ...m });

test('a carga que voa é a da negociação aceita, nos dois sentidos', () => {
  assert.deepEqual(entregas({ tipo: 'troca', de: 'a', quem: 'b', da: { madeira: 2 }, quer: { ouro: 1 } }), [['a', 'b', ['madeira', 'madeira']], ['b', 'a', ['ouro']]]);
  assert.deepEqual(entregas({ tipo: 'suborno', quem: 'a', atacante: 'a', defensor: 'b', da: { rum: 1 } }), [['b', 'a', ['rum']]]);
  assert.deepEqual(entregas(null), []);
  assert.deepEqual(carga(null), []);
});

test('só a minha mão aparece aberta; a dos rivais continua secreta', () => {
  const antes = { jogadores: [{ id: 'eu', mao: mao({ rum: 2 }) }, { id: 'rival', mao: null }] };
  const s = { jogadores: [{ id: 'eu', mao: mao({ rum: 1, ouro: 2 }) }, { id: 'rival', mao: null }] };
  assert.deepEqual(mudou(antes, s, 'eu'), { veio: ['ouro', 'ouro'], foi: ['rum'] });
  assert.deepEqual(mudou(antes, s, 'rival'), { veio: [], foi: [] });
});
