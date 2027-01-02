import test from 'node:test';
import assert from 'node:assert/strict';
import { aliados, aplicar, ilhasDe, jogador, naviosDe, novaPartida, quemDecide, visao, vizinhas } from '../src/engine/engine.js';
import { decidir } from '../src/engine/ai.js';
import { RECURSOS } from '../src/engine/data.js';
import { cacado, ehCoroa, navegarFrotas } from '../src/engine/frotas.js';
import { lerRegras, mudancas } from '../src/engine/regras.js';
import { faltaPara, objetivoDe, progresso } from '../src/engine/vitoria.js';
import { semente } from './apoio.js';

const gente = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, nome: `P${i}`, cor: 'jade', ia: true, nivel: 3 }));
const nova = (regras, mais = {}, k = 3) => novaPartida({ jogadores: gente(4), regras, ...mais }, semente(k), 0);
const vence = (modo, x = {}) => ({ vitoria: { modo, limite: 40, ...x } });
const cartas = (s) => [s.banco, s.baralho, ...s.jogadores.map((j) => j.mao)].reduce((t, m) => t + RECURSOS.reduce((u, r) => u + m[r], 0), 0);
function ateOFim(s, rand, olhar = () => {}) {
  for (let k = 0; !s.fim; k += 1) {
    assert.ok(k < 20000, 'a partida precisa acabar');
    const id = quemDecide(s);
    s = aplicar(s, id, decidir(visao(s, id), id, rand), { rand });
    olhar(s);
  }
  return s;
}
/** Passa da escolha das ilhas, para começar a mexer no estado à mão. */
function naVez(regras, mais, k) {
  let s = nova(regras, mais, k);
  const rand = semente(9);
  while (s.fase === 'escolha') { const id = quemDecide(s); s = aplicar(s, id, decidir(visao(s, id), id, rand), { rand }); }
  return s;
}
const passar = (s, rand = semente(1)) => { // rola se preciso e passa a vez
  const id = s.turno.jogador;
  if (s.fase === 'antes') s = aplicar(s, id, { tipo: 'rolar' }, { rand });
  return s.fim ? s : aplicar(s, id, { tipo: 'passar' }, { rand });
};
const TUDO = { regioes: { modo: 'regioes' }, frotas: { patrulha: 2, galeao: 1, procurado: true } };

test('modos, regiões e frotas: número ou nome errado é recusado com uma frase', () => {
  assert.throws(() => lerRegras({ vitoria: { modo: 'toString' } }), /Modo de vitória/);
  assert.throws(() => lerRegras({ vitoria: { ilhas: 2 } }), /Ilhas para vencer: escolha um número de 3 a 20/);
  assert.throws(() => lerRegras({ vitoria: { limite: 10.5 } }), /Limite/);
  assert.throws(() => lerRegras({ regioes: { modo: 'x' } }), /Divisão/);
  assert.throws(() => lerRegras({ regioes: { bonus: 9 } }), /região completa/);
  assert.throws(() => lerRegras({ frotas: { patrulha: -1 } }), /Patrulha/);
  assert.equal(lerRegras(vence('regioes')).regioes.modo, 'regioes', 'o objetivo de regiões divide o mapa');
  assert.equal(mudancas(vence('coroa')).length, 1);
  assert.equal(mudancas(TUDO).length, 4);
});

test('no jogo do manual nada disto existe no estado', () => {
  const s = naVez();
  assert.ok(s.coroa === undefined && s.posse === undefined && s.regioes === undefined);
  assert.ok(s.ilhas.every((i) => i.recurso === undefined));
  assert.equal(objetivoDe(s), `Chegue a ${s.meta} pontos.`);
});

for (const [nome, regras, mais] of [
  ['ilhas', vence('ilhas')], ['coroa', vence('coroa')], ['dominacao', vence('dominacao', { parte: 60 })], ['eliminacao', vence('eliminacao')],
  ['regioes', vence('regioes')], ['tesouro', vence('tesouro')], ['pontos com tudo ligado', TUDO], ['ilhas com tudo ligado', { ...TUDO, ...vence('ilhas') }],
  ['dominacao em duplas', vence('dominacao', { parte: 60 }), { modo: '2x2' }], ['eliminacao na névoa', { ...TUDO, ...vence('eliminacao') }, { mapa: 'nevoa' }], ['tesouro no hexágono', { ...vence('tesouro'), ...TUDO, grade: 'hexagonal' }],
]) {
  test(`a partida por ${nome} acaba, sem perder nem criar cartas`, () => {
    for (let k = 1; k <= 2; k += 1) {
      const rand = semente(k * 31);
      const inicio = novaPartida({ jogadores: gente(4), regras, ...mais }, rand, 0);
      const total = cartas(inicio);
      const s = ateOFim(inicio, rand, (x) => {
        assert.equal(cartas(x), total);
        assert.ok(x.navios.filter((n) => n.carga).length <= 1, 'só existe uma carga por vez');
        assert.ok(!x.jogadores.some((j) => j.fora && j.id === x.turno.jogador && !x.fim), 'quem saiu não joga');
      });
      const { feito, de } = progresso(s, s.fim.vencedores[0]);
      if (s.fim.motivo !== 'limite' && s.fim.motivo !== 'eliminacao') assert.ok(feito >= de);
      assert.ok(s.rodada <= 41 || nome.startsWith('pontos'));
      assert.ok(s.fim.vencedores.every((id) => !ehCoroa(id)));
    }
  });
}

