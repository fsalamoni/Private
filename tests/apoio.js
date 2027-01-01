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

export function jogar(seed, n, modo = 'livre', nivel = 2, extras = {}) {
  const rand = semente(seed);
  let s = novaPartida({ modo, jogadores: gente(n, nivel), ...extras }, rand, 0);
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

/** Partida já no turno livre de p0, com um navio de cada em casas vizinhas, mãos vazias e sem X. */
export function arena(extras = {}) {
  const rand = semente(5);
  let s = novaPartida({ jogadores: gente(3), ...extras }, rand, 0);
  while (s.fase === 'escolha') { const id = quemDecide(s); s = aplicar(s, id, decidir(visao(s, id), id, rand), { rand }); }
  const mar = s.casas.findIndex((v, i) => v < 0 && !s.gelo.includes(i) && !s.ilhas.some((k) => k.portos.includes(i))
    && vizinhas(s, i).some((b) => s.casas[b] < 0 && ligadas(s, i, b) && !s.gelo.includes(b)));
  const lado = vizinhas(s, mar).find((b) => s.casas[b] < 0 && ligadas(s, mar, b) && !s.gelo.includes(b));
  s.tempestade = mar > 100 ? 0 : s.casas.length - 1;
  s.fase = 'livre';
  s.xs = [];
  s.turno = { jogador: 'p0', dado: 6, pontos: 6, tratados: [], trocasAliado: [], ofertas: 0, tentou: false };
  const [a, b] = ['p0', 'p1'].map((id) => naviosDe(s, id)[0]);
  a.casa = mar; b.casa = lado; a.parado = b.parado = false;
  for (const j of s.jogadores) { for (const r of RECURSOS) { s.banco[r] += j.mao[r]; j.mao[r] = 0; } j.missao = null; }
  assert.ok(interagem(s, mar, lado));
  return { s, a: a.id, b: b.id };
}
export const dar = (s, id, cartas) => { const j = s.jogadores.find((x) => x.id === id); for (const r of Object.keys(cartas)) { j.mao[r] += cartas[r]; s.banco[r] -= cartas[r]; } };
