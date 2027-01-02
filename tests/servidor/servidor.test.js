/** Servidor e regras do Firestore contra o emulador: npm run test:servidor */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  addDoc, collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, orderBy, query, serverTimestamp, setDoc, setLogLevel, updateDoc, where,
} from 'firebase/firestore';
import { db as raiz, medidas, partidas, painel, social } from '../../functions/apoio-teste.js';

setLogLevel('silent');
const apps = [];
/** Cliente do navegador logado como `uid` (ou visitante). */
function cliente(uid) {
  const app = initializeApp({ projectId: 'demo-mare', apiKey: 'x' }, uid || 'visitante');
  const d = getFirestore(app);
  connectFirestoreEmulator(d, '127.0.0.1', 8080, uid ? { mockUserToken: { sub: uid } } : {});
  apps.push(app);
  return d;
}
const nega = (p, msg) => assert.rejects(p, (e) => e.code === 'permission-denied', msg);
const falha = (p, re) => assert.rejects(p, re);
const perfil = (nome) => ({ nome, nomeBusca: nome.toLowerCase(), avatar: 1, lema: '', criadoEm: serverTimestamp() });

let ana; let bia; let caio; let fora; let sala;
const ativo = (uid) => partidas.perfilAtivo(raiz, uid);

before(async () => {
  ana = cliente('ana'); bia = cliente('bia'); caio = cliente('caio'); fora = cliente();
  await setDoc(doc(ana, 'perfis/ana'), perfil('Ana'));
  await setDoc(doc(bia, 'perfis/bia'), perfil('Bia'));
  await setDoc(doc(caio, 'perfis/caio'), perfil('Caio'));
});
after(() => Promise.all([...apps.map(deleteApp), raiz.terminate()]));

test('perfil: cada um só mexe no próprio, e não nas vitórias nem na situação', async () => {
  await nega(setDoc(doc(ana, 'perfis/outra'), perfil('Outra')));
  await nega(updateDoc(doc(ana, 'perfis/bia'), { lema: 'oi' }));
  await nega(updateDoc(doc(ana, 'perfis/ana'), { vitorias: 99 }));
  await nega(updateDoc(doc(ana, 'perfis/ana'), { situacao: 'ativa' }));
  await nega(updateDoc(doc(ana, 'perfis/ana'), { email: 'a@b.c' }));
  await updateDoc(doc(ana, 'perfis/ana'), { lema: 'Vento em popa' });
  await updateDoc(doc(ana, 'perfis/ana'), { avatar: 15 }); // são 16 retratos: 0 a 15
  await nega(updateDoc(doc(ana, 'perfis/ana'), { avatar: 16 }));
  await nega(updateDoc(doc(ana, 'perfis/ana'), { avatar: -1 }));
  await nega(getDoc(doc(fora, 'perfis/ana')), 'visitante não lê perfil');
});

test('progresso guardado: só a própria pessoa lê e grava, e no formato certo', async () => {
  const jogo = { campanha: 3, feitos: { a1: { partidas: 2 } }, mapas: [{ id: 'm', nome: 'Baía', linhas: ['..', '..'], clima: 'classico', em: 5, criado: 5 }], ajustes: { texto: 'grande', em: 9 } };
  const ref = (d, uid = 'ana') => doc(d, `perfis/${uid}/guardado/jogo`);
  await setDoc(ref(ana), jogo);
  assert.deepEqual((await getDoc(ref(ana))).data(), jogo);
  await nega(getDoc(ref(bia)), 'outra pessoa não lê');
  await nega(setDoc(ref(bia), jogo), 'outra pessoa não grava');
  await nega(getDoc(ref(fora)));
  await nega(setDoc(ref(ana), { ...jogo, campanha: 'oito' }));
  await nega(setDoc(ref(ana), { ...jogo, vitorias: 9 }));
  const feita = { id: 'x', em: 1, venceu: true, mapa: 'gelo', modo: 'livre', rodada: 9, capitulo: null, mesa: [{ nome: 'Ana', avatar: 0, cor: 'rubi', pontos: 10, eu: true }] };
  await setDoc(ref(ana), { ...jogo, diario: [feita] });
  await nega(setDoc(ref(ana), { ...jogo, diario: Array(51).fill(feita) }), 'o diário guarda 50 partidas');
  await nega(setDoc(doc(ana, 'perfis/ana/guardado/outro'), jogo));
  await nega(setDoc(ref(cliente('semperfil'), 'semperfil'), jogo), 'sem perfil não guarda');
});