test('conquista de ilhas: vence na hora em que completa o número', () => {
  const s = naVez(vence('ilhas', { ilhas: 4 }));
  const id = s.turno.jogador;
  const livres = s.ilhas.filter((i) => i.tipo === 'recurso' && !i.dono);
  livres.slice(0, 2).forEach((i) => { i.dono = id; });
  assert.equal(faltaPara(s, id), 'Falta 1 ilha.');
  const meio = passar(s);
  assert.equal(meio.fim ?? null, null);
  livres[2].dono = id;
  const fim = passar(s);
  assert.deepEqual([fim.fim.vencedores, fim.fim.motivo], [[id], 'ilhas']);
});

test('Ilha da Coroa: conta as rodadas de quem segura e zera quando muda de dono', () => {
  let s = naVez(vence('coroa', { rodadas: 2 }));
  const [a, b] = [s.turno.jogador, s.jogadores.find((j) => j.id !== s.turno.jogador).id];
  assert.ok(s.ilhas[s.coroa].caveiras > 1, 'ninguém começa com ela');
  s.ilhas[s.coroa].dono = a;
  s = passar(s);
  assert.deepEqual(s.posse, { quem: a, rodadas: 0 });
  s = { ...s, turno: { ...s.turno } };
  while (s.posse.rodadas < 1) s = passar(s);
  s.ilhas[s.coroa].dono = b;
  s = passar(s);
  assert.equal(s.posse.quem, b);
  while (!s.fim) { s.ilhas[s.coroa].dono = b; s = passar(s); }
  assert.deepEqual([s.fim.vencedores, s.fim.motivo], [[b], 'coroa']);
});

test('eliminação: sem navio e sem ilha a pessoa sai, a vez a pula e as cartas vão para quem a derrubou', () => {
  const s = naVez(vence('eliminacao'));
  const id = s.turno.jogador;
  const alvo = s.jogadores[(s.jogadores.findIndex((j) => j.id === id) + 1) % 4];
  for (const i of ilhasDe(s, alvo.id)) i.dono = null;
  s.navios = s.navios.filter((n) => n.dono !== alvo.id);
  const dele = RECURSOS.reduce((t, r) => t + alvo.mao[r], 0);
  const total = cartas(s);
  const d = passar(s);
  assert.ok(jogador(d, alvo.id).fora);
  assert.notEqual(d.turno.jogador, alvo.id);
  assert.equal(cartas(d), total);
  assert.equal(RECURSOS.reduce((t, r) => t + jogador(d, alvo.id).mao[r], 0), 0);
  if (dele) assert.match(d.diario.find((x) => x.tipo === 'fora').texto, /ficou com as cartas/);
  // só sobra um: acabou
  for (const j of d.jogadores) if (j.id !== id) { d.navios = d.navios.filter((n) => n.dono !== j.id); ilhasDe(d, j.id).forEach((i) => { i.dono = null; }); }
  const fim = aplicar({ ...d, turno: { ...d.turno, jogador: id }, fase: 'livre', pendente: null }, id, { tipo: 'passar' }, { rand: semente(2) });
  assert.deepEqual([fim.fim.vencedores, fim.fim.motivo], [[id], 'eliminacao']);
});

test('no limite de rodadas vence quem está mais perto do objetivo', () => {
  let s = naVez(vence('ilhas', { ilhas: 12, limite: 10 }));
  const quem = s.jogadores[2].id;
  s.ilhas.filter((i) => i.tipo === 'recurso' && !i.dono).slice(0, 2).forEach((i) => { i.dono = quem; });
  while (!s.fim) s = passar(s);
  assert.deepEqual([s.fim.vencedores, s.fim.motivo, s.rodada], [[quem], 'limite', 11]);
});

test('regiões: toda ilha de recursos tem uma região e rende o recurso dela, com bônus para quem a completa', () => {
  const s = naVez({ regioes: { modo: 'regioes', bonus: 2 } });
  const ilhas = s.ilhas.filter((i) => i.tipo === 'recurso');
  assert.equal(s.regioes.flatMap((r) => r.ilhas).length, ilhas.length);
  assert.ok(new Set(s.regioes.map((r) => r.recurso)).size === 4);
  s.tempestade = null;
  const id = s.jogadores[(s.jogadores.findIndex((j) => j.id === s.turno.jogador) + 1) % 4].id;
  const r = s.regioes[0];
  for (const i of s.ilhas) if (i.dono === id) i.dono = null;
  for (const i of r.ilhas) s.ilhas[i].dono = id;
  const antes = jogador(s, id).mao[r.recurso];
  const d = passar(s);
  assert.equal(d.turno.jogador, id);
  assert.equal(jogador(d, id).mao[r.recurso] - antes, r.ilhas.length + 2);
});

