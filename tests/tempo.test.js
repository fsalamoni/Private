import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choveEm, horaDe, HORAS } from '../src/game/tempo.js';
import { EVENTOS } from '../src/engine/extras.js';

test('a hora anda com as rodadas e o dia recomeça', () => {
  assert.equal(horaDe({}).nome, 'manhã', 'antes da primeira rodada já é dia');
  assert.deepEqual([1, 2, 3, 5, 7, 9, 11].map((rodada) => horaDe({ rodada }).nome), ['manhã', 'manhã', 'tarde', 'pôr do sol', 'noite', 'amanhecer', 'manhã']);
  assert.ok(HORAS.every((h) => h.geral >= 0.6 && Math.max(...h.tom) >= 0.7), 'nem de noite o mapa fica escuro demais para ler');
});

test('chove só na rodada da Tormenta e da Pólvora molhada', () => {
  assert.ok(EVENTOS.tormenta && EVENTOS.polvora);
  assert.equal(choveEm({ rodada: 4, evento: { id: 'tormenta', rodada: 4 } }), true);
  assert.equal(choveEm({ rodada: 5, evento: { id: 'tormenta', rodada: 4 } }), false);
  assert.equal(choveEm({ rodada: 4, evento: { id: 'feira', rodada: 4 } }), false);
  assert.equal(choveEm({ rodada: 1 }), false);
});
