import assert from 'node:assert/strict';
import test from 'node:test';
import { chance } from '../src/engine/engine.js';
import { prognostico } from '../src/game/prognostico.js';

const mesa = { ataca: 'a', defende: 'b', nome: 'Bento' };

test('a porcentagem é a de quem olha: atacante e defensor somam 100%', () => {
  const p = chance(2, 1);
  const ataque = prognostico(p, { ...mesa, eu: 'a' });
  const defesa = prognostico(p, { ...mesa, eu: 'b' });
  assert.equal(ataque.p, p);
  assert.equal(ataque.p + defesa.p, 1);
  assert.match(ataque.de, /^sua chance de vencer/);
  assert.match(defesa.de, /^sua chance de se defender/);
});

test('quem assiste vê de quem é a chance, mesmo em ilha sem dono', () => {
  assert.equal(prognostico(0.25, { ...mesa, eu: null }).de, 'chance de Bento vencer o ataque');
  assert.equal(prognostico(0.25, { ...mesa, defende: null, eu: null }).p, 0.25);
  assert.equal(prognostico(0.25, { ...mesa, eu: 'c' }).p, 0.25);
});
