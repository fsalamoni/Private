/** Sala de espera: entrar rápido, mudar as regras, arrumar os lugares e passar o comando. */
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { CORES } from './engine/data.js';
import { criar, entrar, ler, opcoesDaSala } from './partidas.js';
import { avisar } from './social.js';

const nega = (msg, codigo = 'failed-precondition') => { throw new HttpsError(codigo, msg); };
const agora = () => FieldValue.serverTimestamp();

/** Muda algo na sala de espera. `dono` restringe a quem criou. `fazer` devolve os campos novos. */
const naSala = (db, perfil, id, dono, fazer) => db.runTransaction(async (tx) => {
  const { ref, p } = await ler(tx, db, perfil.uid, id);
  if (p.status !== 'sala') nega('A partida já começou.');
  if (dono && p.dono !== perfil.uid) nega('Só quem criou a sala muda isso.', 'permission-denied');
  const novo = fazer(p, tx);
  if (novo) tx.update(ref, { ...novo, atualizadaEm: agora() });
  return { ok: true };
});

export const ajustar = (db, perfil, d) => naSala(db, perfil, d.id, true, (p) => {
  const novo = opcoesDaSala(perfil, { ...p, ...d });
  const gente = p.assentos.length;
  if (gente > novo.vagas) nega(`Há ${gente} capitães na sala. Tire alguém ou escolha mais lugares.`);
  return novo;
});

/** Cada pessoa troca a própria cor por uma livre. */
export const cor = (db, perfil, { id, cor: nova }) => naSala(db, perfil, id, false, (p) => {
  if (!CORES.some((c) => c.id === nova)) nega('Cor desconhecida.');
  if (p.assentos.some((a) => a.cor === nova && a.id !== perfil.uid)) nega('Outro capitão já está com essa cor.');
  return { assentos: p.assentos.map((a) => (a.id === perfil.uid ? { ...a, cor: nova } : a)) };
});

/** Troca alguém de lugar com quem está logo acima. Nos modos em equipe, lugar vizinho é outra equipe. */
export const subir = (db, perfil, { id, pessoa }) => naSala(db, perfil, id, true, (p) => {
  const i = p.assentos.findIndex((a) => a.id === pessoa);
  if (i < 0) nega('Esse capitão não está mais na sala.');
  if (i === 0) nega('Esse capitão já está no primeiro lugar.');
  const assentos = [...p.assentos];
  [assentos[i - 1], assentos[i]] = [assentos[i], assentos[i - 1]];
  return { assentos };
});

export const passarComando = (db, perfil, { id, pessoa }) => naSala(db, perfil, id, true, (p, tx) => {
  if (pessoa === perfil.uid || !p.membros.includes(pessoa)) nega('Escolha outra pessoa da sala.');
  avisar(tx, db, pessoa, 'sala', id, `${perfil.nome} passou o comando de "${p.nome}" para você.`, { url: `/sala/${id}` });
  return { dono: pessoa };
});

/** Quem espera lembra quem criou a sala. O aviso tem id fixo, então insistir não enche a caixa. */
export const lembrarDono = (db, perfil, { id }) => naSala(db, perfil, id, false, (p, tx) => {
  if (p.dono === perfil.uid) return null;
  avisar(tx, db, p.dono, 'sala', id, `${perfil.nome} está esperando você começar "${p.nome}".`, { url: `/sala/${id}` });
  return null;
});

/** Um toque: entra na sala pública mais cheia que ainda tem lugar ou abre uma nova. */
export async function rapida(db, perfil) {
  const s = await db.collection('partidas').where('publica', '==', true).where('status', '==', 'sala').limit(50).get();
  const vagas = (p) => p.vagas - p.assentos.length;
  const boas = s.docs.map((x) => ({ id: x.id, ...x.data() }))
    .filter((p) => p.membros.includes(perfil.uid) || (vagas(p) > 0 && !p.expulsos?.includes(perfil.uid)))
    .sort((a, b) => Number(b.membros.includes(perfil.uid)) - Number(a.membros.includes(perfil.uid)) || vagas(a) - vagas(b));
  for (const p of boas.slice(0, 5)) {
    try { return await entrar(db, perfil, { id: p.id }); } catch (e) { if (!(e instanceof HttpsError)) throw e; /* encheu agora: tenta a próxima */ }
  }
  return { ...(await criar(db, perfil, { modo: 'livre', vagas: 4, publica: true })), nova: true };
}