test('sala privada: só entra com código, e ninguém de fora lê', async () => {
  const { id } = await partidas.criar(raiz, await ativo('ana'), { modo: 'livre', vagas: 3, publica: false, meta: 5 });
  sala = id;
  await nega(getDoc(doc(bia, `partidas/${id}`)));
  await falha(partidas.entrar(raiz, await ativo('bia'), { id }), /privada/);
  const { codigo } = (await getDoc(doc(ana, `partidas/${id}`))).data();
  await partidas.entrar(raiz, await ativo('bia'), { codigo: codigo.toLowerCase() });
  assert.deepEqual((await getDoc(doc(bia, `partidas/${id}`))).data().membros, ['ana', 'bia']);
  await falha(partidas.robo(raiz, await ativo('bia'), { id, nivel: 2 }), /quem criou/);
  await partidas.robo(raiz, await ativo('ana'), { id, nivel: 2 });
  await falha(partidas.entrar(raiz, await ativo('caio'), { codigo }), /cheia/);
});

test('convidado: entra só com o código, não abre sala nem faz amigos, e não conta para o ranking', async () => {
  const anonimo = (identities = {}) => ({ uid: 'gil', token: { firebase: { sign_in_provider: 'anonymous', identities } } });
  assert.equal(partidas.ehConvidado(anonimo()), true);
  assert.equal(partidas.ehConvidado(anonimo({ email: ['a@b.c'] })), false, 'criou conta depois');
  assert.equal(partidas.ehConvidado({ uid: 'ana', token: { firebase: { sign_in_provider: 'password', identities: {} } } }), false);
  await setDoc(doc(cliente('gil'), 'perfis/gil'), perfil('Gil'));
  const gil = () => partidas.perfilAtivo(raiz, 'gil', true);
  for (const op of ['criar', 'rapida', 'amizade', 'convidar', 'aparelho', 'criarTorneio', 'entrarTorneio']) assert.throws(() => partidas.conferirConvidado({ convidado: true }, op), /conta/);
  for (const op of ['agir', 'voltar']) partidas.conferirConvidado({ convidado: true }, op);
  partidas.conferirConvidado({ convidado: false }, 'criar');

  const { id } = await partidas.criar(raiz, await ativo('ana'), { modo: 'livre', vagas: 2, meta: 5 });
  const ver = async () => (await raiz.doc(`partidas/${id}`).get()).data();
  const { codigo } = await ver();
  await falha(partidas.entrar(raiz, await gil(), { codigo }), /desligada/);
  await raiz.doc('config/global').set({ convidados: true }, { merge: true });
  await falha(partidas.entrar(raiz, await gil(), { id }), /código/);
  await partidas.entrar(raiz, await gil(), { codigo });
  assert.equal((await ver()).assentos[1].convidado, true);

  await partidas.iniciar(raiz, await ativo('ana'), { id });
  // Falta um lance para a partida acabar: o tempo total já passou.
  const ref = raiz.doc(`partidas/${id}/segredo/estado`);
  const s = JSON.parse((await ref.get()).data().json);
  await ref.set({ json: JSON.stringify({ ...s, terminaEm: 1 }) });
  for (let i = 0; i < 60 && (await ver()).status === 'jogando'; i += 1) {
    await raiz.doc(`partidas/${id}`).update({ prazo: 1 });
    await partidas.cobrar(raiz, await ativo('ana'), { id });
  }
  assert.equal((await ver()).status, 'fim');
  const nota = async (u) => (await raiz.doc(`perfis/${u}`).get()).data();
  assert.deepEqual([(await nota('ana')).disputadas, (await nota('gil')).partidas], [undefined, undefined]);
  await raiz.doc('perfis/gil').delete(); // os testes seguintes contam pessoas
  await partidas.apagar(raiz, id);
});

