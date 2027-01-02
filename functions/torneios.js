/**
 * Torneios em mata-mata. Cada fase reparte os capitães em mesas; o vencedor de cada
 * mesa passa. As mesas são partidas comuns (partidas/{id}) com o campo `torneio`, e a
 * fase seguinte começa sozinha quando a última mesa termina.
 */
import { randomInt } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { CORES } from './engine/data.js';
import { abrirMesa, apagar, assentoDe, cobrarSistema, inteiro, novoCodigo, variedade } from './partidas.js';
import { avisar } from './social.js';

const nega = (msg, codigo = 'failed-precondition') => { throw new HttpsError(codigo, msg); };
const MINIMO = 3;
const refDe = (db, id) => db.doc(`torneios/${String(id || '-')}`);

export async function criarTorneio(db, perfil, d) {
  if (perfil.config.manutencao) nega('As salas estão em manutenção.');
  const abertos = await db.collection('torneios').where('dono', '==', perfil.uid).where('status', 'in', ['inscricoes', 'jogando']).limit(2).get();
  if (abertos.size >= 2) nega('Você já tem 2 torneios abertos. Termine um deles antes.');
  const ref = db.collection('torneios').doc();
  await ref.set({
    codigo: novoCodigo(), nome: String(d.nome || `Torneio de ${perfil.nome}`).trim().slice(0, 40), dono: perfil.uid, publico: d.publico !== false,
    vagas: inteiro(d.vagas, MINIMO, 32, 8), porMesa: inteiro(d.porMesa, 2, 4, 2), meta: inteiro(d.meta, 5, 25, 10),
    tempoTurno: inteiro(d.tempoTurno, 30, 86400, 86400), ...variedade(d), regras: perfil.config.regras || null, // as mesmas da primeira à última fase
    status: 'inscricoes', fase: 0, mesas: [], campeao: null, membros: [perfil.uid], inscritos: [inscrito(perfil)],
    criadoEm: FieldValue.serverTimestamp(), atualizadoEm: FieldValue.serverTimestamp(),
  });
  return { id: ref.id };
}

const inscrito = (p) => { const { id, nome, avatar, visual } = assentoDe(p, null); return { uid: id, nome, avatar, visual }; };

export async function entrarTorneio(db, perfil, { id, codigo }) {
  let ref = id ? refDe(db, id) : null;
  if (!ref) {
    const q = await db.collection('torneios').where('codigo', '==', String(codigo || '').trim().toUpperCase()).limit(1).get();
    if (q.empty) nega('Nenhum torneio com esse código.', 'not-found');
    ref = q.docs[0].ref;
  }
  return db.runTransaction(async (tx) => {
    const t = (await tx.get(ref)).data() || nega('Torneio não encontrado.', 'not-found');
    if (t.membros.includes(perfil.uid)) return { id: ref.id };
    if (id && !t.publico) nega('Este torneio é fechado. Entre com o código.', 'permission-denied');
    if (t.status !== 'inscricoes') nega('As inscrições já fecharam.');
    if (t.inscritos.length >= t.vagas) nega('O torneio está cheio.');
    tx.update(ref, { membros: [...t.membros, perfil.uid], inscritos: [...t.inscritos, inscrito(perfil)], atualizadoEm: FieldValue.serverTimestamp() });
    return { id: ref.id };
  });
}

/** Antes de começar: quem sai libera a vaga; se for quem criou, o torneio é cancelado. */
export const sairTorneio = (db, perfil, { id }) => db.runTransaction(async (tx) => {
  const ref = refDe(db, id);
  const t = (await tx.get(ref)).data() || nega('Torneio não encontrado.', 'not-found');
  if (!t.membros.includes(perfil.uid)) return { ok: true };
  if (t.status !== 'inscricoes') nega('O torneio já começou. Para desistir, abandone a sua mesa.');
  if (t.dono === perfil.uid) tx.delete(ref);
  else tx.update(ref, { membros: t.membros.filter((m) => m !== perfil.uid), inscritos: t.inscritos.filter((x) => x.uid !== perfil.uid) });
  return { ok: true };
});

/** Reparte em mesas de até `porMesa`, o mais iguais possível. Quem sobra sozinho passa direto. */
export function repartir(lista, porMesa) {
  const n = Math.ceil(lista.length / porMesa);
  const mesas = Array.from({ length: n }, () => []);
  lista.forEach((x, i) => mesas[i % n].push(x));
  return mesas;
}

function montarFase(tx, db, ref, t, gente, fase) {
  const sorteada = [...gente];
  for (let i = sorteada.length - 1; i > 0; i -= 1) { const j = randomInt(i + 1); [sorteada[i], sorteada[j]] = [sorteada[j], sorteada[i]]; }
  const grupos = repartir(sorteada, t.porMesa);
  const final = grupos.length === 1;
  return grupos.map((g, k) => {
    const uids = g.map((x) => x.uid);
    if (g.length === 1) {
      avisar(tx, db, uids[0], 'torneio', `${ref.id}-${fase}`, `Você passou direto para a próxima fase de "${t.nome}".`, { url: `/torneio/${ref.id}` });
      return { fase, uids, partida: null, vencedor: uids[0], fechada: true };
    }
    const nome = `${t.nome}: ${final ? 'final' : `fase ${fase}, mesa ${k + 1}`}`.slice(0, 60);
    const mesa = abrirMesa(tx, db, {
      // Quem está no torneio assiste a todas as mesas, mesmo em torneio fechado.
      nome, publica: t.publico, convidados: t.membros, modo: 'livre', vagas: g.length, meta: t.meta, minutos: 0, tempoTurno: t.tempoTurno, dono: t.dono, torneio: ref.id, ...variedade(t), regras: t.regras || null,
      membros: uids, assentos: g.map((x, i) => ({ id: x.uid, nome: x.nome, avatar: x.avatar, visual: x.visual, cor: CORES[i].id, ia: false })),
    });
    for (const u of uids) avisar(tx, db, u, 'torneio', `${ref.id}-${fase}`, `Sua mesa começou: "${nome}".`, { url: `/sala/${mesa}` });
    return { fase, uids, partida: mesa, vencedor: null, fechada: false };
  });
}

