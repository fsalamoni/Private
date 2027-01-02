/**
 * Partidas online. O servidor é quem joga os dados, embaralha e valida cada ação:
 * o cliente só pede. Estado completo em partidas/{id}/segredo/estado (ninguém lê),
 * visão pública no documento da partida e a mão de cada um em maos/{uid}.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { CORES, MODOS } from './engine/data.js';
import { aplicar, jogador, novaPartida, pontos, quemDecide, validarDesenho, visao } from './engine/engine.js';
import { CAPITAES, MAPAS, TAMANHOS } from './engine/extras.js';
import { nomesPiratas } from './engine/nomes.js';
import { decidir } from './engine/ai.js';
import { feitosDaPartida, pontosDeTemporada, temporadaDe, visualValido } from './engine/premios.js';
import { quadro } from './engine/replay.js';
import { somar } from './medidas.js';
import { avisar } from './social.js';

export const rand = () => randomInt(0, 2 ** 32) / 2 ** 32;
const nega = (msg, codigo = 'failed-precondition') => { throw new HttpsError(codigo, msg); };
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const novoCodigo =() => Array.from({ length: 6 }, () => LETRAS[randomInt(LETRAS.length)]).join('');
export const inteiro =(v, min, max, padrao) => (Number.isInteger(v) && v >= min && v <= max ? v : padrao);

/** Convidado é quem entrou só com um nome: login anônimo, ainda sem e-mail nem Google ligado. */
export const ehConvidado = (auth) => {
  const f = auth?.token?.firebase;
  return f?.sign_in_provider === 'anonymous' && !Object.keys(f.identities || {}).length;
};
/** O que o convidado pode pedir: jogar na sala para onde foi chamado. O resto pede conta. */
const DO_CONVIDADO = ['entrar', 'capitao', 'agir', 'cobrar', 'voltar', 'revanche', 'cor', 'lembrarDono', 'ajustar', 'subir', 'passarComando', 'robo', 'iniciar', 'visual'];
export const conferirConvidado = (perfil, op) => { if (perfil.convidado && !DO_CONVIDADO.includes(op)) nega('Isso pede uma conta. Crie a sua, é grátis, e continue de onde parou.', 'permission-denied'); };

/** Perfil ativo de quem chama. Conta suspensa ou bloqueada não joga. */
export async function perfilAtivo(db, uid, convidado = false) {
  if (!uid) nega('Entre na sua conta para jogar online.', 'unauthenticated');
  const [snap, cfg] = await Promise.all([db.doc(`perfis/${uid}`).get(), db.doc('config/global').get()]);
  const p = snap.data();
  if (!p) nega('Complete seu perfil antes de jogar online.');
  const suspenso = p.situacao === 'suspensa' && (!p.situacaoAte || p.situacaoAte > Date.now());
  if (p.situacao === 'bloqueada' || suspenso) nega('Sua conta está impedida de jogar online.', 'permission-denied');
  return { ...p, uid, convidado, config: cfg.data() || {} };
}

export const assentoDe = (p, cor) => ({ id: p.uid, nome: p.nome, avatar: p.avatar || 0, visual: visualValido(p.visual, p.feitos), cor, ia: false, ...(p.convidado && { convidado: true }) });
const corLivre = (assentos) => CORES.find((c) => !assentos.some((a) => a.cor === c.id)).id;

/** O que toda sala recém-aberta tem, venha de "Criar sala" ou de uma revanche. */
const salaVazia = (perfil) => ({
  codigo: novoCodigo(), status: 'sala', dono: perfil.uid, membros: [perfil.uid], convidados: [], assentos: [assentoDe(perfil, CORES[0].id)],
  expulsos: [], visao: null, prazo: null, versao: 0, vencedores: [], criadaEm: FieldValue.serverTimestamp(), atualizadaEm: FieldValue.serverTimestamp(),
});

async function conferirLimite(db, perfil) {
  if (perfil.config.manutencao) nega('As salas estão em manutenção. O modo contra IA continua funcionando.');
  const abertas = await db.collection('partidas').where('membros', 'array-contains', perfil.uid)
    .where('status', 'in', ['sala', 'jogando']).limit(20).get();
  // Mesa de torneio não conta: a pessoa não escolhe quando ela começa.
  if (abertas.docs.filter((x) => !x.data().torneio).length >= 3) nega('Você já está em 3 partidas abertas. Termine ou saia de uma delas.');
}