test('convidado sumido há 30 dias sai na faxina; conta de verdade nunca', () => {
  const agora = Date.parse('2027-03-01');
  const conta = (uid, dia, x = {}) => ({ uid, providerData: [], metadata: { creationTime: '2026-01-01', lastRefreshTime: dia }, ...x });
  const lista = [conta('velho', '2027-01-01'), conta('novo', '2027-02-20'), conta('dona', '2026-02-01', { email: 'a@b.c', providerData: [{}] })];
  assert.deepEqual(social.convidadosSumidos(lista, agora).map((u) => u.uid), ['velho']);
});

test('contagem de uso: só soma nomes conhecidos, ninguém lê, e o painel compara com quem chegou na época certa', async () => {
  await medidas.medir(raiz, { novo: 1, partida: 9999, uid: 'ana', fim: -3, fimOnline: 5, volta1: 'x' });
  const hoje = raiz.doc(`medidas/${medidas.diaDe()}`);
  const d = (await hoje.get()).data();
  assert.deepEqual([d.novo, d.partida, d.uid, d.fim, d.volta1], [1, 20, undefined, undefined, undefined]);
  await nega(getDoc(doc(ana, `medidas/${medidas.diaDe()}`)));
  const agora = Date.parse('2027-03-01T15:00:00Z');
  const dia = (n) => medidas.diaDe(agora - n * 86400000);
  const r = medidas.resumir({ [dia(0)]: { volta7: 2, novo: 50, estreou: 20, fim: 1, fimOnline: 1, jogadasOnline: 90, partida: 4 }, [dia(7)]: { novo: 10 }, [dia(36)]: { novo: 5 }, [dia(40)]: { novo: 99 } }, agora);
  assert.deepEqual(r.volta7, { n: 2, de: 15 });
  assert.deepEqual(r.estreia, { n: 20, de: 60 });
  assert.deepEqual([r.fim, r.jogadas], [{ n: 2, de: 4 }, { n: 90, de: 1 }]);
});

test('listas da tela de salas passam pelas regras', async () => {
  const { id } = await partidas.criar(raiz, await ativo('caio'), { modo: 'livre', vagas: 4 });
  const abertas = await getDocs(query(collection(bia, 'partidas'), where('publica', '==', true), where('status', '==', 'sala')));
  assert.deepEqual(abertas.docs.map((d) => d.id), [id]);
  const minhas = await getDocs(query(collection(bia, 'partidas'), where('membros', 'array-contains', 'bia')));
  assert.equal(minhas.size, 1);
  await nega(getDocs(collection(bia, 'partidas')), 'lista sem filtro');
  await getDocs(query(collection(bia, 'perfis'), orderBy('vitorias', 'desc')));
});

test('partida: o cliente não grava nada, não vê segredo nem a mão dos outros', async () => {
  await falha(partidas.iniciar(raiz, await ativo('bia'), { id: sala }), /quem criou/);
  await partidas.iniciar(raiz, await ativo('ana'), { id: sala });
  const p = (await getDoc(doc(ana, `partidas/${sala}`))).data();
  assert.equal(p.status, 'jogando');
  const v = JSON.parse(p.visao);
  assert.ok(v.jogadores.every((j) => j.mao === null), 'mão escondida na visão pública');
  assert.equal(v.tesouros, undefined);
  assert.ok((await getDoc(doc(ana, `partidas/${sala}/maos/ana`))).data().mao);
  await nega(getDoc(doc(ana, `partidas/${sala}/maos/bia`)));
  await nega(getDoc(doc(ana, `partidas/${sala}/segredo/estado`)));
  await nega(updateDoc(doc(ana, `partidas/${sala}`), { vencedores: ['ana'] }));
  await nega(setDoc(doc(ana, `partidas/${sala}/maos/ana`), { mao: { ouro: 99 } }));
});

