import test from 'node:test';
import assert from 'node:assert/strict';
import { aplicar, novaPartida, quemDecide, visao } from '../src/engine/engine.js';
import { decidir } from '../src/engine/ai.js';
import { gente, semente } from './apoio.js';

test('nível mais alto vence mais', () => {
  let capitao = 0;
  let grumete = 0;
  for (let k = 0; k < 80; k += 1) {
    const rand = semente(k + 1000);
    const js = gente(4).map((j, i) => ({ ...j, nivel: (i + k) % 2 ? 3 : 1 }));
    let s = novaPartida({ jogadores: js }, rand, 0);
    while (!s.fim) { const id = quemDecide(s); s = aplicar(s, id, decidir(visao(s, id), id, rand), { rand }); }
    if (js.find((j) => j.id === s.fim.vencedores[0]).nivel === 3) capitao += 1; else grumete += 1;
  }
  console.log(`Capitão ${capitao} × ${grumete} Grumete`);
  assert.ok(capitao > grumete * 2, 'o Capitão deveria ganhar com folga');
});
