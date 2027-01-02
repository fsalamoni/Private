import test from 'node:test';
import assert from 'node:assert/strict';
import { montarMapa, vizinhas } from '../src/engine/engine.js';
import { casaEm, medidas, pontas, projetar, U, volta } from '../src/game/grade.js';

const mapa = (grade) => montarMapa([0, 1, 2, 3, 4, 5].map((placa) => ({ placa, face: 'a', giro: 0 })), 18, undefined, undefined, grade);

test('o toque em qualquer ponto de dentro da casa acha a própria casa, em pé e deitado', () => {
  for (const s of [mapa(), mapa('hexagonal')]) for (const deitado of [false, true]) {
    const [W, H] = medidas(s, deitado);
    s.casas.forEach((_, c) => {
      const [x, y] = projetar(s, c, deitado).map((v) => v + U / 2);
      assert.equal(casaEm(s, x, y, deitado), c);
      for (const [a, b] of pontas(s, c, deitado)) {
        assert.equal(casaEm(s, x + (a - x) * 0.95, y + (b - y) * 0.95, deitado), c);
        assert.ok(a > -0.01 && b > -0.01 && a < W + 0.01 && b < H + 0.01, 'casa fora do mar');
      }
    });
    assert.equal(casaEm(s, -3, 20, deitado), null);
    assert.equal(casaEm(s, W + 3, H + 3, deitado), null);
  }
});

test('hexágono: as 6 vizinhas ficam à mesma distância, e a volta da Tempestade tem 18 lados', () => {
  const s = mapa('hexagonal');
  const meio = 5 * 18 + 8;
  const [x, y] = projetar(s, meio);
  const perto = vizinhas(s, meio);
  perto.forEach((c) => { const [a, b] = projetar(s, c); assert.ok(Math.abs(Math.hypot(a - x, b - y) - U) < 1e-6); });
  assert.equal(volta(s, [meio, ...perto]).split('M').length - 1, 18);
});