/** Mapa e variedades pedidos pelo cliente, só com o que existe. Mapa desenhado é conferido à parte, em `criar`. */
export const variedade = (d) => ({
  mapa: typeof d.mapa === 'string' && Object.hasOwn(MAPAS, d.mapa) ? d.mapa : 'classico',
  tamanho: typeof d.tamanho === 'string' && Object.hasOwn(TAMANHOS, d.tamanho) ? d.tamanho : null, capitaes: d.capitaes === true, eventos: d.eventos === true, missoes: d.missoes === true,
});

const montar = (p) => novaPartida({
  modo: p.modo, jogadores: p.assentos, meta: p.meta, minutos: p.minutos,
  mapa: p.mapa, desenho: p.desenho || undefined, tamanho: p.tamanho || undefined, capitaes: p.capitaes, eventos: p.eventos, missoes: p.missoes, regras: p.regras,
}, rand);

/** As regras da sala, conferidas. Servem para criar e para mudar depois. */
export function opcoesDaSala(perfil, d) {
  const modo = typeof d.modo === 'string' && Object.hasOwn(MODOS, d.modo) ? d.modo : 'livre';
  const vagas = MODOS[modo].jogadores.includes(d.vagas) ? d.vagas : MODOS[modo].jogadores[0];
  // Mapa do editor: o servidor confere de novo, porque o desenho vem do cliente.
  let desenho = null;
  if (d.desenho) { try { validarDesenho(d.desenho); desenho = d.desenho; } catch (e) { nega(e instanceof TypeError ? 'Mapa inválido.' : e.message); } }
  return {
    ...variedade(d), desenho, regras: perfil.config.regras || null, // as que o admin deixou valendo; o cliente não escolhe
    nome: String(d.nome || `Sala de ${perfil.nome}`).trim().slice(0, 40),
    publica: d.publica !== false,
    modo, vagas,
    meta: inteiro(d.meta, 5, 25, MODOS[modo].meta),
    minutos: inteiro(d.minutos, 0, 180, 0),
    tempoTurno: inteiro(d.tempoTurno, 30, 86400, perfil.config.tempoTurno || 120),
  };
}

export async function criar(db, perfil, d) {
  const opcoes = opcoesDaSala(perfil, d);
  await conferirLimite(db, perfil);
  const ref = db.collection('partidas').doc();
  await ref.set({ ...salaVazia(perfil), ...opcoes });
  return { id: ref.id };
}

/** Mesma mesa de novo. Quem pede primeiro abre a sala e chama os outros; os demais entram nela. */
export async function revanche(db, perfil, { id }) {
  // Só pula o limite quem vai entrar em sala de revanche que ainda existe; se ela sumiu, abre-se outra.
  const velha = (await db.doc(`partidas/${String(id || '-')}`).get()).data()?.revanche;
  const aberta = velha && (await db.doc(`partidas/${velha}`).get()).exists;
  if (!aberta) await conferirLimite(db, perfil);
  const r = await db.runTransaction(async (tx) => {
    const { ref, p } = await ler(tx, db, perfil.uid, id);
    if (p.status !== 'fim') nega('A partida ainda não acabou.');
    if (p.torneio) nega('Mesa de torneio não tem revanche.');
    if (p.revanche && (await tx.get(db.doc(`partidas/${p.revanche}`))).exists) return { id: p.revanche, entrar: true };
    const nova = db.collection('partidas').doc();
    const {
      vez: _vez, revanche: _velha, membros, assentos, ...config // nome, modo, meta, mapa e o que mais a sala tiver
    } = p;
    const outros = membros.filter((m) => m !== perfil.uid);
    const eu = { ...assentos.find((a) => a.id === perfil.uid), ...assentoDe(perfil, assentos.find((a) => a.id === perfil.uid).cor) };
    tx.set(nova, { ...config, regras: perfil.config.regras || null, ...salaVazia(perfil), convidados: outros, assentos: [eu, ...assentos.filter((a) => a.ia)] });
    tx.update(ref, { revanche: nova.id });
    for (const m of outros) avisar(tx, db, m, 'revanche', id, `${perfil.nome} quer revanche em "${p.nome}".`, { url: `/sala/${nova.id}` });
    return { id: nova.id };
  });
  return r.entrar ? entrar(db, perfil, { id: r.id }) : r;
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
    if (perfil.convidado && !perfil.config.convidados) nega('A entrada de convidados está desligada. Entre com a sua conta.', 'permission-denied');
    if (id && perfil.convidado && !p.convidados?.includes(perfil.uid)) nega('Convidado entra com o código da sala.', 'permission-denied');
    if (id && !p.publica && !p.convidados?.includes(perfil.uid)) nega('Esta sala é privada. Entre com o código.', 'permission-denied');
    if (p.status !== 'sala') nega('A partida já começou.');
    if (p.expulsos?.includes(perfil.uid)) nega('Quem criou a sala tirou você dela.', 'permission-denied');
    if (p.assentos.length >= p.vagas) nega('A sala está cheia.');
    if (p.assentos.length + 1 === p.vagas) avisar(tx, db, p.dono, 'sala', ref.id, `"${p.nome}" encheu. Já dá para zarpar.`, { url: `/sala/${ref.id}` });
    tx.update(ref, {
      membros: [...p.membros, perfil.uid], assentos: [...p.assentos, assentoDe(perfil, corLivre(p.assentos))],
      atualizadaEm: FieldValue.serverTimestamp(),
    });
    return { id: ref.id };
  });
}

