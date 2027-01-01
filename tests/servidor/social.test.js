/** Amigos, convites, revanche, avisos, replay, temporada e torneio contra o emulador. */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, limit, orderBy, query, setDoc, setLogLevel, updateDoc, where,
} from 'firebase/firestore';
import { db as raiz, partidas, social, torneios } from '../../functions/apoio-teste.js';
import { visao } from '../../src/engine/engine.js';
import { montarFita } from '../../src/engine/replay.js';
import { temporadaAnterior, temporadaDe } from '../../src/engine/premios.js';

setLogLevel('silent');
const GENTE = ['s_lia', 's_rui', 's_eva', 's_ivo', 's_noa'];
const [lia, rui, eva, ivo, noa] = GENTE;
const apps = [];
const c = {};
const nega = (p, msg) => assert.rejects(p, (e) => e.code === 'permission-denied', msg);
const falha = (p, re) => assert.rejects(p, re);
const ativo = (uid) => partidas.perfilAtivo(raiz, uid);
const ler = async (caminho) => (await raiz.doc(caminho).get()).data();
const par = (a, b) => `amizades/${[a, b].sort().join('_')}`;

before(async () => {
  await raiz.doc('config/global').delete();
  for (const uid of GENTE) {
    const app = initializeApp({ projectId: 'demo-mare', apiKey: 'x' }, uid);
    c[uid] = getFirestore(app);
    connectFirestoreEmulator(c[uid], '127.0.0.1', 8080, { mockUserToken: { sub: uid } });
    apps.push(app);
    await raiz.doc(`perfis/${uid}`).set({ nome: uid.slice(2), nomeBusca: uid.slice(2), avatar: 1, lema: '' });
  }
});
after(() => Promise.all([...apps.map(deleteApp), raiz.terminate()]));

/** Joga pelos atrasados até a partida acabar, sem ninguém perder o lugar para a IA. */
async function terminar(id) {
  for (let i = 0; i < 600; i += 1) {
    const ref = raiz.doc(`partidas/${id}`);
    if ((await ref.get()).data().status === 'fim') return ler(`partidas/${id}`);
    await ref.update({ prazo: Date.now() - 1 });
    await partidas.cobrarSistema(raiz, id);
    const e = raiz.doc(`partidas/${id}/segredo/estado`);
    await e.set({ json: JSON.stringify({ ...JSON.parse((await e.get()).data().json), faltas: {} }) });
  }
  return assert.fail('a partida não terminou');
}

test('amizade: pedir, aceitar, recusar sem contar, e só os dois leem', async () => {
  await falha(social.amizade(raiz, await ativo(lia), { uid: lia, acao: 'pedir' }), /você/);
  await falha(social.amizade(raiz, await ativo(lia), { uid: 'ninguem', acao: 'pedir' }), /não encontrado/);
  await falha(social.amizade(raiz, await ativo(lia), { uid: '../perfis/x', acao: 'pedir' }), /inválida/);
  await social.amizade(raiz, await ativo(lia), { uid: rui, acao: 'pedir' });
  await falha(social.amizade(raiz, await ativo(lia), { uid: rui, acao: 'aceitar' }), /aberto/, 'não aceito meu próprio pedido');
  await nega(getDoc(doc(c[eva], par(lia, rui))));
  await nega(updateDoc(doc(c[rui], par(lia, rui)), { estado: 'amigos' }));
  const meus = await getDocs(query(collection(c[rui], 'amizades'), where('pessoas', 'array-contains', rui)));
  assert.equal(meus.docs[0].data().estado, 'pedido');
  await social.amizade(raiz, await ativo(rui), { uid: lia, acao: 'aceitar' });
  assert.equal((await ler(par(lia, rui))).estado, 'amigos');

  await social.amizade(raiz, await ativo(eva), { uid: lia, acao: 'pedir' });
  await social.amizade(raiz, await ativo(lia), { uid: eva, acao: 'recusar' });
  await social.amizade(raiz, await ativo(eva), { uid: lia, acao: 'desfazer' });
  await social.amizade(raiz, await ativo(eva), { uid: lia, acao: 'pedir' });
  assert.equal((await ler(par(lia, eva))).estado, 'recusado', 'quem foi recusado não consegue insistir');
  await social.amizade(raiz, await ativo(lia), { uid: eva, acao: 'pedir' });
  assert.equal((await ler(par(lia, eva))).de, lia, 'quem recusou pode mudar de ideia');
});

