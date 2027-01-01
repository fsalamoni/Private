import test from 'node:test';
import assert from 'node:assert/strict';
import { CARTAS_RECURSO, PLACAS, RECURSOS, TESOUROS } from '../src/engine/data.js';
import {
  alcance, aplicar, chance, girar, interagem, ligadas, montarMapa, naTempestade, naviosDe, novaPartida, pontos, quemDecide,
  totalCartas, visao, vizinhas,
} from '../src/engine/engine.js';
import { decidir } from '../src/engine/ai.js';
import { faces, gente, semente } from './apoio.js';

function arena() {
  const rand = semente(5);
  let s = novaPartida({ jogadores: gente(3) }, rand, 0);
  while (s.fase === 'escolha') { const id = quemDecide(s); s = aplicar(s, id, decidir(visao(s, id), id, rand), { rand }); }
  const mar = s.casas.findIndex((v, i) => v < 0 && vizinhas(s, i).some((b) => s.casas[b] < 0 && ligadas(s, i, b))
    && !s.ilhas.some((k) => k.portos.includes(i)));
  const lado = vizinhas(s, mar).find((b) => s.casas[b] < 0 && ligadas(s, mar, b));
  s.tempestade = s.casas.length - 1 - (mar > 100 ? s.casas.length - 1 : 0);
  s.fase = 'livre';
  s.xs = [];
  s.turno = { jogador: 'p0', dado: 6, pontos: 6, tratados: [], trocasAliado: [], ofertas: 0, tentou: false };
  const [a, b] = ['p0', 'p1'].map((id) => naviosDe(s, id)[0]);
  a.casa = mar; b.casa = lado; a.parado = b.parado = false;
  for (const j of s.jogadores) for (const r of RECURSOS) { s.banco[r] += j.mao[r]; j.mao[r] = 0; }
  assert.ok(interagem(s, mar, lado));
  return { s, a: a.id, b: b.id };
}
const dar = (s, id, cartas) => { const j = s.jogadores.find((x) => x.id === id); for (const r of Object.keys(cartas)) { j.mao[r] += cartas[r]; s.banco[r] -= cartas[r]; } };

test('componentes batem com o manual', () => {
  assert.equal(totalCartas(CARTAS_RECURSO), 150);
  assert.equal(TESOUROS.reduce((t, x) => t + x.n, 0), 55);
  assert.equal(PLACAS.length, 6);
  PLACAS.forEach((p, i) => ['a', 'b'].forEach((f) => {
    assert.ok(p[f].mapa.length === 6 && p[f].mapa.every((l) => l.length === 6), `placa ${i}${f}`);
    assert.equal(p[f].mapa.join('').includes('m'), i >= 4, 'só as placas 5 e 6 têm Ilha Mercante');
  }));
});

test('toda placa tem porto em toda ilha e portos de uma ilha só', () => {
  for (const [i, p] of PLACAS.entries()) for (const f of ['a', 'b']) {
    const m = montarMapa([{ placa: i, face: f, giro: 0 }], 6);
    const portos = m.ilhas.flatMap((x) => x.portos);
    assert.equal(new Set(portos).size, portos.length, `porto dividido na placa ${i}${f}`);
    assert.equal(portos.length, p[f].mapa.join('').split('P').length - 1, `porto solto na placa ${i}${f}`);
    for (const x of m.ilhas) assert.equal(x.portos.length > 0, x.tipo !== 'normal', `ilha sem porto na placa ${i}${f}`);
    assert.ok(m.ilhas.some((x) => x.caveiras === 1), `placa ${i}${f} sem ilha de 1 caveira`);
  }
});

test('qualquer arranjo físico das placas dá um mar todo navegável', () => {
  const rand = semente(9);
  let ruins = 0;
  for (let k = 0; k < 3000; k += 1) {
    const d = [0, 1, 2, 3, 4, 5].sort(() => rand() - 0.5).map((placa) => ({ placa, face: rand() < 0.5 ? 'a' : 'b', giro: Math.floor(rand() * 4) }));
    const m = { ...montarMapa(d, 18), navios: [] };
    const mar = m.casas.flatMap((v, i) => (v < 0 ? [i] : []));
    if (alcance(m, mar[0]).size !== mar.length) ruins += 1;
  }
  assert.equal(ruins, 0);
});

test('girar quatro vezes devolve a mesma placa', () => {
  assert.deepEqual(girar(PLACAS[0].a, 4).casas, girar(PLACAS[0].a, 0).casas);
});

test('chances de combate iguais às do manual', () => {
  const pct = (d) => Number((chance(Math.max(d, 0), Math.max(-d, 0)) * 100).toFixed(1));
  assert.deepEqual([2, 1, 0, -1, -2, -3].map(pct), [83.3, 72.2, 58.3, 41.7, 27.8, 16.7]);
});