/** Põe um navio da Coroa ao lado do navio de `id`, em mar livre, com vida 1. */
function encostar(s, id, n) {
  const meu = naviosDe(s, id)[0];
  const casa = vizinhas(s, meu.casa).find((c) => s.casas[c] < 0 && !s.navios.some((x) => x.casa === c));
  s.muros = []; s.tempestade = null;
  s.navios.push({ id: 90, dono: 'coroa:espanhola', classe: 'galeao', destino: 0, casa, vidas: 1, mastros: 0, canhoes: 0, vento: 0, parado: false, atacou: [], ...n });
  return meu;
}
const sempre = (x) => () => x;
/** Ataca com a sorte do atacante: o primeiro dado alto, o segundo baixo. */
const sorte = () => { let k = 0; return () => (k++ % 2 ? 0 : 0.99); };
const atacar = (s, id, n, alvo) => {
  const d = aplicar({ ...s, fase: 'livre', turno: { ...s.turno, jogador: id, pontos: 0 } }, id, { tipo: 'atacar', navio: n.id, alvo: { navio: alvo } }, { rand: sorte() });
  return d.pendente ? aplicar(d, d.pendente.quem, { tipo: 'responder', da: {} }, { rand: sorte() }) : d; // o rival não oferece suborno
};

test('galeão espanhol rende 3 Ouro e patrulha rende 1 Ponto de Saque', () => {
  const s = naVez({ frotas: { galeao: 1, patrulha: 1, procurado: true } });
  const id = s.turno.jogador;
  const meu = encostar(s, id);
  const ouro = jogador(s, id).mao.ouro;
  const d = atacar(s, id, meu, 90);
  assert.equal(jogador(d, id).mao.ouro, ouro + 3);
  assert.equal(jogador(d, id).saque, 0);
  assert.equal(jogador(d, id).recompensa, 1);
  const p = naVez({ frotas: { patrulha: 1 } });
  const eu = encostar(p, id, { dono: 'coroa:britanica', classe: 'patrulha' });
  assert.equal(jogador(atacar(p, id, eu, 90), id).saque, 1);
});

test('galeão do tesouro: a carga passa para quem afundou e conta ao chegar a um porto próprio', () => {
  const s = naVez(vence('tesouro', { cargas: 1 }));
  const id = s.turno.jogador;
  for (const i of ilhasDe(s, id)) i.dono = null;
  const meu = encostar(s, id, { carga: true });
  let d = atacar(s, id, meu, 90);
  const n = d.navios.find((x) => x.id === meu.id);
  assert.ok(n.carga);
  assert.match(faltaPara(d, id), /a bordo/);
  assert.match(faltaPara(d, d.jogadores.find((j) => !aliados(d, j.id, id)).id), /está com/);
  const porto = d.ilhas.find((i) => i.tipo === 'recurso' && !i.dono);
  porto.dono = id;
  n.casa = porto.portos.find((c) => !d.navios.some((x) => x.casa === c));
  d = passar(d);
  assert.deepEqual([d.fim.vencedores, d.fim.motivo], [[id], 'tesouro']);
});

test('Procurado: quem afunda o procurado recebe a recompensa em Ouro, e ela zera', () => {
  const s = naVez({ frotas: { procurado: true } });
  const [id, rival] = [s.turno.jogador, s.jogadores.find((j) => j.id !== s.turno.jogador).id];
  jogador(s, rival).recompensa = 4;
  const meu = encostar(s, id, { dono: rival, classe: undefined });
  const ouro = jogador(s, id).mao.ouro;
  const d = atacar(s, id, meu, 90);
  assert.equal(jogador(d, id).mao.ouro, ouro + 4);
  assert.equal(jogador(d, rival).recompensa, 0);
  assert.equal(jogador(d, id).recompensa, 1);
});

test('a patrulha caça o mais procurado e nunca ataca o último navio de ninguém', () => {
  const s = naVez({ frotas: { patrulha: 1, procurado: true } });
  const [a, b] = s.jogadores;
  a.recompensa = 1; b.recompensa = 3;
  for (const j of [a, b]) s.navios = s.navios.filter((n) => n.dono !== j.id).concat(naviosDe(s, j.id).slice(0, 1));
  encostar(s, b.id, { dono: 'coroa:britanica', classe: 'patrulha', canhoes: 2, vidas: 2 });
  assert.equal(cacado(s), undefined);
  s.seq = 0; s.diario = [];
  navegarFrotas(s, sempre(0.5));
  assert.ok(!s.diario.some((d) => d.tipo === 'batalha'));
  s.navios.push({ ...naviosDe(s, b.id)[0], id: 91, casa: s.casas.findIndex((v, c) => v < 0 && !s.navios.some((n) => n.casa === c)) });
  assert.equal(cacado(s), b.id);
});