test('avisos: só a própria pessoa lê e apaga, ninguém cria', async () => {
  const meus = await getDocs(query(collection(c[rui], 'avisos'), where('para', '==', rui)));
  assert.equal(meus.size, 1);
  await nega(getDoc(doc(c[lia], meus.docs[0].ref.path)));
  await nega(setDoc(doc(c[lia], 'avisos/x'), { para: rui, texto: 'golpe' }));
  await deleteDoc(meus.docs[0].ref);
});

let sala;
test('convite abre sala privada só para amigo', async () => {
  ({ id: sala } = await partidas.criar(raiz, await ativo(lia), { modo: 'livre', vagas: 2, publica: false, meta: 5 }));
  await falha(social.convidar(raiz, await ativo(lia), { id: sala, uid: ivo }), /amigos/);
  await falha(partidas.entrar(raiz, await ativo(rui), { id: sala }), /privada/);
  await social.convidar(raiz, await ativo(lia), { id: sala, uid: rui });
  await getDoc(doc(c[rui], `partidas/${sala}`));
  await nega(getDoc(doc(c[ivo], `partidas/${sala}`)));
  await partidas.entrar(raiz, await ativo(rui), { id: sala });
  assert.equal((await ler(`avisos/convite_${sala}_${rui}`)).url, `/sala/${sala}`);
});

test('visual: o servidor só aceita o que foi conquistado', async () => {
  assert.equal((await social.visual(raiz, await ativo(lia), { vela: 'dourada', bandeira: 'coroa' })).vela, 'lona');
  await raiz.doc(`perfis/${lia}`).update({ feitos: { torneios: 1 } });
  assert.deepEqual(await social.visual(raiz, await ativo(lia), { vela: 'dourada', bandeira: 'coroa' }), { vela: 'dourada', bandeira: 'caveira' });
  await nega(updateDoc(doc(c[lia], `perfis/${lia}`), { visual: { vela: 'real', bandeira: 'coroa' } }));
  await nega(updateDoc(doc(c[lia], `perfis/${lia}`), { feitos: { vitorias: 99 } }));
});

test('partida online soma feitos e temporada, e o replay refaz a mesa sem segredo', async () => {
  await partidas.iniciar(raiz, await ativo(lia), { id: sala });
  const p = await terminar(sala);
  const t = temporadaDe(Date.now());
  const [a, b] = [await ler(`temporadas/${t}/capitaes/${lia}`), await ler(`temporadas/${t}/capitaes/${rui}`)];
  assert.equal(a.pontos + b.pontos, 4);
  assert.equal((await ler(`perfis/${rui}`)).feitos.partidas, 1);
  await nega(setDoc(doc(c[lia], `temporadas/${t}/capitaes/${lia}`), { pontos: 999 }));
  await nega(getDocs(collection(c[ivo], `partidas/${sala}/lances`)));
  const s = await getDocs(collection(c[rui], `partidas/${sala}/lances`));
  const partes = s.docs.flatMap((d) => d.data().partes).sort((x, y) => x.v - y.v);
  const fita = partes.flatMap((x) => JSON.parse(gunzipSync(x.gz.toUint8Array()).toString()));
  const fim = montarFita(fita).at(-1);
  const real = JSON.parse(p.visao);
  for (const k of ['navios', 'ilhas', 'fim', 'seq', 'diario']) assert.deepEqual(fim[k], real[k], k);
  assert.ok(!JSON.stringify(fita).includes('"baralho"'));
});

