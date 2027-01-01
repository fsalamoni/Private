/** Correções da revisão geral (punição, torneio fechado e painel) contra o emulador: npm run test:servidor */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, setDoc, setLogLevel, updateDoc } from 'firebase/firestore';
import { db as raiz, painel, partidas, torneios } from '../../functions/apoio-teste.js';
import { devolverPunicao, guardarPunicao } from '../../functions/admin.js';
import { temporadaDe } from '../../src/engine/premios.js';

setLogLevel('silent');
const GENTE = { r_ana: 'Ana', r_bia: 'Bia', r_caio: 'Caio', r_dan: 'Dan', r_eva: 'Eva', r_fiscal: 'Fiscal', r_chefe: 'Chefe' };
const apps = [];
function cliente(uid) {
  const app = initializeApp({ projectId: 'demo-mare', apiKey: 'x' }, uid);
  const d = getFirestore(app);
  connectFirestoreEmulator(d, '127.0.0.1', 8080, { mockUserToken: { sub: uid } });
  apps.push(app);
  return d;
}
const nega = (p, msg) => assert.rejects(p, (e) => e.code === 'permission-denied', msg);
const falha = (p, re) => assert.rejects(p, re);
const ativo = (uid) => partidas.perfilAtivo(raiz, uid);
const ler = async (caminho) => (await raiz.doc(caminho).get()).data();
const contas = { getUser: async (uid) => ({ uid, email: `${uid}@teste.local`, emailVerified: true }) };
const como = (uid) => ({ db: raiz, contas, donoEmail: 'r_chefe@teste.local', auth: { uid, token: { email: `${uid}@teste.local`, email_verified: true } } });
const fiscal = como('r_fiscal');

let ana; let bia;

before(async () => {
  await raiz.doc('config/global').delete();
  for (const [uid, nome] of Object.entries(GENTE)) await raiz.doc(`perfis/${uid}`).set({ nome, nomeBusca: nome.toLowerCase(), avatar: 0, lema: '' });
  await raiz.doc('administradores/r_fiscal').set({ email: 'r_fiscal@teste.local', ativo: true });
  ana = cliente('r_ana'); bia = cliente('r_bia');
});
after(async () => {
  await Promise.all(apps.map(deleteApp));
  for (const c of await raiz.listCollections()) await raiz.recursiveDelete(c);
  await raiz.terminate();
});

test('punição: o motivo fica fora do perfil público, e conta punida não troca nome nem lema', async () => {
  await painel(fiscal, { op: 'situacao', uid: 'r_bia', situacao: 'suspensa', dias: 3, motivo: 'Ofendeu a mesa' });
  const p = (await getDoc(doc(ana, 'perfis/r_bia'))).data();
  assert.equal(p.situacao, 'suspensa');
  assert.equal(p.situacaoMotivo, undefined, 'o motivo não vai para o perfil, que qualquer conta lê');
  assert.equal((await getDoc(doc(bia, 'perfis/r_bia/privado/punicao'))).data().motivo, 'Ofendeu a mesa');
  await nega(getDoc(doc(ana, 'perfis/r_bia/privado/punicao')), 'outra conta não lê o motivo');
  await nega(setDoc(doc(bia, 'perfis/r_bia/privado/punicao'), { motivo: 'nenhum' }), 'só o servidor grava');
  assert.equal((await painel(fiscal, { op: 'pessoa', uid: 'r_bia' })).situacaoMotivo, 'Ofendeu a mesa');
  const lista = async () => (await painel(fiscal, { op: 'pessoas', situacao: 'suspensa' })).lista;
  assert.deepEqual((await lista()).map((x) => [x.uid, x.situacaoMotivo]), [['r_bia', 'Ofendeu a mesa']]);
  assert.equal((await painel(fiscal, { op: 'resumo' })).suspensas, 1);

  await nega(updateDoc(doc(bia, 'perfis/r_bia'), { lema: 'Injustiça' }), 'suspensa não troca o lema');
  await raiz.doc('perfis/r_bia').update({ situacaoAte: Date.now() - 60000 });
  await updateDoc(doc(bia, 'perfis/r_bia'), { lema: 'De volta' });
  assert.deepEqual(await lista(), [], 'suspensão vencida sai da lista');
  assert.equal((await painel(fiscal, { op: 'resumo' })).suspensas, 0, 'e da contagem');

  await painel(fiscal, { op: 'situacao', uid: 'r_bia', situacao: 'ativa' });
  assert.equal((await raiz.doc('perfis/r_bia/privado/punicao').get()).exists, false);
});