test('ação fora da vez, versão velha e lixo são recusados', async () => {
  const p = (await raiz.doc(`partidas/${sala}`).get()).data();
  const naoEh = p.vez === 'ana' ? 'bia' : 'ana';
  await falha(partidas.agir(raiz, await ativo(naoEh), { id: sala, acao: { tipo: 'rolar' } }), /vez/i);
  await falha(partidas.agir(raiz, await ativo('caio'), { id: sala, acao: { tipo: 'rolar' } }), /participa/);
  await falha(partidas.agir(raiz, await ativo(p.vez), { id: sala, acao: { tipo: 'escolherIlha', ilha: 0 }, versao: p.versao - 1 }), /mudou/);
  for (const acao of [null, {}, { tipo: '__proto__' }, { tipo: 'escolherIlha', ilha: 'x' }, { tipo: 'mover', caminho: 7 }]) {
    await falha(partidas.agir(raiz, await ativo(p.vez), { id: sala, acao }), (e) => e.code === 'failed-precondition');
  }
  await falha(partidas.cobrar(raiz, await ativo('ana'), { id: sala }), /prazo/);
});

test('recados: só da mesa, com o próprio nome; conta suspensa não fala nem joga', async () => {
  const r = (d, x) => addDoc(collection(d, `partidas/${sala}/recados`), { texto: 'Terra à vista', em: serverTimestamp(), ...x });
  await r(ana, { uid: 'ana', nome: 'Ana' });
  await nega(r(ana, { uid: 'bia', nome: 'Bia' }));
  await nega(r(ana, { uid: 'ana', nome: 'Bia' }));
  await nega(r(caio, { uid: 'caio', nome: 'Caio' }));
  await nega(getDocs(collection(caio, `partidas/${sala}/recados`)));
  await raiz.doc('perfis/bia').update({ situacao: 'suspensa', situacaoAte: Date.now() + 60000 });
  await nega(r(bia, { uid: 'bia', nome: 'Bia' }));
  await falha(ativo('bia'), /impedida/);
  await raiz.doc('perfis/bia').update({ situacaoAte: Date.now() - 60000 });
  await r(bia, { uid: 'bia', nome: 'Bia' });
  await ativo('bia');
});

test('partida até o fim: o prazo estourado passa a vez e o ranking conta', async () => {
  let [jogadas, regravadas] = [0, 0];
  for (let i = 0; i < 400; i += 1) {
    const ref = raiz.doc(`partidas/${sala}`);
    const p = (await ref.get()).data();
    if (p.status === 'fim') break;
    await ref.update({ prazo: Date.now() - 1 });
    await partidas.cobrar(raiz, await ativo('ana'), { id: sala });
    // Zera as faltas para as duas continuarem sendo pessoas até o fim.
    const e = raiz.doc(`partidas/${sala}/segredo/estado`);
    const s = JSON.parse((await e.get()).data().json);
    // Só a mão que mudou é regravada, e a versão dela bate com a que a sala anuncia: é por ela que a tela espera.
    const { maos, versao } = (await ref.get()).data();
    jogadas += 1;
    for (const j of s.jogadores.filter((x) => maos[x.id])) {
      const m = (await ref.collection('maos').doc(j.id).get()).data();
      assert.deepEqual([m.mao, m.missao, m.versao], [j.mao, j.missao ?? null, maos[j.id]]);
      regravadas += maos[j.id] === versao;
    }
    s.faltas = {}; await e.set({ json: JSON.stringify(s) });
  }
  const p = (await raiz.doc(`partidas/${sala}`).get()).data();
  assert.equal(p.status, 'fim');
  assert.ok(regravadas < jogadas * 2, 'mão igual não é regravada');
  assert.ok(p.vencedores.length);
  const a = (await raiz.doc('perfis/ana').get()).data();
  const b = (await raiz.doc('perfis/bia').get()).data();
  assert.equal(a.partidas, 1);
  assert.equal(a.disputadas, 1);
  assert.equal(a.vitorias + b.vitorias, p.vencedores.filter((x) => !x.startsWith('ia-')).length);
});

