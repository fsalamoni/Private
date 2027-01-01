/** Sala de espera e trabalho da equipe, contra o emulador: npm run test:servidor */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { FieldValue } from '../../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import { db, painel, partidas, salas, social } from '../../functions/apoio-teste.js';
import { CAPITAES } from '../../src/engine/extras.js';

const GENTE = { ze: 'Zé', lia: 'Lia', nino: 'Nino', chefe: 'Chefe', fiscal: 'Fiscal' };
const ativo = (uid) => partidas.perfilAtivo(db, uid);
const sala = async (id) => (await db.doc(`partidas/${id}`).get()).data();
const falha = (p, re) => assert.rejects(p, re);

before(async () => {
  await db.doc('config/global').delete();
  for (const [uid, nome] of Object.entries(GENTE)) await db.doc(`perfis/${uid}`).set({ nome, nomeBusca: nome.toLowerCase(), avatar: 0, lema: '', criadoEm: FieldValue.serverTimestamp() });
  await db.doc('administradores/fiscal').set({ email: 'fiscal@teste.local', ativo: true });
});
after(async () => { for (const c of await db.listCollections()) await db.recursiveDelete(c); await db.terminate(); });

test('dono muda as regras, a ordem e o comando; os outros só a própria cor', async () => {
  const { id } = await partidas.criar(db, await ativo('ze'), { modo: 'livre', vagas: 4, publica: false });
  const { codigo } = await sala(id);
  await partidas.entrar(db, await ativo('lia'), { codigo });
  await falha(salas.ajustar(db, await ativo('lia'), { id, meta: 7 }), /quem criou/);
  await salas.ajustar(db, await ativo('ze'), { id, modo: '2x2', vagas: 4, meta: 12, publica: true, dono: 'lia', status: 'fim' });
  let p = await sala(id);
  assert.deepEqual([p.modo, p.vagas, p.meta, p.publica, p.dono, p.status, p.codigo], ['2x2', 4, 12, true, 'ze', 'sala', codigo]);
  const [corZe] = p.assentos.map((a) => a.cor);
  await falha(salas.cor(db, await ativo('lia'), { id, cor: corZe }), /já está/);
  await salas.cor(db, await ativo('lia'), { id, cor: 'violeta' });
  await salas.subir(db, await ativo('ze'), { id, pessoa: 'lia' });
  p = await sala(id);
  assert.deepEqual(p.assentos.map((a) => a.id), ['lia', 'ze']);
  assert.equal(p.assentos[0].cor, 'violeta');
  await falha(salas.subir(db, await ativo('ze'), { id, pessoa: 'lia' }), /primeiro/);
  await falha(salas.subir(db, await ativo('ze'), { id, pessoa: 'nino' }), /não está mais/);
  await partidas.robo(db, await ativo('ze'), { id, nivel: 1 });
  await falha(salas.ajustar(db, await ativo('ze'), { id, modo: 'livre', vagas: 2 }), /Há 3/);
  await salas.passarComando(db, await ativo('ze'), { id, pessoa: 'lia' });
  assert.equal((await sala(id)).dono, 'lia');
  await falha(salas.passarComando(db, await ativo('ze'), { id, pessoa: 'ze' }), /quem criou/);
  await salas.lembrarDono(db, await ativo('ze'), { id });
  assert.match((await db.doc(`avisos/sala_${id}_lia`).get()).data().texto, /esperando/);
  await partidas.sair(db, 'ze', { id }); await partidas.sair(db, 'lia', { id });
});

test('quem foi tirado só volta com convite de amigo', async () => {
  const { id } = await partidas.criar(db, await ativo('ze'), { modo: 'livre', vagas: 2 });
  await partidas.entrar(db, await ativo('nino'), { id });
  assert.match((await db.doc(`avisos/sala_${id}_ze`).get()).data().texto, /encheu/);
  await partidas.robo(db, await ativo('ze'), { id, remover: 'nino' });
  const { codigo } = await sala(id);
  await falha(partidas.entrar(db, await ativo('nino'), { id }), /tirou/);
  await falha(partidas.entrar(db, await ativo('nino'), { codigo }), /tirou/);
  await social.amizade(db, await ativo('nino'), { uid: 'ze', acao: 'pedir' });
  await social.amizade(db, await ativo('ze'), { uid: 'nino', acao: 'aceitar' });
  await social.convidar(db, await ativo('ze'), { id, uid: 'nino' });
  await partidas.entrar(db, await ativo('nino'), { id });
  await partidas.sair(db, 'nino', { id }); await partidas.sair(db, 'ze', { id });
});

test('expulsão: só quem criou a sala desfaz, mesmo para quem já tinha convite', async () => {
  const amigos = (a, b) => db.doc(`amizades/${[a, b].sort().join('_')}`).set({ pessoas: [a, b].sort(), de: a, estado: 'amigos' });
  await amigos('ze', 'nino'); await amigos('lia', 'nino');
  const { id } = await partidas.criar(db, await ativo('ze'), { modo: 'livre', vagas: 3, publica: false });
  await partidas.entrar(db, await ativo('lia'), { codigo: (await sala(id)).codigo });
  await social.convidar(db, await ativo('ze'), { id, uid: 'nino' });
  await partidas.entrar(db, await ativo('nino'), { id });
  await partidas.robo(db, await ativo('ze'), { id, remover: 'nino' });
  let p = await sala(id);
  assert.deepEqual([p.membros, p.convidados, p.expulsos], [['ze', 'lia'], [], ['nino']]);
  await falha(social.convidar(db, await ativo('lia'), { id, uid: 'nino' }), /tirou/);
  await falha(partidas.entrar(db, await ativo('nino'), { codigo: p.codigo }), /tirou/);
  await social.convidar(db, await ativo('ze'), { id, uid: 'nino' });
  await partidas.entrar(db, await ativo('nino'), { id });
  p = await sala(id);
  assert.deepEqual([p.membros, p.expulsos], [['ze', 'lia', 'nino'], []]);
  for (const uid of ['nino', 'lia', 'ze']) await partidas.sair(db, uid, { id });
});

