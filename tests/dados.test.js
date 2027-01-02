import assert from 'node:assert/strict';
import test from 'node:test';
import { FACE, faceDeCima, lancar } from '../src/game/dados.js';
import { semente } from './apoio.js';

test('o dado do mapa sempre para no número sorteado, deitado e em tempo de jogo', () => {
  const tempos = [];
  for (let k = 0; k < 300; k += 1) {
    const numeros = k % 2 ? [1 + (k % 6)] : [1 + (k % 6), 1 + (Math.floor(k / 6) % 6)];
    const dados = lancar(numeros, semente(k));
    dados.forEach((d, i) => {
      const [n, plano] = faceDeCima(d.passos.at(-1).q);
      assert.equal(n, numeros[i]);
      assert.ok(plano > 0.9999, `torto: ${plano}`);
      assert.ok(Math.abs(d.passos.at(-1).p[1] - 0.5) < 1e-6);
      assert.ok(d.batidas.length > 0);
      d.passos.forEach(({ p, q }, j) => {
        assert.ok([...p, ...q].every(Number.isFinite));
        if (j) assert.ok(Math.hypot(...p.map((x, c) => x - d.passos[j - 1].p[c])) < 0.6, 'salto na trajetória');
      });
      tempos.push(d.fim);
    });
    if (dados.length > 1) {
      const [a, b] = dados.map((d) => d.passos.at(-1).p);
      const vao = Math.hypot(a[0] - b[0], a[2] - b[2]);
      assert.ok(vao > 1.1, 'dados encavalados');
      assert.ok(vao < 3.6, `um dado fugiu do outro: ${vao}`); // longe assim ele sai da tela do celular
    }
  }
  assert.ok(Math.max(...tempos) < 2, `lance longo demais: ${Math.max(...tempos)}`);
  if (process.env.VER) { tempos.sort((a, b) => a - b); console.log(tempos[0], tempos[tempos.length >> 1], tempos.at(-1)); }
});

test('lados opostos somam 7', () => {
  for (const n of [1, 2, 3]) assert.deepEqual(FACE[n].map((x) => -x + 0), FACE[7 - n].map((x) => x + 0));
});
