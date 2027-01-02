/**
 * Amigos, convites, visual escolhido, avisos no aparelho e fechamento da temporada.
 * O cliente lê amizades/{a_b} e avisos/{id} das quais participa; quem grava é só o servidor.
 */
import { FieldPath, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { temporadaAnterior, temporadaDe, visualValido } from './engine/premios.js';

const nega = (msg, codigo = 'failed-precondition') => { throw new HttpsError(codigo, msg); };
const uidValido = (v) => (typeof v === 'string' && /^[\w-]{1,128}$/.test(v) ? v : nega('Pessoa inválida.', 'invalid-argument'));
const parRef = (db, a, b) => db.doc(`amizades/${[a, b].sort().join('_')}`);

/** O id é fixo por assunto, então repetir o mesmo convite não enche a caixa de ninguém. */
export const avisar = (tx, db, para, tipo, alvo, texto, dados = {}) => tx.set(
  db.doc(`avisos/${tipo}_${alvo}_${para}`),
  { para, tipo, texto, url: '/', ...dados, em: FieldValue.serverTimestamp() },
);

export async function amizade(db, perfil, { uid, acao }) {
  const eu = perfil.uid;
  const outro = uidValido(uid);
  if (outro === eu) nega('Essa pessoa é você.');
  const ref = parRef(db, eu, outro);
  const meus = db.collection('amizades');
  if (acao === 'pedir') {
    const [pedidos, todos] = await Promise.all([
      meus.where('de', '==', eu).where('estado', '==', 'pedido').count().get(), meus.where('pessoas', 'array-contains', eu).count().get(),
    ]);
    if (pedidos.data().count >= 30) nega('Você tem muitos pedidos esperando resposta. Aguarde alguns.');
    if (todos.data().count >= 300) nega('Sua lista de amigos está cheia.');
  }
  return db.runTransaction(async (tx) => {
    const [snap, alvo] = await tx.getAll(ref, db.doc(`perfis/${outro}`));
    const a = snap.data();
    if (acao === 'desfazer') {
      // Só desfaz amizade de verdade ou pedido meu: apagar uma recusa deixaria a pessoa insistir.
      if (a && (a.estado === 'amigos' || (a.estado === 'pedido' && a.de === eu))) tx.delete(ref);
      return { ok: true };
    }
    if (acao === 'aceitar' || acao === 'recusar') {
      if (a?.estado !== 'pedido' || a.de === eu) nega('Esse pedido não está mais aberto.');
      tx.update(ref, { estado: acao === 'aceitar' ? 'amigos' : 'recusado', em: FieldValue.serverTimestamp() });
      if (acao === 'aceitar') avisar(tx, db, outro, 'amigo', eu, `${perfil.nome} aceitou seu pedido de amizade.`, { url: '/amigos' });
      return { ok: true };
    }
    if (acao !== 'pedir') nega('Operação desconhecida.', 'invalid-argument');
    if (!alvo.exists) nega('Capitão não encontrado.', 'not-found');
    if (a?.estado === 'amigos' || (a?.de === eu && a.estado !== 'amigos')) return { ok: true }; // já pedi; se recusou, não conto
    const aceitou = a?.estado === 'pedido';
    tx.set(ref, { pessoas: [eu, outro].sort(), de: eu, estado: aceitou ? 'amigos' : 'pedido', em: FieldValue.serverTimestamp() });
    avisar(tx, db, outro, 'amigo', eu, aceitou ? `${perfil.nome} aceitou seu pedido de amizade.` : `${perfil.nome} quer ser seu amigo.`, { url: '/amigos' });
    return { ok: true };
  });
}

/** Chama um amigo para a sala. Quem é convidado entra mesmo em sala privada. */
export async function convidar(db, perfil, { id, uid }) {
  const outro = uidValido(uid);
  return db.runTransaction(async (tx) => {
    const ref = db.doc(`partidas/${String(id || '-')}`);
    const [sala, par] = await tx.getAll(ref, parRef(db, perfil.uid, outro));
    const p = sala.data();
    if (!p?.membros.includes(perfil.uid) || p.status !== 'sala') nega('Essa sala não está esperando gente.');
    if (par.data()?.estado !== 'amigos') nega('Só dá para convidar amigos.');
    if (p.membros.includes(outro) || p.convidados?.includes(outro)) return { ok: true };
    if (p.expulsos?.includes(outro) && p.dono !== perfil.uid) nega('Quem criou a sala tirou essa pessoa dela.', 'permission-denied');
    tx.update(ref, { convidados: FieldValue.arrayUnion(outro), expulsos: FieldValue.arrayRemove(outro) });
    avisar(tx, db, outro, 'convite', id, `${perfil.nome} chamou você para "${p.nome}".`, { url: `/sala/${id}` });
    return { ok: true };
  });
}

/** Guarda vela, bandeira, dado e casco; vela e bandeira só se a conquista que libera já foi ganha online. */
export async function visual(db, perfil, d) {
  const v = visualValido(d, perfil.feitos);
  await db.doc(`perfis/${perfil.uid}`).update({ visual: v });
  return v;
}

// ---------------------------------------------------------------- avisos no aparelho

const tokenValido = (t) => (typeof t === 'string' && t.length > 10 && t.length < 4096 ? t : nega('Aparelho inválido.', 'invalid-argument'));

/** Liga ou desliga os avisos deste aparelho. Um aparelho avisa uma conta só. */
export async function aparelho(db, perfil, { token, ligar }) {
  tokenValido(token);
  const col = db.collection('aparelhos');
  const donos = await col.where('tokens', 'array-contains', token).get();
  await Promise.all(donos.docs.filter((d) => d.id !== perfil.uid || !ligar).map((d) => d.ref.update({ tokens: FieldValue.arrayRemove(token) })));
  if (!ligar) return { ok: true };
  const ref = col.doc(perfil.uid);
  await db.runTransaction(async (tx) => {
    const tokens = (await tx.get(ref)).data()?.tokens || [];
    tx.set(ref, { tokens: [...tokens.filter((t) => t !== token), token].slice(-8) });
  });
  return { ok: true };
}

const MORTOS = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument'];

/** Manda um aviso a todos os aparelhos da pessoa e esquece os que não existem mais. */
export async function notificar(db, mensageiro, uid, { titulo, corpo, url, tag }) {
  const ref = db.doc(`aparelhos/${uid}`);
  const tokens = (await ref.get()).data()?.tokens || [];
  if (!tokens.length) return 0;
  const r = await mensageiro.sendEachForMulticast({
    tokens, data: { titulo, corpo, url, tag }, webpush: { headers: { Urgency: 'high', TTL: '86400' } },
  });
  const mortos = tokens.filter((_, i) => MORTOS.includes(r.responses[i].error?.code));
  if (mortos.length) await ref.update({ tokens: FieldValue.arrayRemove(...mortos) });
  return r.successCount;
}

/** Chamado a cada mudança de partida: avisa quem acabou de receber a vez. */
export async function avisarVez(db, mensageiro, id, antes, depois) {
  const { vez } = depois;
  if (depois.status !== 'jogando' || !vez || !depois.membros.includes(vez) || (antes.status === 'jogando' && antes.vez === vez)) return 0;
  return notificar(db, mensageiro, vez, {
    titulo: 'Sua vez, capitão', corpo: `A mesa "${depois.nome}" espera sua jogada.`, url: `/sala/${id}`, tag: `vez-${id}`,
  });
}

// ---------------------------------------------------------------- temporada

/** Ordem do ranking: pontos, depois vitórias, depois menos partidas. */
const ordem = (a, b) => b.pontos - a.pontos || b.vitorias - a.vitorias || a.partidas - b.partidas;

/** Fecha a temporada do mês passado uma única vez e premia os 3 primeiros. */
export async function fecharTemporada(db, agora = Date.now()) {
  const t = temporadaAnterior(temporadaDe(agora));
  const ref = db.doc(`temporadas/${t}`);
  const topo = await ref.collection('capitaes').orderBy('pontos', 'desc').limit(50).get();
  const podio = topo.docs.map((d) => d.data()).sort(ordem).slice(0, 3).map(({ uid, nome, pontos }) => ({ uid, nome, pontos }));
  return db.runTransaction(async (tx) => {
    const [feita, ...perfis] = await tx.getAll(ref, ...podio.map((p) => db.doc(`perfis/${p.uid}`)));
    if (feita.data()?.fechada) return false;
    tx.set(ref, { fechada: true, podio });
    perfis.forEach((p, i) => {
      if (!p.exists) return;
      tx.update(p.ref, { 'feitos.podios': FieldValue.increment(1) });
      avisar(tx, db, p.id, 'podio', t, `Você terminou a temporada em ${i + 1}º lugar e ganhou a bandeira Coroa.`, { url: '/conquistas' });
    });
    return true;
  });
}

// ---------------------------------------------------------------- limpeza

const apagarTudo = async (q) => { const s = await q.get(); await Promise.all(s.docs.map((d) => d.ref.delete())); };

/** Exclusão de conta: some das amizades, avisos, aparelhos e temporadas. */
export async function esquecer(db, uid) {
  await Promise.all([
    apagarTudo(db.collection('amizades').where('pessoas', 'array-contains', uid)),
    apagarTudo(db.collection('avisos').where('para', '==', uid)),
    // Avisos que outras pessoas receberam com o nome de quem saiu.
    apagarTudo(db.collection('avisos').where(FieldPath.documentId(), '>=', `amigo_${uid}_`).where(FieldPath.documentId(), '<', `amigo_${uid}_\uf8ff`)),
    apagarTudo(db.collectionGroup('capitaes').where('uid', '==', uid)),
    db.doc(`aparelhos/${uid}`).delete(),
  ]);
  const podios = await db.collection('temporadas').where('fechada', '==', true).get();
  await Promise.all(podios.docs.filter((d) => d.data().podio.some((p) => p.uid === uid))
    .map((d) => d.ref.update({ podio: d.data().podio.filter((p) => p.uid !== uid) })));
}

/** Convidados (sem e-mail nem Google) que não abrem o jogo há 30 dias. Conta de verdade nunca entra aqui. */
export const convidadosSumidos = (contas, agora = Date.now()) => contas.filter((u) => !u.email && !u.phoneNumber && !u.providerData.length
  && Date.parse(u.metadata.lastRefreshTime || u.metadata.lastSignInTime || u.metadata.creationTime) < agora - 30 * 86400000);

export const limparAvisos = (db, agora = Date.now()) => apagarTudo(
  db.collection('avisos').where('em', '<', Timestamp.fromMillis(agora - 14 * 86400000)).limit(400),
);
