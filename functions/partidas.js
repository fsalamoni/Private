/**
 * Partidas online. O servidor é quem joga os dados, embaralha e valida cada ação:
 * o cliente só pede. Estado completo em partidas/{id}/segredo/estado (ninguém lê),
 * visão pública no documento da partida e a mão de cada um em maos/{uid}.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { CORES, MODOS } from './engine/data.js';
import { aplicar, jogador, novaPartida, pontos, quemDecide, validarDesenho, visao } from './engine/engine.js';
import { CAPITAES, MAPAS } from './engine/extras.js';
import { decidir } from './engine/ai.js';

export const rand = () => randomInt(0, 2 ** 32) / 2 ** 32;
const nega = (msg, codigo = 'failed-precondition') => { throw new HttpsError(codigo, msg); };
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const novoCodigo = () => Array.from({ length: 6 }, () => LETRAS[randomInt(LETRAS.length)]).join('');
const NOMES_IA = ['Bento Sem-Dente', 'Zefa Navalha', 'Tonho Maresia', 'Rosa Pólvora', 'Gaspar Torto', 'Lua Ferrugem'];
const inteiro = (v, min, max, padrao) => (Number.isInteger(v) && v >= min && v <= max ? v : padrao);

/** Perfil ativo de quem chama. Conta suspensa ou bloqueada não joga. */
export async function perfilAtivo(db, uid) {
  if (!uid) nega('Entre na sua conta para jogar online.', 'unauthenticated');
  const [snap, cfg] = await Promise.all([db.doc(`perfis/${uid}`).get(), db.doc('config/global').get()]);
  const p = snap.data();
  if (!p) nega('Complete seu perfil antes de jogar online.');
  const suspenso = p.situacao === 'suspensa' && (!p.situacaoAte || p.situacaoAte > Date.now());
  if (p.situacao === 'bloqueada' || suspenso) nega('Sua conta está impedida de jogar online.', 'permission-denied');
  return { ...p, uid, config: cfg.data() || {} };
}

const assentoDe = (p, cor) => ({ id: p.uid, nome: p.nome, avatar: p.avatar || 0, cor, ia: false });
const corLivre = (assentos) => CORES.find((c) => !assentos.some((a) => a.cor === c.id)).id;

export async function criar(db, perfil, d) {
  if (perfil.config.manutencao) nega('As salas estão em manutenção. O modo contra IA continua funcionando.');
  const modo = Object.hasOwn(MODOS, d.modo) ? d.modo : 'livre';
  const vagas = MODOS[modo].jogadores.includes(d.vagas) ? d.vagas : MODOS[modo].jogadores[0];
  const abertas = await db.collection('partidas').where('membros', 'array-contains', perfil.uid)
    .where('status', 'in', ['sala', 'jogando']).limit(3).get();
  if (abertas.size >= 3) nega('Você já está em 3 partidas abertas. Termine ou saia de uma delas.');
  // Mapa do editor: o servidor confere de novo, porque o desenho vem do cliente.
  let desenho = null;
  if (d.desenho) { try { validarDesenho(d.desenho); desenho = d.desenho; } catch (e) { nega(e instanceof TypeError ? 'Mapa inválido.' : e.message); } }
  const ref = db.collection('partidas').doc();
  await ref.set({
    mapa: Object.hasOwn(MAPAS, d.mapa) ? d.mapa : 'classico', desenho,
    capitaes: d.capitaes === true, eventos: d.eventos === true, missoes: d.missoes === true,
    codigo: novoCodigo(),
    nome: String(d.nome || `Sala de ${perfil.nome}`).trim().slice(0, 40),
    publica: d.publica !== false,
    modo, vagas,
    meta: inteiro(d.meta, 5, 25, MODOS[modo].meta),
    minutos: inteiro(d.minutos, 0, 180, 0),
    tempoTurno: inteiro(d.tempoTurno, 30, 86400, perfil.config.tempoTurno || 120),
    status: 'sala', dono: perfil.uid, membros: [perfil.uid], assentos: [assentoDe(perfil, CORES[0].id)],
    visao: null, prazo: null, versao: 0, vencedores: [],
    criadaEm: FieldValue.serverTimestamp(), atualizadaEm: FieldValue.serverTimestamp(),
  });
  return { id: ref.id };
}