export const iniciarTorneio = (db, perfil, { id }) => db.runTransaction(async (tx) => {
  const ref = refDe(db, id);
  const t = (await tx.get(ref)).data() || nega('Torneio não encontrado.', 'not-found');
  if (t.dono !== perfil.uid) nega('Só quem criou o torneio pode começar.');
  if (t.status !== 'inscricoes') nega('O torneio já começou.');
  if (t.inscritos.length < MINIMO) nega(`São precisos pelo menos ${MINIMO} capitães.`);
  tx.update(ref, { status: 'jogando', fase: 1, mesas: montarFase(tx, db, ref, t, t.inscritos, 1), atualizadoEm: FieldValue.serverTimestamp() });
  return { ok: true };
});

/** A mesa está decidida quando acaba ou quando só sobra uma pessoa (ou nenhuma) nela. */
export const decidida = (p) => !p || p.status === 'fim' || p.humanos <= 1;

/** Melhor colocado que jogou até o fim. Quem abandonou (a IA assumiu) não passa. */
export function vencedorDaMesa(p) {
  const s = p?.visao && JSON.parse(p.visao);
  if (!s) return null;
  if (!s.fim) return p.status === 'fim' ? null : s.jogadores.find((j) => !j.ia)?.id || null;
  const nota = (x) => x.pontos + (s.fim.vencedores.includes(x.id) ? 1000 : 0);
  return s.fim.placar.filter((x) => !s.jogadores.find((j) => j.id === x.id).ia).sort((a, b) => nota(b) - nota(a))[0]?.id || null;
}

/** Confere as mesas da fase e, se todas acabaram, monta a próxima ou coroa o campeão. Repetir não faz mal. */
export const avancar = (db, id) => db.runTransaction(async (tx) => {
  const ref = refDe(db, id);
  const t = (await tx.get(ref)).data();
  if (t?.status !== 'jogando') return false;
  const abertas = t.mesas.filter((m) => !m.fechada);
  const docs = abertas.length ? await tx.getAll(...abertas.map((m) => db.doc(`partidas/${m.partida}`))) : [];
  const mesas = t.mesas.map((m) => {
    const d = docs[abertas.indexOf(m)];
    if (!d || !decidida(d.data())) return m;
    return { ...m, fechada: true, vencedor: vencedorDaMesa(d.data()) };
  });
  if (!mesas.some((m, i) => m !== t.mesas[i])) return false;
  const dados = { mesas, atualizadoEm: FieldValue.serverTimestamp() };
  if (mesas.every((m) => m.fechada)) {
    const passam = mesas.filter((m) => m.fase === t.fase && m.vencedor).map((m) => t.inscritos.find((x) => x.uid === m.vencedor)).filter(Boolean);
    if (passam.length > 1) {
      dados.fase = t.fase + 1;
      dados.mesas = [...mesas, ...montarFase(tx, db, ref, t, passam, t.fase + 1)];
    } else {
      dados.status = 'fim';
      dados.campeao = passam[0]?.uid || null;
      if (passam[0]) {
        tx.set(db.doc(`perfis/${passam[0].uid}`), { feitos: { torneios: FieldValue.increment(1) } }, { merge: true });
        avisar(tx, db, passam[0].uid, 'torneio', `${id}-fim`, `Você venceu "${t.nome}" e ganhou a vela Dourada.`, { url: `/torneio/${id}` });
      }
    }
  }
  tx.update(ref, dados);
  return true;
});

/** Roda de tempos em tempos: joga por quem estourou o prazo, para a fase não parar. */
export async function cobrarAtrasados(db, agora = Date.now()) {
  const s = await db.collection('partidas').where('prazoTorneio', '<', agora).limit(100).get();
  const r = await Promise.allSettled(s.docs.map((d) => cobrarSistema(db, d.id)));
  r.filter((x) => x.status === 'rejected').forEach((x) => console.error('cobrarAtrasados', x.reason));
  return s.size;
}

/** Rede de segurança: se o gatilho de uma mesa falhou, o torneio anda mesmo assim. */
export async function conferirParados(db) {
  const s = await db.collection('torneios').where('status', '==', 'jogando').limit(50).get();
  for (const d of s.docs) await avancar(db, d.id);
}

/** Apaga o torneio e as mesas dele. Usado pelo painel. */
export async function apagarTorneio(db, id) {
  const ref = refDe(db, id);
  const t = (await ref.get()).data();
  await ref.delete();
  for (const m of t?.mesas || []) if (m.partida) await apagar(db, m.partida);
}

/** Exclusão de conta: sai de todos os torneios. Nas mesas que já começaram fica só o id, e a tela mostra "Capitão ausente". */
export async function esquecerTorneios(db, uid) {
  const s = await db.collection('torneios').where('membros', 'array-contains', uid).get();
  await Promise.all(s.docs.map((d) => db.runTransaction(async (tx) => {
    const t = (await tx.get(d.ref)).data();
    if (!t) return;
    if (t.status === 'inscricoes' && t.dono === uid) { tx.delete(d.ref); return; }
    tx.update(d.ref, { membros: t.membros.filter((m) => m !== uid), inscritos: t.inscritos.filter((x) => x.uid !== uid) });
  })));
}
