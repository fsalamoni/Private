import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { defineString } from 'firebase-functions/params';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { admin as painel, devolverPunicao, guardarPunicao } from './admin.js';
import * as contagem from './medidas.js';
import * as partidas from './partidas.js';
import * as salas from './salas.js';
import * as social from './social.js';
import * as torneios from './torneios.js';

initializeApp();
const db = getFirestore();
const region = 'southamerica-east1';
/** E-mail do admin master. Fica fora do código: o deploy pergunta e guarda em functions/.env. */
const DONO_EMAIL = defineString('DONO_EMAIL');

const { criar, entrar, robo, capitao, iniciar, agir, cobrar, voltar, revanche } = partidas;
const { ajustar, cor, subir, passarComando, lembrarDono, rapida } = salas;
const { amizade, convidar, visual, aparelho } = social;
const { criarTorneio, entrarTorneio, sairTorneio, iniciarTorneio } = torneios;
const OPS = {
  criar, entrar, robo, capitao, iniciar, agir, cobrar, voltar, revanche, ajustar, cor, subir, passarComando, lembrarDono, rapida, amizade, convidar, visual, aparelho, criarTorneio, entrarTorneio, sairTorneio, iniciarTorneio,
};

export const partida = onCall({ region, maxInstances: 5 }, async ({ auth, data }) => {
  if (data?.op === 'sair' && auth) return partidas.sair(db, auth.uid, data);
  if (data?.op === 'aparelho' && data.ligar === false && auth) return social.aparelho(db, { uid: auth.uid }, data);
  if (!Object.hasOwn(OPS, data?.op || '')) throw new HttpsError('invalid-argument', 'Operação desconhecida.');
  await devolverPunicao(db, auth?.uid, auth?.token.email);
  const perfil = await partidas.perfilAtivo(db, auth?.uid, partidas.ehConvidado(auth));
  partidas.conferirConvidado(perfil, data.op);
  return OPS[data.op](db, perfil, data);
});

/** Contagem de uso, com ou sem conta. Não recebe nem guarda quem mandou. */
export const medir = onCall({ region, maxInstances: 1 }, ({ data }) => contagem.medir(db, data));

export const admin = onCall({ region, maxInstances: 2 }, ({ auth, data }) => (
  painel({ db, auth, contas: getAuth(), donoEmail: DONO_EMAIL.value() }, data)
));

/** A cada jogada: avisa quem recebeu a vez e, em torneio, confere se a mesa foi decidida. */
export const aoMudarPartida = onDocumentUpdated({ region, document: 'partidas/{id}', maxInstances: 3 }, async ({ data, params }) => {
  const antes = data.before.data();
  const depois = data.after.data();
  if (depois.torneio && torneios.decidida(depois) && !torneios.decidida(antes)) await torneios.avancar(db, depois.torneio);
  await social.avisarVez(db, getMessaging(), params.id, antes, depois).catch((e) => console.error('avisarVez', e));
});

export const aoCriarAviso = onDocumentCreated({ region, document: 'avisos/{id}', maxInstances: 3 }, ({ data, params }) => {
  const { para, texto, url } = data.data();
  return social.notificar(db, getMessaging(), para, { titulo: 'Maré de Saque', corpo: texto, url, tag: params.id });
});

/** Torneio não para: a cada 5 minutos a IA joga por quem estourou o prazo. */
export const relogioDoTorneio = onSchedule({ region, schedule: 'every 5 minutes', maxInstances: 1, timeoutSeconds: 120 }, async () => {
  await torneios.cobrarAtrasados(db);
  await torneios.conferirParados(db);
});

/** Sai das partidas, apaga o histórico pessoal e a conta. */
async function apagarConta(uid) {
  const minhas = await db.collection('partidas').where('membros', 'array-contains', uid).get();
  for (const d of minhas.docs) {
    if (d.data().status === 'fim') await partidas.apagar(db, d.id);
    else await partidas.sair(db, uid, { id: d.id });
  }
  const recados = await db.collectionGroup('recados').where('uid', '==', uid).get();
  await Promise.all(recados.docs.map((d) => d.ref.delete()));
  await Promise.all([social.esquecer(db, uid), torneios.esquecerTorneios(db, uid)]);
  await Promise.all([db.recursiveDelete(db.doc(`perfis/${uid}`)), db.doc(`administradores/${uid}`).delete()]);
  await getAuth().deleteUser(uid);
}

/** Exclusão pedida pela própria pessoa (LGPD). */
export const excluirConta = onCall({ region, maxInstances: 1, timeoutSeconds: 120 }, async ({ auth }) => {
  if (!auth) throw new HttpsError('unauthenticated', 'Entre na conta que quer excluir.');
  if (auth.token.email_verified) await guardarPunicao(db, auth.uid, auth.token.email); // excluir a conta não apaga a punição
  await apagarConta(auth.uid);
  return { ok: true };
});

/** Faxina diária: partidas paradas e convidados sumidos há 30 dias somem, avisos velhos também, e a temporada do mês passado fecha. */
export const faxina = onSchedule({ region, schedule: 'every day 05:00', maxInstances: 1, timeZone: 'America/Sao_Paulo', timeoutSeconds: 540 }, async () => {
  const limite = Timestamp.fromMillis(Date.now() - 30 * 86400000);
  const s = await db.collection('partidas').where('atualizadaEm', '<', limite).limit(300).get();
  for (const d of s.docs) await partidas.apagar(db, d.id);
  await social.limparAvisos(db);
  await social.fecharTemporada(db);
  // Motivo de punição gravado no perfil (público) por versões antigas vai para o documento privado.
  // ponytail: pode sair depois de rodar uma vez em produção; nada mais grava situacaoMotivo no perfil.
  const velhos = await db.collection('perfis').where('situacaoMotivo', '>', '').limit(300).get();
  for (const d of velhos.docs) {
    await d.ref.collection('privado').doc('punicao').set({ motivo: d.data().situacaoMotivo });
    await d.ref.update({ situacaoMotivo: FieldValue.delete() });
  }
  // ponytail: lê a lista de contas inteira e apaga até 200 por dia; com dezenas de milhares de contas, guardar a data no perfil
  let pagina;
  let restam = 200;
  do {
    const r = await getAuth().listUsers(1000, pagina);
    for (const u of social.convidadosSumidos(r.users).slice(0, restam)) { await apagarConta(u.uid); restam -= 1; }
    pagina = r.pageToken;
  } while (pagina && restam > 0);
});