test('três prazos estourados: a IA assume, e a pessoa pode voltar ao comando', async () => {
  const { id } = await partidas.criar(raiz, await ativo('ana'), { modo: 'livre', vagas: 2, meta: 15 });
  await partidas.entrar(raiz, await ativo('bia'), { id });
  await partidas.iniciar(raiz, await ativo('ana'), { id });
  const ref = raiz.doc(`partidas/${id}`);
  const ler = async () => { const p = (await ref.get()).data(); return { p, ia: JSON.parse(p.visao).jogadores.find((j) => j.id === 'bia').ia }; };
  for (let i = 0; i < 60 && !(await ler()).ia; i += 1) {
    if ((await ler()).p.vez === 'ana') { // a Ana joga no prazo; só a Bia falta
      const e = ref.collection('segredo').doc('estado');
      await e.set({ json: JSON.stringify({ ...JSON.parse((await e.get()).data().json), faltas: { ...JSON.parse((await e.get()).data().json).faltas, ana: 0 } }) });
    }
    await ref.update({ prazo: Date.now() - 1 });
    await partidas.cobrar(raiz, await ativo('ana'), { id });
  }
  assert.ok((await ler()).ia);
  await falha(partidas.voltar(raiz, await ativo('caio'), { id }), () => true);
  await partidas.voltar(raiz, await ativo('bia'), { id });
  assert.ok(!(await ler()).ia);
  const { versao } = (await ler()).p;
  await partidas.voltar(raiz, await ativo('bia'), { id }); // repetir não muda a mesa
  assert.equal((await ler()).p.versao, versao);
  await partidas.sair(raiz, 'ana', { id });
  await partidas.sair(raiz, 'bia', { id });
});

test('sair no meio: a IA assume e a sala troca de dono', async () => {
  const { id } = await partidas.criar(raiz, await ativo('ana'), { modo: 'livre', vagas: 2 });
  await partidas.entrar(raiz, await ativo('bia'), { id });
  await partidas.iniciar(raiz, await ativo('ana'), { id });
  await partidas.sair(raiz, 'ana', { id });
  const p = (await raiz.doc(`partidas/${id}`).get()).data();
  assert.deepEqual([p.dono, p.membros, p.vez], ['bia', ['bia'], 'bia']);
  await partidas.sair(raiz, 'bia', { id });
  assert.equal((await raiz.doc(`partidas/${id}`).get()).data().status, 'fim');
});

test('variedades: capitão na sala, missão e navios da Névoa só para o dono', async () => {
  await falha(partidas.criar(raiz, await ativo('ana'), { modo: 'livre', vagas: 2, desenho: ['............'] }), /./);
  const { id } = await partidas.criar(raiz, await ativo('ana'), { modo: 'livre', vagas: 2, meta: 5, mapa: 'nevoa', tamanho: 'grande', capitaes: true, eventos: true, missoes: true });
  await partidas.entrar(raiz, await ativo('bia'), { id });
  await falha(partidas.capitao(raiz, await ativo('caio'), { id, capitao: 'guardia' }), /./);
  await falha(partidas.capitao(raiz, await ativo('bia'), { id, capitao: 'rei' }), /desconhecido/);
  await partidas.capitao(raiz, await ativo('bia'), { id, capitao: 'guardia' });
  await nega(updateDoc(doc(bia, `partidas/${id}`), { capitaes: false }));
  await partidas.iniciar(raiz, await ativo('ana'), { id });
  const p = (await getDoc(doc(ana, `partidas/${id}`))).data();
  const v = JSON.parse(p.visao);
  assert.equal(v.mapa, 'nevoa');
  assert.equal(v.casas.length, 18 * 18, 'mar grande');
  assert.equal(v.jogadores.find((j) => j.id === 'bia').capitao, 'guardia');
  assert.ok(v.jogadores.every((j) => j.missao === null), 'missão escondida na visão pública');
  assert.deepEqual(v.navios, [], 'na Névoa a visão pública não tem navios');
  const minha = (await getDoc(doc(ana, `partidas/${id}/maos/ana`))).data();
  assert.ok(minha.missao.id && Array.isArray(minha.navios));
  await nega(getDoc(doc(ana, `partidas/${id}/maos/bia`)));
  await falha(partidas.capitao(raiz, await ativo('ana'), { id, capitao: 'mercador' }), /Agora não/);
});

