/** Progresso que acompanha a conta: juntar dois aparelhos sem perder nem repetir nada. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { diarioLocal, feitosLocais, guardarMapas, lembrado, lembrar, meusMapas, registrarPartida, todosOsMapas } from '../src/core/aparelho.js';
import { adotarDono, iguais, juntar, lerLocal, sincronizar, ligarGuardado } from '../src/core/guardado.js';
import { capitulosVencidos, concluir } from '../src/game/campanha.js';
import { ajustar, pessoais } from '../src/game/som.js';
import { novaPartida } from '../src/engine/engine.js';

const mapa = (id, em, x = {}) => ({ id, em, criado: 1, nome: id, clima: 'classico', linhas: ['.'], ...x });
const celular = { campanha: 5, feitos: { cel: { partidas: 10 } }, mapas: [mapa('a', 1), mapa('b', 9, { apagado: true })], ajustes: { texto: 'grande', em: 20 } };
const pc = { campanha: 2, feitos: { pc: { partidas: 8, vitorias: 1 }, cel: { partidas: 7 } }, mapas: [mapa('a', 4, { nome: 'novo' }), mapa('b', 2), mapa('c', 3)], ajustes: { texto: 'normal', em: 10 } };

test('juntar fica com o maior progresso, e a ordem não importa', () => {
  const j = juntar(celular, pc);
  assert.equal(j.campanha, 5);
  assert.deepEqual(j.feitos, { cel: { partidas: 10 }, pc: { partidas: 8, vitorias: 1 } });
  assert.deepEqual(j.mapas.map((m) => [m.id, m.nome, Boolean(m.apagado)]), [['a', 'novo', false], ['b', 'b', true], ['c', 'c', false]]);
  assert.equal(j.ajustes.texto, 'grande');
  assert.ok(iguais(j, juntar(pc, celular)));
  assert.ok(iguais(j, juntar(j, celular)), 'repetir não soma de novo');
  assert.ok(iguais(juntar({}, pc), juntar(pc, {})), 'conta nova, ainda sem documento');
});

test('mapas: o antigo ganha identidade, o apagado deixa marca e editar não duplica', () => {
  lembrar('mapas:v1', [{ nome: 'Velho', linhas: ['..'], clima: 'gelo' }]);
  const [velho] = meusMapas();
  assert.ok(velho.id);
  guardarMapas([velho, { nome: 'Outro', linhas: ['P.'], clima: 'classico' }]);
  const [v, o] = meusMapas();
  assert.equal(v.em, velho.em, 'quem não mudou não ganha data nova');
  guardarMapas([{ ...v, nome: 'Renomeado' }]);
  assert.deepEqual(meusMapas().map((m) => m.nome), ['Renomeado']);
  assert.ok(todosOsMapas().find((m) => m.id === o.id).apagado);
});

test('feitos antigos viram a conta deste aparelho, uma vez só', () => {
  lembrar('feitos', { partidas: 4 });
  assert.deepEqual(feitosLocais(), { partidas: 4 });
  assert.deepEqual(feitosLocais(), { partidas: 4 });
  assert.equal(lembrado('feitos'), null);
});

test('conta: leva o que foi jogado sem ela, junta com o que já tinha e separa quem divide o aparelho', async () => {
  globalThis.window ??= new EventTarget();
  globalThis.document ??= Object.assign(new EventTarget(), { visibilityState: 'visible', documentElement: { dataset: {} } });
  const banco = { ana: { campanha: 6, feitos: { pc: { partidas: 3 } }, mapas: [], ajustes: { ...pessoais(), contraste: true, em: Date.now() + 1000 } } };
  let gravou = 0;
  const fb = { db: 0, F: {
    doc: (_, __, uid) => uid,
    runTransaction: (_, f) => f({ get: async (uid) => ({ data: () => structuredClone(banco[uid]) }), set: (uid, v) => { gravou += 1; banco[uid] = structuredClone(v); } }),
  } };
  concluir(1);
  let soltar = ligarGuardado(fb, 'ana');
  await sincronizar();
  assert.equal(capitulosVencidos(), 6);
  assert.deepEqual(feitosLocais(), { partidas: 7 });
  assert.equal(pessoais().contraste, true);
  assert.equal(banco.ana.mapas.length, todosOsMapas().length);
  const antes = gravou;
  await sincronizar();
  assert.equal(gravou, antes, 'sem novidade, não grava');
  soltar();

  concluir(6); // jogou depois de sair: ainda é da Ana
  soltar = ligarGuardado(fb, 'bia');
  await sincronizar();
  assert.equal(capitulosVencidos(), 0);
  assert.deepEqual([feitosLocais(), meusMapas()], [{}, []]);
  assert.equal(banco.bia.campanha, 0);
  soltar();

  ligarGuardado(fb, 'ana')();
  adotarDono('ana');
  assert.equal(capitulosVencidos(), 7, 'o que esperava pela Ana voltou');
});

test('preferência trocada aqui ganha data; a que vem da conta mantém a dela', () => {
  ajustar({ texto: 'maior' });
  assert.ok(pessoais().em > 1);
  ajustar({ texto: 'normal', em: 5 });
  assert.equal(lerLocal().ajustes.em, 5);
  ajustar({ som: false });
  assert.equal(pessoais().em, 5, 'som é de cada aparelho');
});

test('diário: a partida contra a IA entra com placar e soma do mapa, e dois aparelhos se juntam sem repetir', () => {
  lembrar('diario', null); lembrar('capitulo', 2);
  const antes = feitosLocais().em_gelo || 0;
  const s = { ...novaPartida({ modo: 'livre', mapa: 'gelo', jogadores: [{ id: 'j0', nome: 'Ana', cor: 'rubi' }, { id: 'j1', nome: 'Bento', cor: 'ouro', ia: true }] }), fim: { vencedores: ['j0'] } };
  registrarPartida(s);
  const [p] = diarioLocal();
  assert.deepEqual([p.venceu, p.mapa, p.capitulo, p.mesa.length, p.mesa[0].eu], [true, 'gelo', 2, 2, true]);
  assert.equal(typeof p.mesa[0].pontos, 'number');
  assert.deepEqual([feitosLocais().em_gelo, feitosLocais().venceu_gelo], [antes + 1, 1]);
  const muitas = Array.from({ length: 50 }, (_, i) => ({ id: `v${i}`, em: i }));
  const j = juntar({ diario: [p] }, { diario: [p, ...muitas] });
  assert.equal(j.diario.length, 50);
  assert.equal(j.diario[0].id, p.id);
  assert.ok(iguais(j, juntar({ diario: muitas }, j)));
});