const SISTEMA = Symbol('relógio do servidor');

/** Lê a sala dentro da transação e confere se quem chama participa. */
export async function ler(tx, db, uid, id) {
  const ref = db.doc(`partidas/${String(id || '-')}`);
  const p = (await tx.get(ref)).data() || nega('Sala não encontrada.', 'not-found');
  if (uid !== SISTEMA && !p.membros.includes(uid)) nega('Você não participa desta partida.', 'permission-denied');
  return { ref, p };
}

export const robo = (db, perfil, { id, nivel, remover }) => db.runTransaction(async (tx) => {
  const { ref, p } = await ler(tx, db, perfil.uid, id);
  if (p.dono !== perfil.uid || p.status !== 'sala') nega('Só quem criou a sala muda os lugares, antes de começar.');
  let { assentos, membros, expulsos = [], convidados = [] } = p;
  if (remover) {
    if (remover === perfil.uid) nega('Use "Sair da sala".');
    assentos = assentos.filter((a) => a.id !== remover);
    if (membros.includes(remover)) expulsos = [...expulsos, remover].slice(-50); // não volta pela lista nem pelo código
    membros = membros.filter((m) => m !== remover);
    convidados = convidados.filter((m) => m !== remover); // senão quem criou a sala não consegue convidar de novo
  } else {
    if (assentos.length >= p.vagas) nega('A sala está cheia.');
    const [nome] = nomesPiratas(1, rand, assentos.map((a) => a.nome));
    assentos = [...assentos, { id: `ia-${randomUUID().slice(0, 8)}`, nome, avatar: [...Array(16).keys()].find((n) => !assentos.some((a) => (a.avatar || 0) === n)) ?? 0, cor: corLivre(assentos), ia: true, nivel: inteiro(nivel, 1, 3, 2) }];
  }
  tx.update(ref, { assentos, membros, expulsos, convidados, atualizadaEm: FieldValue.serverTimestamp() });
  return { ok: true };
});

/** Cada pessoa escolhe o próprio capitão na sala de espera. Sem escolha, ele é sorteado na largada. */
export const capitao = (db, perfil, { id, capitao: escolhido }) => db.runTransaction(async (tx) => {
  const { ref, p } = await ler(tx, db, perfil.uid, id);
  if (p.status !== 'sala' || !p.capitaes) nega('Agora não dá para escolher capitão.');
  if (escolhido && !(typeof escolhido === 'string' && Object.hasOwn(CAPITAES, escolhido))) nega('Capitão desconhecido.');
  const assentos = p.assentos.map((a) => {
    if (a.id !== perfil.uid) return a;
    const { capitao: _antigo, ...resto } = a;
    return escolhido ? { ...resto, capitao: escolhido } : resto;
  });
  tx.update(ref, { assentos, atualizadaEm: FieldValue.serverTimestamp() });
  return { ok: true };
});

/** Aplica uma ação e guarda o quadro dela na fita do replay. */
function passo(fita, s, id, acao) {
  const e = aplicar(s, id, acao, { rand });
  fita.push(quadro(s, e));
  return e;
}

/** Joga por todas as IAs até um humano precisar decidir. */
function rodarIAs(s, fita) {
  let e = s;
  for (let i = 0; i < 600 && !e.fim; i += 1) {
    const id = quemDecide(e);
    if (!jogador(e, id).ia) break;
    e = passo(fita, e, id, decidir(visao(e, id), id, rand));
  }
  return e;
}

