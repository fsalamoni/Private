import assert from 'node:assert/strict';
import { CARTAS_RECURSO, RECURSOS, TESOUROS } from '../src/engine/data.js';
import {
  alcance, aplicar, chance, girar, interagem, ligadas, montarMapa, naTempestade, naviosDe, novaPartida, pontos, quemDecide,
  totalCartas, visao, vizinhas,
} from '../src/engine/engine.js';
import { decidir } from '../src/engine/ai.js';

export const semente = (a) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const gente = (n, nivel = 2) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, nome: `P${i}`, ia: true, nivel, cor: 'jade' }));
/** Dado forçado: cada valor vira a próxima face sorteada. */
export const faces = (...f) => { let i = 0; return () => (f[i++ % f.length] - 0.5) / 6; };

export function conferir(s) {
  const total = RECURSOS.reduce((t, r) => t + s.banco[r] + s.baralho[r] + s.jogadores.reduce((q, j) => q + j.mao[r], 0), 0);
  assert.equal(total, 150, 'cartas de recurso somem ou aparecem');
  assert.equal(s.tesouros.length, 55);
  const casas = s.navios.map((n) => n.casa);
  assert.equal(new Set(casas).size, casas.length, 'dois navios na mesma casa');
  for (const n of s.navios) {
    assert.ok(s.casas[n.casa] === -1, 'navio em terra');
    assert.ok(n.vidas >= 1 && n.vidas <= 3 && n.canhoes <= 2 && n.mastros <= 2);
  }
  for (const j of s.jogadores) {
    assert.ok(naviosDe(s, j.id).length <= 3);
    for (const r of RECURSOS) assert.ok(j.mao[r] >= 0 && Number.isInteger(j.mao[r]));
  }
}

export function jogar(seed, n, modo = 'livre', nivel = 2) {
  const rand = semente(seed);
  let s = novaPartida({ modo, jogadores: gente(n, nivel) }, rand, 0);
  let passos = 0;
  while (!s.fim && passos < 20000) {
    const id = quemDecide(s);
    s = aplicar(s, id, decidir(visao(s, id), id, rand), { rand, agora: 0 });
    conferir(s);
    passos += 1;
  }
  assert.ok(s.fim, `partida ${seed} não terminou`);
  return { s, passos };
}

/** Partida já no turno livre de p0, com um navio de cada em casas vizinhas. */