test('empate favorece o atacante, e o mesmo navio não repete o alvo', () => {
  const { s, a, b } = arena();
  const t = aplicar(s, 'p0', { tipo: 'atacar', navio: a, alvo: { navio: b } }, { rand: faces(3, 3) });
  assert.equal(t.navios.find((n) => n.id === b).vidas, 2);
  assert.throws(() => aplicar(t, 'p0', { tipo: 'atacar', navio: a, alvo: { navio: b } }), /não pode ser atacado/);
});

test('defensor que afunda o atacante ganha o ponto, e o turno acaba sem navios', () => {
  const { s, a, b } = arena();
  s.navios.find((n) => n.id === a).vidas = 1;
  const t = aplicar(s, 'p0', { tipo: 'atacar', navio: a, alvo: { navio: b } }, { rand: faces(1, 6) });
  assert.equal(t.jogadores[1].saque, 1);
  assert.equal(t.turno.jogador, 'p1');
});

test('suborno aceito vira tratado e protege o alvo no turno', () => {
  const { s, a, b } = arena();
  dar(s, 'p1', { ouro: 2 });
  let t = aplicar(s, 'p0', { tipo: 'atacar', navio: a, alvo: { navio: b } });
  assert.equal(quemDecide(t), 'p1');
  t = aplicar(t, 'p1', { tipo: 'responder', da: { ouro: 2 } });
  t = aplicar(t, 'p0', { tipo: 'responder', aceita: true });
  assert.equal(t.jogadores[0].mao.ouro, 2);
  assert.throws(() => aplicar(t, 'p0', { tipo: 'atacar', navio: a, alvo: { navio: b } }), /não pode ser atacado/);
});

test('troca exige as cartas dos dois lados e não aceita número negativo', () => {
  const { s } = arena();
  dar(s, 'p0', { rum: 1 });
  dar(s, 'p1', { ferro: 1 });
  assert.throws(() => aplicar(s, 'p0', { tipo: 'propor', para: 'p1', da: { rum: -1 }, quer: {} }), /inválida/);
  let t = aplicar(s, 'p0', { tipo: 'propor', para: 'p1', da: { rum: 1 }, quer: { ferro: 1 } });
  t = aplicar(t, 'p1', { tipo: 'responder', aceita: true });
  assert.equal(t.jogadores[0].mao.ferro, 1);
  assert.equal(t.jogadores[1].mao.rum, 1);
  assert.deepEqual(t.turno.tratados, ['p1']);
});

test('enterrar 5 Ouro no nono ponto vence na hora', () => {
  const { s } = arena();
  s.jogadores[0].saque = 9 - pontos(s, 'p0');
  dar(s, 'p0', { ouro: 5 });
  const t = aplicar(s, 'p0', { tipo: 'enterrar' });
  assert.deepEqual(t.fim.vencedores, ['p0']);
});

test('cruzar a borda da Tempestade custa 2 cartas; andar dentro é de graça', () => {
  const { s, a } = arena();
  const n = s.navios.find((x) => x.id === a);
  const alvo = vizinhas(s, n.casa).find((c) => s.casas[c] < 0 && ligadas(s, n.casa, c) && !s.navios.some((x) => x.casa === c));
  s.tempestade = s.casas.findIndex((_, c) => { const q = { ...s, tempestade: c }; return naTempestade(q, alvo) && !naTempestade(q, n.casa); });
  assert.throws(() => aplicar(s, 'p0', { tipo: 'mover', navio: a, caminho: [alvo] }), /2 cartas/);
  dar(s, 'p0', { rum: 2 });
  assert.equal(totalCartas(aplicar(s, 'p0', { tipo: 'mover', navio: a, caminho: [alvo] }).jogadores[0].mao), 0);
});

test('peça construída depois do dado não anda; antes do dado, anda', () => {
  const { s, a } = arena();
  dar(s, 'p0', { madeira: 1, rum: 2 });
  assert.equal(aplicar(s, 'p0', { tipo: 'construir', item: 'mastro', navio: a }).navios.find((n) => n.id === a).vento, 0);
  s.fase = 'antes';
  const t = aplicar(aplicar(s, 'p0', { tipo: 'construir', item: 'mastro', navio: a }), 'p0', { tipo: 'rolar' }, { rand: faces(4) });
  assert.equal(t.navios.find((n) => n.id === a).vento, 1);
});

test('a linha "construiu" do diário diz qual peça foi', () => {
  const { s, a } = arena();
  dar(s, 'p0', { madeira: 1, rum: 2 });
  const d = aplicar(s, 'p0', { tipo: 'construir', item: 'mastro', navio: a }).diario.at(-1);
  assert.deepEqual([d.tipo, d.item], ['construiu', 'mastro']);
});

test('ninguém joga fora da vez, e a visão não vaza segredo', () => {
  const { s } = arena();
  assert.throws(() => aplicar(s, 'p1', { tipo: 'passar' }), /vez/);
  assert.throws(() => aplicar(s, 'p0', { tipo: 'constructor' }), /desconhecida/);
  const v = visao(s, 'p0');
  assert.equal(v.jogadores[1].mao, null);
  assert.equal(v.tesouros, undefined);
  assert.equal(v.baralho, undefined);
});
