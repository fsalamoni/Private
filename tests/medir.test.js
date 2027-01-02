/** Contagem de uso: o aparelho soma, manda junto e sabe sozinho há quantos dias chegou. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { lembrado, lembrar } from '../src/core/aparelho.js';
import { abrirContagem, chamou, estreou, medir } from '../src/core/medir.js';

const calma = () => new Promise((r) => { setTimeout(r, 5); });

test('novo conta uma vez, a estreia também, e a volta só no dia certo', async () => {
  const mandou = [];
  const servidor = async (x) => { mandou.push(x); };
  abrirContagem(servidor); await calma();
  assert.deepEqual(mandou, [{ novo: 1 }]);
  estreou(); estreou(); chamou(); medir('partida'); // não veio por convite: chamar alguém não entra
  assert.deepEqual(lembrado('contagem'), { estreou: 1, partida: 1 });
  lembrar('chegada', new Date().setHours(0, 0, 0, 0) - 7 * 86400000);
  abrirContagem(servidor); await calma();
  assert.deepEqual(mandou[1], { estreou: 1, partida: 1, volta7: 1 });
  abrirContagem(servidor); await calma();
  assert.equal(mandou.length, 2, 'nada novo, nada sai');
});

test('sem internet a soma espera; com a contagem desligada nada sai', async () => {
  medir('partida');
  abrirContagem(async () => { throw new Error('sem rede'); }); await calma();
  medir('partida');
  assert.deepEqual(lembrado('contagem'), { partida: 2 });
  lembrar('ajustes:v1', { contar: false });
  medir('partida');
  let saiu = false;
  abrirContagem(async () => { saiu = true; }); await calma();
  assert.equal(saiu, false);
});
