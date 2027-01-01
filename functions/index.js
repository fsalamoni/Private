import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { defineString } from 'firebase-functions/params';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { admin as painel } from './admin.js';
import * as partidas from './partidas.js';

initializeApp();
const db = getFirestore();
const region = 'southamerica-east1';
/** E-mail do admin master. Fica fora do código: o deploy pergunta e guarda em functions/.env. */
const DONO_EMAIL = defineString('DONO_EMAIL');

const OPS = ['criar', 'entrar', 'robo', 'capitao', 'iniciar', 'agir', 'cobrar'];

export const partida = onCall({ region, maxInstances: 20 }, async ({ auth, data }) => {
  if (data?.op === 'sair' && auth) return partidas.sair(db, auth.uid, data);
  if (!OPS.includes(data?.op)) throw new HttpsError('invalid-argument', 'Operação desconhecida.');
  const perfil = await partidas.perfilAtivo(db, auth?.uid);
  return partidas[data.op](db, perfil, data);
});

export const admin = onCall({ region, maxInstances: 5 }, ({ auth, data }) => (
  painel({ db, auth, contas: getAuth(), donoEmail: DONO_EMAIL.value() }, data)
));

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
  await Promise.all([db.doc(`perfis/${uid}`).delete(), db.doc(`administradores/${uid}`).delete()]);
  await getAuth().deleteUser(uid);
  return { ok: true };
});

/** Faxina diária: partidas paradas há 30 dias somem. */
export const faxina = onSchedule({ region, schedule: 'every day 05:00', timeZone: 'America/Sao_Paulo' }, async () => {
  const limite = Timestamp.fromMillis(Date.now() - 30 * 86400000);
  const s = await db.collection('partidas').where('atualizadaEm', '<', limite).limit(300).get();
  for (const d of s.docs) await partidas.apagar(db, d.id);
});