/** Quantas gravações cabem em cada documento de lances: menos leituras no replay, longe do limite de 1 MB. */
const LANCES_POR_DOC = 10;

/** `antes` é o estado de onde a jogada partiu: a mão que não mudou desde lá não é regravada. */
function gravar(tx, db, ref, p, estado, fita, antes) {
  const gente = estado.jogadores.filter((j) => p.membros.includes(j.id));
  // Na Névoa grava sempre: a lista de quem mudou contaria a todos quem viu o quê.
  const nevoa = estado.mapa === 'nevoa';
  const mesma = (j) => {
    const a = antes?.jogadores.find((x) => x.id === j.id);
    return !nevoa && p.maos?.[j.id] && a && JSON.stringify([a.mao, a.missao]) === JSON.stringify([j.mao, j.missao]);
  };
  const maos = Object.fromEntries(gente.map((j) => [j.id, mesma(j) ? p.maos[j.id] : p.versao + 1]));
  const prazo = estado.fim ? null : Date.now() + p.tempoTurno * 1000;
  const dados = {
    visao: JSON.stringify(visao(estado, null)), versao: p.versao + 1, maos, atualizadaEm: FieldValue.serverTimestamp(),
    vez: quemDecide(estado), prazo, ...(p.torneio ? { prazoTorneio: prazo, humanos: estado.jogadores.filter((j) => !j.ia).length } : {}),
    status: estado.fim ? 'fim' : 'jogando', vencedores: estado.fim?.vencedores || [],
  };
  tx.update(ref, dados);
  if (fita.length) {
    const n = Math.floor(p.versao / LANCES_POR_DOC);
    tx.set(ref.collection('lances').doc(String(n).padStart(5, '0')), {
      partes: FieldValue.arrayUnion({ v: p.versao, gz: gzipSync(JSON.stringify(fita)) }),
    }, { merge: true });
  }
  tx.set(ref.collection('segredo').doc('estado'), { json: JSON.stringify(estado) });
  if (!p.versao || estado.fim) somar(tx, db, { ...(!p.versao && { partidaOnline: 1 }), ...(estado.fim && { fimOnline: 1, jogadasOnline: p.versao + 1 }) });
  // O que é só de cada pessoa: a mão, a missão e, na Névoa, os navios e o diário que ela enxerga.
  // O diário vai como texto, igual à visão pública: as linhas têm campos opcionais que o Firestore não aceita vazios.
  for (const j of gente) {
    if (maos[j.id] !== p.versao + 1) continue;
    const v = nevoa ? visao(estado, j.id) : null;
    tx.set(ref.collection('maos').doc(j.id), {
      mao: j.mao, missao: j.missao ?? null, versao: p.versao + 1, ...(v ? { navios: v.navios, diario: JSON.stringify(v.diario) } : {}),
    });
  }
  if (!estado.fim) return;
  // Ranking só conta partida com pelo menos duas pessoas até o fim, para ninguém subir jogando só contra IA.
  // Conquistas e temporada seguem a mesma regra. Convidado não conta: senão bastaria abrir outra aba sem conta para subir.
  const pessoas = gente.filter((j) => !j.ia && !p.assentos.find((a) => a.id === j.id)?.convidado);
  const mais = FieldValue.increment;
  for (const j of pessoas) {
    const venceu = estado.fim.vencedores.includes(j.id);
    const disputada = pessoas.length > 1;
    tx.set(db.doc(`perfis/${j.id}`), {
      partidas: mais(1),
      ...(disputada ? {
        disputadas: mais(1), vitorias: mais(venceu ? 1 : 0), pontosSaque: mais(pontos(estado, j.id)),
        feitos: Object.fromEntries(Object.entries(feitosDaPartida(estado, j.id)).map(([k, n]) => [k, mais(n)])),
      } : {}),
    }, { merge: true });
    if (disputada) {
      tx.set(db.doc(`temporadas/${temporadaDe(Date.now())}/capitaes/${j.id}`), {
        uid: j.id, nome: j.nome, avatar: j.avatar, visual: j.visual || null,
        pontos: mais(pontosDeTemporada(venceu)), vitorias: mais(venceu ? 1 : 0), partidas: mais(1),
      }, { merge: true });
    }
  }
}