test('painel: só admin entra, só o master nomeia, e tudo fica na auditoria', async () => {
  const contas = {
    getUser: async (uid) => ({ uid, email: `${uid}@teste.local`, emailVerified: true }),
    getUserByEmail: async (email) => ({ uid: email.split('@')[0], email, emailVerified: true }),
  };
  const como = (uid, ok = true) => ({ db: raiz, contas, donoEmail: 'dona@teste.local', auth: uid && { uid, token: { email: `${uid}@teste.local`, email_verified: ok } } });
  await falha(painel(como('ana'), { op: 'pessoas' }), /restrita/);
  await falha(painel(como(null), { op: 'resumo' }), /restrita/);
  assert.equal((await painel(como('dona', false), { op: 'quemSou' })).nivel, null, 'e-mail não verificado não vira master');
  assert.equal((await painel(como('dona'), { op: 'quemSou' })).nivel, 'master');
  await painel(como('dona'), { op: 'nomear', email: 'ana@teste.local' });
  await falha(painel(como('ana'), { op: 'nomear', email: 'bia@teste.local' }), /master/);
  await falha(painel(como('ana'), { op: 'situacao', uid: 'dona', situacao: 'bloqueada', motivo: 'x' }), /administrador/);
  await falha(painel(como('ana'), { op: 'situacao', uid: 'caio', situacao: 'bloqueada' }), /motivo/);
  await painel(como('ana'), { op: 'situacao', uid: 'caio', situacao: 'bloqueada', motivo: 'Xingou a mesa' });
  await falha(ativo('caio'), /impedida/);
  await addDoc(collection(bia, 'denuncias'), { porUid: 'bia', alvo: 'caio', alvoNome: 'Caio', partida: sala, motivo: 'Xingou todo mundo', aberta: true, em: serverTimestamp() });
  await nega(getDocs(collection(bia, 'denuncias')));
  const [d] = (await painel(como('ana'), { op: 'denuncias' })).lista;
  await painel(como('ana'), { op: 'resolverDenuncia', id: d.id, motivo: 'Conta bloqueada' });
  // regras: só o admin muda, o servidor confere, a sala copia, e o pedido do cliente não passa
  const regrasDa = async (r) => (await raiz.doc(`partidas/${r.id}`).get()).data().regras;
  await falha(painel(como('bia'), { op: 'regras', regras: { dados: 'soma' } }), /restrita/);
  await falha(painel(como('ana'), { op: 'regras', regras: { dados: 'trapaça' } }), /desconhecida/);
  await falha(painel(como('ana'), { op: 'regras', regras: { vitoria: { modo: 'sorte' } } }), /./);
  await nega(setDoc(doc(ana, 'config/global'), { regras: { dados: 'soma' } }));
  await painel(como('ana'), { op: 'regras', regras: { dados: 'soma', custos: { navio: { ouro: 3 } }, vitoria: { modo: 'coroa', rodadas: 3 }, regioes: { modo: 'regioes' }, frotas: { patrulha: 1 } } });
  const comRegra = await regrasDa(await partidas.criar(raiz, await ativo('bia'), { regras: { dados: 'porCanhao' } }));
  assert.equal(comRegra.dados, 'soma');
  assert.deepEqual(comRegra.custos.navio, { madeira: 0, ferro: 0, rum: 0, ouro: 3 });
  assert.deepEqual([comRegra.vitoria.modo, comRegra.vitoria.rodadas, comRegra.regioes.modo, comRegra.frotas.patrulha], ['coroa', 3, 'regioes', 1]);
  await painel(como('ana'), { op: 'regras' });
  assert.equal((await raiz.doc('config/global').get()).data().regras, null);
  await painel(como('ana'), { op: 'config', manutencao: true, aviso: 'Voltamos já', tempoTurno: 90 });
  await falha(partidas.criar(raiz, await ativo('bia'), {}), /manutenção/);
  await painel(como('dona'), { op: 'remover', uid: 'ana', motivo: 'Saiu da equipe' });
  await falha(painel(como('ana'), { op: 'resumo' }), /restrita/);
  await painel(como('dona'), { op: 'apagarPartida', id: sala, motivo: 'Teste' });
  assert.equal((await raiz.collection(`partidas/${sala}/recados`).get()).size, 0);
  const acoes = (await painel(como('dona'), { op: 'auditoria' })).lista.map((x) => x.acao);
  assert.deepEqual(acoes.toSorted(), ['admin_nomeado', 'admin_removido', 'config_alterada', 'conta_bloqueada', 'denuncia_resolvida', 'partida_apagada', 'regras_alteradas', 'regras_alteradas']);
  await nega(getDocs(collection(ana, 'auditoria')));
  assert.equal((await painel(como('dona'), { op: 'resumo' })).pessoas, 3);
});