test('excluir a conta não apaga a punição: ela volta para quem entra com o mesmo e-mail', async () => {
  await guardarPunicao(raiz, 'r_ana', 'r_ana@teste.local');
  assert.equal((await raiz.collection('banidos').get()).size, 0, 'conta sem punição não deixa registro');
  await painel(fiscal, { op: 'situacao', uid: 'r_caio', situacao: 'bloqueada', motivo: 'Xingou a mesa' });
  await guardarPunicao(raiz, 'r_caio', 'R_Caio@teste.local');
  await raiz.recursiveDelete(raiz.doc('perfis/r_caio'));
  assert.equal((await raiz.doc('perfis/r_caio/privado/punicao').get()).exists, false);

  await devolverPunicao(raiz, 'r_caio2', 'r_caio@teste.local');
  assert.equal((await raiz.collection('banidos').get()).size, 1, 'sem perfil novo, a punição continua guardada');
  await raiz.doc('perfis/r_caio2').set({ nome: 'Caio', nomeBusca: 'caio', avatar: 0, lema: '' });
  await devolverPunicao(raiz, 'r_caio2', 'r_caio@teste.local');
  assert.equal((await ler('perfis/r_caio2')).situacao, 'bloqueada');
  assert.equal((await ler('perfis/r_caio2/privado/punicao')).motivo, 'Xingou a mesa');
  await falha(ativo('r_caio2'), /impedida/);
  assert.equal((await raiz.collection('banidos').get()).size, 0);
});

test('torneio fechado: inscrito assiste à mesa dos outros e vê o replay; quem é de fora, não', async () => {
  const { id } = await torneios.criarTorneio(raiz, await ativo('r_ana'), { vagas: 4, porMesa: 2, meta: 5, publico: false });
  const { codigo } = await ler(`torneios/${id}`);
  for (const u of ['r_dan', 'r_eva', 'r_fiscal']) await torneios.entrarTorneio(raiz, await ativo(u), { codigo });
  await torneios.iniciarTorneio(raiz, await ativo('r_ana'), { id });
  const outra = (await ler(`torneios/${id}`)).mesas.find((m) => !m.uids.includes('r_ana'));
  assert.equal((await getDoc(doc(ana, `partidas/${outra.partida}`))).data().publica, false);
  assert.ok((await getDocs(collection(ana, `partidas/${outra.partida}/lances`))).size >= 1);
  await nega(getDoc(doc(bia, `partidas/${outra.partida}`)));
  await nega(getDocs(collection(bia, `partidas/${outra.partida}/lances`)));
  await falha(partidas.entrar(raiz, await ativo('r_ana'), { id: outra.partida }), /./, 'assistir não dá lugar na mesa');

  // O nome trocado pela equipe chega às cópias públicas: chave do torneio e ranking da temporada.
  const cap = `temporadas/${temporadaDe(Date.now())}/capitaes/r_dan`;
  await raiz.doc(cap).set({ uid: 'r_dan', nome: 'Dan', pontos: 1 });
  await painel(fiscal, { op: 'trocarNome', uid: 'r_dan', motivo: 'Impróprio.' });
  const novo = (await ler('perfis/r_dan')).nome;
  assert.notEqual(novo, 'Dan');
  assert.equal((await ler(cap)).nome, novo);
  assert.equal((await ler(`torneios/${id}`)).inscritos.find((x) => x.uid === 'r_dan').nome, novo);
});

test('painel: denúncia mostra o nome de hoje, e remover administrador pede uid e motivo', async () => {
  const den = (alvo, alvoNome, em) => raiz.collection('denuncias').add({ porUid: 'r_ana', alvo, alvoNome, partida: '', motivo: 'Xingou', aberta: true, em: new Date(em) });
  await den('r_eva', 'Nome Forjado', 2000);
  await den('../x', 'Ninguém', 1000);
  const { lista } = await painel(fiscal, { op: 'denuncias' });
  assert.deepEqual(lista.map((x) => [x.alvoNome, x.nomeAtual]), [['Ninguém', 'Conta excluída'], ['Nome Forjado', 'Eva']], 'a mais antiga primeiro');
  await painel(fiscal, { op: 'resolverDenuncia', id: lista[1].id, motivo: 'Nada contra as regras.' });

  const chefe = como('r_chefe');
  await falha(painel(chefe, { op: 'remover', uid: 'r_fiscal' }), /motivo/);
  await falha(painel(chefe, { op: 'remover', uid: 'r_ana', motivo: 'Engano' }), /não é administradora/);
  await falha(painel(fiscal, { op: 'remover', uid: 'r_fiscal', motivo: 'x' }), /master/);
  await painel(chefe, { op: 'remover', uid: 'r_fiscal', motivo: 'Saiu da equipe' });
  await falha(painel(fiscal, { op: 'resumo' }), /restrita/);
  const audit = (await painel(chefe, { op: 'auditoria' })).lista;
  assert.equal(audit.find((x) => x.acao === 'admin_removido').dados.motivo, 'Saiu da equipe');
  assert.equal(audit.find((x) => x.acao === 'denuncia_resolvida').dados.nome, 'Eva', 'a auditoria guarda o nome real, não o escrito na denúncia');
});
