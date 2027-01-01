import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { defineString } from 'firebase-functions/params';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { admin as painel } from './admin.js';
import * as partidas from './partidas.js';
import * as salas from './salas.js';
import * as social from './social.js';
import * as torneios from './torneios.js';

initializeApp();
const db = getFirestore();
const region = 'southamerica-east1';
/** E-mail do admin master. Fica fora do código: o deploy pergunta e guarda em functions/.env. */
const DONO_EMAIL = defineString('DONO_EMAIL');

const { criar, entrar, robo, capitao, iniciar, agir, cobrar, revanche } = partidas;
const { ajustar, cor, subir, passarComando, lembrarDono, rapida } = salas;
const { amizade, convidar, visual, aparelho } = social;
const { criarTorneio, entrarTorneio, sairTorneio, iniciarTorneio } = torneios;
const OPS = {
  criar, entrar, robo, capitao, iniciar, agir, cobrar, revanche, ajustar, cor, subir, passarComando, lembrarDono, rapida, amizade, convidar, visual, aparelho, criarTorneio, entrarTorneio, sairTorneio, iniciarTorneio,
};

export const partida = onCall({ region, maxInstances: 20 }, async ({ auth, data }) => {
  if (data?.op === 'sair' && auth) return partidas.sair(db, auth.uid, data);
  if (!Object.hasOwn(OPS, data?.op || '')) throw new HttpsError('invalid-argument', 'Operação desconhecida.');
  const perfil = await partidas.perfilAtivo(db, auth?.uid);
  return OPS[data.op](db, perfil, data);
});

export const admin = onCall({ region, maxInstances: 5 }, ({ auth, data }) => (
  painel({ db, auth, contas: getAuth(), donoEmail: DONO_EMAIL.value() }, data)
));

/** A cada jogada: avisa quem recebeu a vez e, em torneio, confere se a mesa foi decidida. */
export const aoMudarPartida = onDocumentUpdated({ region, document: 'partidas/{id}', maxInstances: 10 }, async ({ data, params }) => {
  const antes = data.before.data();
  const depois = data.after.data();
  if (depois.torneio && torneios.decidida(depois) && !torneios.decidida(antes)) await torneios.avancar(db, depois.torneio);
  await social.avisarVez(db, getMessaging(), params.id, antes, depois).catch((e) => console.error('avisarVez', e));
});

export const aoCriarAviso = onDocumentCreated({ region, document: 'avisos/{id}', maxInstances: 10 }, ({ data, params }) => {
  const { para, texto, url } = data.data();
  return social.notificar(db, getMessaging(), para, { titulo: 'Maré de Saque', corpo: texto, url, tag: params.id });
});

/** Torneio não para: a cada 5 minutos a IA joga por quem estourou o prazo. */
export const relogioDoTorneio = onSchedule({ region, schedule: 'every 5 minutes', timeoutSeconds: 120 }, async () => {
  await torneios.cobrarAtrasados(db);
  await torneios.conferirParados(db);
});

/** Exclusão pedida pela própria pessoa (LGPD): sai das partidas, apaga histórico pessoal e a conta. */
export const excluirConta = onCall({ region, maxInstances: 5, timeoutSeconds: 120 }, async ({ auth }) => {
  if (!auth) throw new HttpsError('unauthenticated', 'Entre na conta que quer excluir.');
  const { uid } = auth;
  const minhas = await db.collection('partidas').where('membros', 'array-contains', uid).get();
  for (const d of minhas.docs) {
    if (d.data().status === 'fim') await partidas.apagar(db, d.id);
    else await partidas.sair(db, uid, { id: d.id });
  }
  const recados = await db.collectionGroup('recados').where('uid', '==', uid).get();
  await Promise.all(recados.docs.map((d) => d.ref.delete()));
  await Promise.all([social.esquecer(db, uid), torneios.esquecerTorneios(db, uid)]);
  await Promise.all([db.doc(`perfis/${uid}`).delete(), db.doc(`administradores/${uid}`).delete()]);
  await getAuth().deleteUser(uid);
  return { ok: true };
});

/** Faxina diária: partidas paradas há 30 dias somem, avisos velhos também, e a temporada do mês passado fecha. */
export const faxina = onSchedule({ region, schedule: 'every day 05:00', timeZone: 'America/Sao_Paulo' }, async () => {
  const limite = Timestamp.fromMillis(Date.now() - 30 * 86400000);
  const s = await db.collection('partidas').where('atualizadaEm', '<', limite).limit(300).get();
  for (const d of s.docs) await partidas.apagar(db, d.id);
  await social.limparAvisos(db);
  await social.fecharTemporada(db);
});