/** Cria uma partida que já começa jogando (torneio) e devolve o id. */
export function abrirMesa(tx, db, d) {
  const ref = db.collection('partidas').doc();
  const p = {
    codigo: novoCodigo(), convidados: [], versao: 0, criadaEm: FieldValue.serverTimestamp(), ...d,
  };
  tx.set(ref, p);
  const s = montar(p);
  const fita = [quadro(null, s)];
  gravar(tx, db, ref, p, rodarIAs(s, fita), fita);
  return ref.id;
}

export const iniciar = (db, perfil, { id }) => db.runTransaction(async (tx) => {
  const { ref, p } = await ler(tx, db, perfil.uid, id);
  if (p.dono !== perfil.uid) nega('Só quem criou a sala pode começar.');
  if (p.status !== 'sala') nega('A partida já começou.');
  if (!MODOS[p.modo].jogadores.includes(p.assentos.length)) nega('Complete os lugares deste modo antes de começar.');
  let s;
  try { s = montar(p); } catch (e) { nega(e.message); } // por exemplo, mapa desenhado sem ilha inicial para todos
  const fita = [quadro(null, s)];
  gravar(tx, db, ref, p, rodarIAs(s, fita), fita);
  return { ok: true };
});

async function comEstado(db, uid, id, fazer) {
  return db.runTransaction(async (tx) => {
    const { ref, p } = await ler(tx, db, uid, id);
    if (p.status !== 'jogando') nega('Esta partida não está em andamento.');
    const s = JSON.parse((await tx.get(ref.collection('segredo').doc('estado'))).data().json);
    const fita = [];
    const novo = fazer(s, p, fita);
    if (novo) gravar(tx, db, ref, p, rodarIAs(novo, fita), fita, s);
    return { ok: true };
  });
}

export const agir = (db, perfil, { id, acao, versao }) => comEstado(db, perfil.uid, id, (s, p, fita) => {
  if (Number.isInteger(versao) && versao !== p.versao) nega('A mesa mudou. Confira e jogue de novo.', 'aborted');
  try {
    const e = passo(fita, s, perfil.uid, acao);
    e.faltas = { ...e.faltas, [perfil.uid]: 0 };
    return e;
  } catch (err) {
    return nega(err instanceof TypeError ? 'Jogada inválida.' : err.message);
  }
});

/** Prazo estourado: qualquer participante pode pedir, e a IA decide pelo ausente. Três faltas seguidas e ela assume. */
export const cobrar = (db, perfil, { id }) => cobrarPor(db, perfil.uid, id);
/** O mesmo, pedido pelo relógio do servidor nas mesas de torneio. */
export const cobrarSistema = (db, id) => cobrarPor(db, SISTEMA, id);

const cobrarPor = (db, uid, id) => comEstado(db, uid, id, (s, p, fita) => {
  if (!p.prazo || Date.now() < p.prazo) nega('O prazo ainda não acabou.');
  const id0 = quemDecide(s);
  const vez = s.turno.jogador;
  let e = s;
  for (let i = 0; i < 80 && !e.fim && quemDecide(e) === id0; i += 1) {
    e = passo(fita, e, id0, decidir(visao(e, id0), id0, rand));
    if (id0 !== vez) break; // era só uma resposta pendente
  }
  e.faltas = { ...e.faltas, [id0]: (e.faltas?.[id0] || 0) + 1 };
  if (e.faltas[id0] >= 3) jogador(e, id0).ia = true;
  return e;
});

/** Quem perdeu o lugar para a IA por prazo estourado volta a comandar quando quiser. */
export const voltar = (db, perfil, { id }) => comEstado(db, perfil.uid, id, (s) => {
  const eu = jogador(s, perfil.uid);
  if (!eu.ia) return null;
  eu.ia = false;
  s.faltas = { ...s.faltas, [perfil.uid]: 0 };
  return s;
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
    const fita = [];
    if (!membros.length) tx.update(ref, { membros, status: 'fim', prazo: null, ...(p.torneio ? { prazoTorneio: null } : {}) });
    else gravar(tx, db, ref, { ...p, membros }, rodarIAs(s, fita), fita, s);
    if (membros.length) tx.update(ref, { membros, dono: p.dono === uid ? membros[0] : p.dono });
  } else tx.update(ref, { membros });
  return { ok: true };
});

/** Apaga a partida com tudo dentro. */
export const apagar = (db, id) => db.recursiveDelete(db.doc(`partidas/${id}`));