test('Névoa: a fita mostra todos os navios e só abre quando a partida acaba', async () => {
  const { id } = await partidas.criar(raiz, await ativo(lia), { modo: 'livre', vagas: 2, meta: 5, mapa: 'nevoa' });
  await partidas.entrar(raiz, await ativo(rui), { id });
  await partidas.iniciar(raiz, await ativo(lia), { id });
  const lances = () => getDocs(collection(c[rui], `partidas/${id}/lances`));
  await nega(lances());
  // O diário de cada pessoa vai em maos/{uid}: a visão pública corta o que acontece no mar, até de quem participou.
  for (let i = 0; i < 30 && (await ler(`partidas/${id}`)).status !== 'fim'; i += 1) {
    await raiz.doc(`partidas/${id}`).update({ prazo: Date.now() - 1 });
    await partidas.cobrarSistema(raiz, id);
    const e = raiz.doc(`partidas/${id}/segredo/estado`); // sem faltas, ninguém perde o lugar para a IA
    await e.set({ json: JSON.stringify({ ...JSON.parse((await e.get()).data().json), faltas: {} }) });
  }
  const p =await ler(`partidas/${id}`);
  const estado = JSON.parse((await ler(`partidas/${id}/segredo/estado`)).json);
  const meu = JSON.parse((await getDoc(doc(c[rui], `partidas/${id}/maos/${rui}`))).data().diario);
  assert.deepEqual(meu, JSON.parse(JSON.stringify(visao(estado, rui).diario)), 'diário pessoal igual ao da visão da pessoa');
  assert.ok(meu.length >= JSON.parse(p.visao).diario.length, 'nunca menos que o público');
  await nega(getDoc(doc(c[rui], `partidas/${id}/maos/${lia}`)));
  assert.equal((await ler(`partidas/${sala}/maos/${rui}`)).diario, undefined, 'fora da Névoa o diário público basta');
  await terminar(id);
  const partes = (await lances()).docs.flatMap((d) => d.data().partes).sort((x, y) => x.v - y.v);
  const vistas = montarFita(partes.flatMap((x) => JSON.parse(gunzipSync(x.gz.toUint8Array()).toString())));
  assert.ok(vistas.some((v) => !v.fim && v.navios.length >= 2), 'navios aparecem no meio da partida');
  assert.ok(!JSON.stringify(vistas).includes('"baralho"'));
});

test('revanche: quem pede abre, o outro entra na mesma sala', async () => {
  await falha(partidas.revanche(raiz, await ativo(ivo), { id: sala }), /participa/);
  const r1 = await partidas.revanche(raiz, await ativo(rui), { id: sala });
  const r2 = await partidas.revanche(raiz, await ativo(lia), { id: sala });
  assert.equal(r1.id, r2.id);
  const n = await ler(`partidas/${r1.id}`);
  assert.deepEqual([n.status, n.membros, n.meta, n.publica, n.visao, n.vez], ['sala', [rui, lia], 5, false, null, undefined]);
  await partidas.iniciar(raiz, await ativo(rui), { id: r1.id });
  await falha(partidas.revanche(raiz, await ativo(rui), { id: r1.id }), /não acabou/);
});

test('aviso de vez: só para quem recebeu a vez, e aparelho morto é esquecido', async () => {
  const token = (x) => `${x}-aparelho-de-teste`;
  await social.aparelho(raiz, await ativo(lia), { token: token('a'), ligar: true });
  await social.aparelho(raiz, await ativo(lia), { token: token('b'), ligar: true });
  const enviados = [];
  const carteiro = { sendEachForMulticast: async (m) => { enviados.push(m); return { successCount: 1, responses: m.tokens.map((x) => (x === token('b') ? { error: { code: 'messaging/registration-token-not-registered' } } : {})) }; } };
  const base = { nome: 'Mesa', status: 'jogando', membros: [lia, rui] };
  await social.avisarVez(raiz, carteiro, 'x', { ...base, vez: rui }, { ...base, vez: lia });
  await social.avisarVez(raiz, carteiro, 'x', { ...base, vez: lia }, { ...base, vez: lia });
  await social.avisarVez(raiz, carteiro, 'x', { ...base, vez: lia }, { ...base, vez: null, status: 'fim' });
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].data.url, '/sala/x');
  assert.deepEqual((await ler(`aparelhos/${lia}`)).tokens, [token('a')]);
  await social.aparelho(raiz, await ativo(rui), { token: token('a'), ligar: true });
  assert.deepEqual((await ler(`aparelhos/${lia}`)).tokens, [], 'o aparelho passou para outra conta');
  await nega(getDoc(doc(c[lia], `aparelhos/${lia}`)));
});

test('repartir: mesas equilibradas e, no máximo, um passa direto', () => {
  for (let n = 3; n <= 32; n += 1) {
    for (const m of [2, 3, 4]) {
      const g = torneios.repartir(Array.from({ length: n }, (_, i) => i), m).map((x) => x.length);
      assert.equal(g.reduce((a, b) => a + b), n);
      assert.ok(Math.max(...g) <= m && Math.max(...g) - Math.min(...g) <= 1, `${n}/${m}: ${g}`);
    }
  }
});