test('mapa, modo e capitão em lista não passam por texto', async () => {
  const { id } = await partidas.criar(db, await ativo('ze'), { modo: ['2x2'], vagas: 2, mapa: ['nevoa'], capitaes: true });
  const p = await sala(id);
  assert.deepEqual([p.modo, p.mapa], ['livre', 'classico']);
  const [nome] = Object.keys(CAPITAES);
  await falha(partidas.capitao(db, await ativo('ze'), { id, capitao: [nome] }), /desconhecido/);
  await partidas.capitao(db, await ativo('ze'), { id, capitao: nome });
  assert.equal((await sala(id)).assentos[0].capitao, nome);
  await partidas.sair(db, 'ze', { id });
});

test('partida rápida: entra na sala mais cheia ou abre uma', async () => {
  for (const d of (await db.collection('partidas').where('status', '==', 'sala').get()).docs) await d.ref.delete();
  const a = await salas.rapida(db, await ativo('ze'));
  assert.equal(a.nova, true);
  const b = await salas.rapida(db, await ativo('lia'));
  assert.equal(b.id, a.id);
  assert.deepEqual((await sala(a.id)).membros, ['ze', 'lia']);
  assert.equal((await salas.rapida(db, await ativo('lia'))).id, a.id, 'repetir não abre outra');
});

test('equipe: ficha, aviso, troca de nome, conversa e resposta a quem denunciou', async () => {
  const contas = { getUser: async (uid) => ({ uid, email: `${uid}@teste.local`, emailVerified: true }) };
  const como = (uid) => ({ db, contas, donoEmail: 'chefe@teste.local', auth: { uid, token: { email: `${uid}@teste.local`, email_verified: true } } });
  const fiscal = como('fiscal');
  const { id } = await partidas.criar(db, await ativo('nino'), { modo: 'livre', vagas: 3 });
  await db.collection(`partidas/${id}/recados`).add({ uid: 'nino', nome: 'Nino', texto: 'palavrão', em: FieldValue.serverTimestamp() });
  const den = await db.collection('denuncias').add({ porUid: 'lia', alvo: 'nino', alvoNome: 'Nino', partida: id, motivo: 'Xingou', aberta: true, em: FieldValue.serverTimestamp() });
  for (const op of ['pessoa', 'advertir', 'trocarNome', 'conversa', 'apagarRecado']) await falha(painel(como('lia'), { op, uid: 'nino', id, motivo: 'x' }), /restrita/);
  await falha(painel(fiscal, { op: 'pessoa', uid: '../x' }), /inválido/);

  const [r] = (await painel(fiscal, { op: 'conversa', id })).lista;
  assert.equal(r.texto, 'palavrão');
  await falha(painel(fiscal, { op: 'apagarRecado', id, recado: r.id }), /motivo/);
  await painel(fiscal, { op: 'apagarRecado', id, recado: r.id, motivo: 'Ofensa' });
  await painel(fiscal, { op: 'advertir', uid: 'nino', motivo: 'Respeite a mesa.' });
  await falha(painel(fiscal, { op: 'advertir', uid: 'chefe', motivo: 'x' }), /administrador/);
  await painel(fiscal, { op: 'trocarNome', uid: 'nino', motivo: 'Impróprio.' });
  assert.equal((await db.doc('perfis/nino').get()).data().nome, 'Capitão nino');
  await falha(painel(fiscal, { op: 'resolverDenuncia', id: den.id }), /decidido/);
  await painel(fiscal, { op: 'resolverDenuncia', id: den.id, motivo: 'Avisado' });
  await falha(painel(fiscal, { op: 'resolverDenuncia', id: den.id, motivo: 'De novo' }), /já resolveu/);
  const volta = (await db.doc(`avisos/denuncia_${den.id}_lia`).get()).data().texto;
  assert.ok(/analisou/.test(volta) && !/Avisado/.test(volta), 'a nota interna não vaza');

  const f = await painel(fiscal, { op: 'pessoa', uid: 'nino' });
  assert.equal(f.denuncias.length, 1);
  assert.deepEqual(f.registros.map((x) => x.acao).toSorted(), ['conta_advertida', 'denuncia_resolvida', 'nome_trocado', 'recado_apagado']);
  assert.equal(f.email, undefined);
  assert.equal((await painel(fiscal, { op: 'denuncias', resolvidas: true })).lista.some((x) => x.id === den.id), true);

  await painel(fiscal, { op: 'situacao', uid: 'nino', situacao: 'suspensa', dias: 3, motivo: 'Insistiu' });
  assert.deepEqual((await painel(fiscal, { op: 'pessoas', situacao: 'suspensa', busca: 'cap' })).lista.map((x) => x.uid), ['nino']);
  const resumo = await painel(fiscal, { op: 'resumo' });
  assert.equal(resumo.suspensas >= 1, true);
  assert.equal(resumo.chegaram.length, 7);
  assert.ok(resumo.chegaram.at(-1).n >= 5);
  const pedido = await db.collection('denuncias').add({ porUid: 'nino', alvo: 'nino', alvoNome: 'Capitão nino', partida: '', motivo: 'Foi engano', aberta: true, em: FieldValue.serverTimestamp() });
  await painel(fiscal, { op: 'resolverDenuncia', id: pedido.id, motivo: 'Mantida' });
  assert.match((await db.doc(`avisos/denuncia_${pedido.id}_nino`).get()).data().texto, /Mantida/);
});