export async function entrar(db, perfil, { id, codigo }) {
  let ref = id ? db.doc(`partidas/${String(id)}`) : null;
  if (!ref) {
    const q = await db.collection('partidas').where('codigo', '==', String(codigo || '').trim().toUpperCase())
      .where('status', 'in', ['sala', 'jogando']).limit(1).get();
    if (q.empty) nega('Nenhuma sala aberta com esse código.', 'not-found');
    ref = q.docs[0].ref;
  }
  return db.runTransaction(async (tx) => {
    const p = (await tx.get(ref)).data() || nega('Sala não encontrada.', 'not-found');
    if (p.membros.includes(perfil.uid)) return { id: ref.id };
    if (id && !p.publica) nega('Esta sala é privada. Entre com o código.', 'permission-denied');
    if (p.status !== 'sala') nega('A partida já começou.');
    if (p.assentos.length >= p.vagas) nega('A sala está cheia.');
    tx.update(ref, {
      membros: [...p.membros, perfil.uid], assentos: [...p.assentos, assentoDe(perfil, corLivre(p.assentos))],
      atualizadaEm: FieldValue.serverTimestamp(),
    });
    return { id: ref.id };
  });
}

/** Lê a sala dentro da transação e confere se quem chama participa. */
async function ler(tx, db, uid, id) {
  const ref = db.doc(`partidas/${String(id || '-')}`);
  const p = (await tx.get(ref)).data() || nega('Sala não encontrada.', 'not-found');
  if (!p.membros.includes(uid)) nega('Você não participa desta partida.', 'permission-denied');
  return { ref, p };
}

export const robo = (db, perfil, { id, nivel, remover }) => db.runTransaction(async (tx) => {
  const { ref, p } = await ler(tx, db, perfil.uid, id);
  if (p.dono !== perfil.uid || p.status !== 'sala') nega('Só quem criou a sala muda os lugares, antes de começar.');
  let { assentos, membros } = p;
  if (remover) {
    if (remover === perfil.uid) nega('Use "Sair da sala".');
    assentos = assentos.filter((a) => a.id !== remover);
    membros = membros.filter((m) => m !== remover);
  } else {
    if (assentos.length >= p.vagas) nega('A sala está cheia.');
    const nome = NOMES_IA.find((n) => !assentos.some((a) => a.nome === n));
    assentos = [...assentos, { id: `ia-${randomUUID().slice(0, 8)}`, nome, avatar: 0, cor: corLivre(assentos), ia: true, nivel: inteiro(nivel, 1, 3, 2) }];
  }
  tx.update(ref, { assentos, membros, atualizadaEm: FieldValue.serverTimestamp() });
  return { ok: true };
});

/** Cada pessoa escolhe o próprio capitão na sala de espera. Sem escolha, ele é sorteado na largada. */
export const capitao = (db, perfil, { id, capitao: escolhido }) => db.runTransaction(async (tx) => {
  const { ref, p } = await ler(tx, db, perfil.uid, id);
  if (p.status !== 'sala' || !p.capitaes) nega('Agora não dá para escolher capitão.');
  if (escolhido && !Object.hasOwn(CAPITAES, escolhido)) nega('Capitão desconhecido.');
  const assentos = p.assentos.map((a) => {
    if (a.id !== perfil.uid) return a;
    const { capitao: _antigo, ...resto } = a;
    return escolhido ? { ...resto, capitao: escolhido } : resto;
  });
  tx.update(ref, { assentos, atualizadaEm: FieldValue.serverTimestamp() });
  return { ok: true };
});

/** Joga por todas as IAs até um humano precisar decidir. */
function rodarIAs(s) {
  let e = s;
  for (let i = 0; i < 600 && !e.fim; i += 1) {
    const id = quemDecide(e);
    if (!jogador(e, id).ia) break;
    e = aplicar(e, id, decidir(visao(e, id), id, rand), { rand });
  }
  return e;
}

function gravar(tx, db, ref, p, estado) {
  const dados = {
    visao: JSON.stringify(visao(estado, null)), versao: p.versao + 1, atualizadaEm: FieldValue.serverTimestamp(),
    vez: quemDecide(estado), prazo: estado.fim ? null : Date.now() + p.tempoTurno * 1000,
    status: estado.fim ? 'fim' : 'jogando', vencedores: estado.fim?.vencedores || [],
  };
  tx.update(ref, dados);
  tx.set(ref.collection('segredo').doc('estado'), { json: JSON.stringify(estado) });
  const gente = estado.jogadores.filter((j) => p.membros.includes(j.id));
  // O que é só de cada pessoa: a mão, a missão e, na Névoa, os navios que ela enxerga.
  for (const j of gente) {
    tx.set(ref.collection('maos').doc(j.id), {
      mao: j.mao, missao: j.missao ?? null, ...(estado.mapa === 'nevoa' ? { navios: visao(estado, j.id).navios } : {}),
    });
  }
  if (!estado.fim) return;
  // Ranking só conta partida com pelo menos duas pessoas até o fim, para ninguém subir jogando só contra IA.
  const pessoas = gente.filter((j) => !j.ia);
  for (const j of pessoas) {
    const venceu = estado.fim.vencedores.includes(j.id);
    tx.set(db.doc(`perfis/${j.id}`), {
      partidas: FieldValue.increment(1),
      ...(pessoas.length > 1 ? {
        disputadas: FieldValue.increment(1), vitorias: FieldValue.increment(venceu ? 1 : 0),
        pontosSaque: FieldValue.increment(pontos(estado, j.id)),
      } : {}),
    }, { merge: true });
  }
}