test('torneio: inscrição, fases, abandono e campeão premiado uma vez só', async () => {
  const { id } = await torneios.criarTorneio(raiz, await ativo(lia), { vagas: 5, porMesa: 2, meta: 5, publico: false, mapa: 'gelo', tamanho: 'grande', eventos: true, capitaes: true, desenho: ['x'] });
  await falha(torneios.entrarTorneio(raiz, await ativo(rui), { id }), /código/);
  await nega(getDoc(doc(c[rui], `torneios/${id}`)));
  await falha(torneios.iniciarTorneio(raiz, await ativo(lia), { id }), /pelo menos 3/);
  const { codigo } = await ler(`torneios/${id}`);
  for (const u of [rui, eva, ivo, noa]) await torneios.entrarTorneio(raiz, await ativo(u), { codigo });
  await falha(torneios.iniciarTorneio(raiz, await ativo(rui), { id }), /quem criou/);
  await torneios.iniciarTorneio(raiz, await ativo(lia), { id });
  await nega(updateDoc(doc(c[lia], `torneios/${id}`), { campeao: lia }));
  let t = await ler(`torneios/${id}`);
  assert.equal(t.mesas.length, 3);
  const mesa = await ler(`partidas/${t.mesas.find((m) => m.partida).partida}`);
  const aberta = JSON.parse(mesa.visao);
  assert.deepEqual([mesa.mapa, aberta.mapa, aberta.opcoes], ['gelo', 'gelo', { capitaes: true, eventos: true, missoes: false }]);
  assert.ok(aberta.jogadores.every((j) => j.capitao), 'capitão sorteado para todos');
  assert.equal(aberta.casas.length, 18 * 18, 'a mesa sai no tamanho de mar do torneio');
  assert.equal(t.mesas.filter((m) => m.fechada).length, 1, 'cinco pessoas em duplas: uma passa direto');

  // Na primeira mesa alguém abandona: o outro passa na hora.
  const [m1, m2] = t.mesas.filter((m) => m.partida);
  await partidas.sair(raiz, m1.uids[0], { id: m1.partida });
  assert.ok(torneios.decidida(await ler(`partidas/${m1.partida}`)));
  await torneios.avancar(raiz, id);
  await torneios.avancar(raiz, id);
  t = await ler(`torneios/${id}`);
  assert.equal(t.mesas.find((m) => m.partida === m1.partida).vencedor, m1.uids[1]);
  assert.equal(t.fase, 1, 'a fase espera a outra mesa');

  // O relógio do servidor cobra a mesa parada.
  await raiz.doc(`partidas/${m2.partida}`).update({ prazo: Date.now() - 1, prazoTorneio: Date.now() - 1 });
  const v = (await ler(`partidas/${m2.partida}`)).versao;
  await torneios.cobrarAtrasados(raiz);
  assert.equal((await ler(`partidas/${m2.partida}`)).versao, v + 1);

  for (let f = 0; f < 4 && (t = await ler(`torneios/${id}`)).status !== 'fim'; f += 1) {
    for (const m of t.mesas.filter((x) => !x.fechada)) await terminar(m.partida);
    await Promise.all([torneios.avancar(raiz, id), torneios.avancar(raiz, id)]);
  }
  assert.equal(t.status, 'fim');
  assert.ok(GENTE.includes(t.campeao));
  const antes = t.campeao === lia ? 1 : 0; // a Lia ganhou um de mentira no teste do visual
  assert.equal((await ler(`perfis/${t.campeao}`)).feitos.torneios, 1 + antes);
});

test('temporada fecha uma vez e premia o pódio', async () => {
  const t = temporadaAnterior(temporadaDe(Date.now()));
  await [5, 9, 9, 1].reduce((f, pontos, i) => f.then(() => raiz.doc(`temporadas/${t}/capitaes/${GENTE[i]}`)
    .set({ uid: GENTE[i], nome: GENTE[i], pontos, vitorias: i, partidas: 3 })), Promise.resolve());
  assert.equal(await social.fecharTemporada(raiz), true);
  assert.equal(await social.fecharTemporada(raiz), false);
  assert.deepEqual((await ler(`temporadas/${t}`)).podio.map((x) => x.uid), [eva, rui, lia]);
  assert.equal((await ler(`perfis/${eva}`)).feitos.podios, 1);
  assert.equal((await ler(`perfis/${ivo}`)).feitos?.podios, undefined);
  await getDocs(query(collection(c[noa], `temporadas/${t}/capitaes`), orderBy('pontos', 'desc'), limit(50)));
});

test('excluir conta apaga amizades, avisos, temporada e inscrição', async () => {
  await social.esquecer(raiz, lia);
  await torneios.esquecerTorneios(raiz, lia);
  for (const q of [
    raiz.collection('amizades').where('pessoas', 'array-contains', lia), raiz.collection('avisos').where('para', '==', lia),
    raiz.collectionGroup('capitaes').where('uid', '==', lia), raiz.collection('torneios').where('membros', 'array-contains', lia),
  ]) assert.equal((await q.get()).size, 0);
});