export const iniciar = (db, perfil, { id }) => db.runTransaction(async (tx) => {
  const { ref, p } = await ler(tx, db, perfil.uid, id);
  if (p.dono !== perfil.uid) nega('Só quem criou a sala pode começar.');
  if (p.status !== 'sala') nega('A partida já começou.');
  if (!MODOS[p.modo].jogadores.includes(p.assentos.length)) nega('Complete os lugares deste modo antes de começar.');
  let s;
  try {
    s = novaPartida({
      modo: p.modo, jogadores: p.assentos, meta: p.meta, minutos: p.minutos,
      mapa: p.mapa, desenho: p.desenho || undefined, capitaes: p.capitaes, eventos: p.eventos, missoes: p.missoes,
    }, rand);
  } catch (e) { nega(e.message); } // por exemplo, mapa desenhado sem ilha inicial para todos
  gravar(tx, db, ref, p, rodarIAs(s));
  return { ok: true };
});

async function comEstado(db, uid, id, fazer) {
  return db.runTransaction(async (tx) => {
    const { ref, p } = await ler(tx, db, uid, id);
    if (p.status !== 'jogando') nega('Esta partida não está em andamento.');
    const s = JSON.parse((await tx.get(ref.collection('segredo').doc('estado'))).data().json);
    const novo = fazer(s, p);
    if (novo) gravar(tx, db, ref, p, rodarIAs(novo));
    return { ok: true };
  });
}

export const agir = (db, perfil, { id, acao, versao }) => comEstado(db, perfil.uid, id, (s, p) => {
  if (Number.isInteger(versao) && versao !== p.versao) nega('A mesa mudou. Confira e jogue de novo.', 'aborted');
  try {
    const e = aplicar(s, perfil.uid, acao, { rand });
    e.faltas = { ...e.faltas, [perfil.uid]: 0 };
    return e;
  } catch (err) {
    return nega(err instanceof TypeError ? 'Jogada inválida.' : err.message);
  }
});

/** Prazo estourado: qualquer participante pode pedir, e a IA decide pelo ausente. Três faltas seguidas e ela assume. */
export const cobrar = (db, perfil, { id }) => comEstado(db, perfil.uid, id, (s, p) => {
  if (!p.prazo || Date.now() < p.prazo) nega('O prazo ainda não acabou.');
  const id0 = quemDecide(s);
  const vez = s.turno.jogador;
  let e = s;
  for (let i = 0; i < 80 && !e.fim && quemDecide(e) === id0; i += 1) {
    e = aplicar(e, id0, decidir(visao(e, id0), id0, rand), { rand });
    if (id0 !== vez) break; // era só uma resposta pendente
  }
  e.faltas = { ...e.faltas, [id0]: (e.faltas?.[id0] || 0) + 1 };
  if (e.faltas[id0] >= 3) jogador(e, id0).ia = true;
  return e;
});

export const sair = (db, uid, { id }) => db.runTransaction(async (tx) => {
  const { ref, p } = await ler(tx, db, uid, id);
  const membros = p.membros.filter((m) => m !== uid);
  if (p.status === 'sala') {
    if (!membros.length) tx.delete(ref);
    else {
      tx.update(ref, {
        membros, assentos: p.assentos.filter((a) => a.id !== uid), dono: p.dono === uid ? membros[0] : p.dono,
      });
    }
  } else if (p.status === 'jogando') {
    const s = JSON.parse((await tx.get(ref.collection('segredo').doc('estado'))).data().json);
    jogador(s, uid).ia = true;
    if (!membros.length) tx.update(ref, { membros, status: 'fim', prazo: null });
    else gravar(tx, db, ref, { ...p, membros }, rodarIAs(s));
    if (membros.length) tx.update(ref, { membros, dono: p.dono === uid ? membros[0] : p.dono });
  } else tx.update(ref, { membros });
  return { ok: true };
});

/** Apaga a partida com tudo dentro. */
export const apagar = (db, id) => db.recursiveDelete(db.doc(`partidas/${id}`));
