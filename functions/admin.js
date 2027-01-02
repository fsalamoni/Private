/**
 * Painel do admin. Tudo passa por aqui e tudo o que muda algo vai para a auditoria.
 * Dois níveis: 'master' (o dono, pelo e-mail verificado em DONO_EMAIL) e 'admin'
 * (documento administradores/{uid} ativo). Só o master nomeia e remove admins.
 */
import { createHash } from 'node:crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { temporadaDe } from './engine/premios.js';
import { lerRegras, mudancas } from './engine/regras.js';
import { medidas } from './medidas.js';
import { apagar } from './partidas.js';
import { apagarTorneio } from './torneios.js';

const nega = (msg, codigo = 'failed-precondition') => { throw new HttpsError(codigo, msg); };
const ms = (t) => t?.toMillis?.() ?? null;
const DIA = 86400000;
const uidOk = (v) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v);
const idValido = (v) => (uidOk(v) ? v : nega('Registro inválido.', 'invalid-argument'));
const diaDe = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' }).format(t);
/** Quantos registros por dia nos últimos 7 dias, do mais antigo para hoje. */
function porDia(tempos, agora) {
  const dias = Array.from({ length: 7 }, (_, i) => ({ dia: diaDe(agora - (6 - i) * DIA), n: 0 }));
  for (const t of tempos) { const d = dias.find((x) => x.dia === diaDe(t)); if (d) d.n += 1; }
  return dias;
}
/** O motivo da punição fica fora do perfil, que é público: só a própria pessoa e o painel leem. */
const refPunicao = (db, uid) => db.doc(`perfis/${uid}/privado/punicao`);
const punida = (p, agora = Date.now()) => p?.situacao === 'bloqueada' || (p?.situacao === 'suspensa' && (!p.situacaoAte || p.situacaoAte > agora));
const refBanido = (db, email) => db.doc(`banidos/${createHash('sha256').update(email.toLowerCase()).digest('hex')}`);

/** Exclusão de conta punida: a punição fica guardada pelo e-mail (só o resumo dele), para não sumir com o perfil. */
export async function guardarPunicao(db, uid, email) {
  const p = (await db.doc(`perfis/${uid}`).get()).data();
  if (!email || !punida(p)) return;
  const motivo = (await refPunicao(db, uid).get()).data()?.motivo || p.situacaoMotivo || '';
  await refBanido(db, email).set({ situacao: p.situacao, situacaoAte: p.situacaoAte || null, motivo });
}

/** Quem voltou com o mesmo e-mail recebe a punição no perfil novo. Suspensão vencida só é esquecida. */
export async function devolverPunicao(db, uid, email) {
  if (!uid || !email) return;
  const ref = refBanido(db, email);
  const b = (await ref.get()).data();
  if (!b) return;
  if (punida(b)) {
    const perfil = db.doc(`perfis/${uid}`);
    if (!(await perfil.get()).exists) return; // sem perfil ainda: fica guardada para a próxima chamada
    await refPunicao(db, uid).set({ motivo: b.motivo });
    await perfil.update({ situacao: b.situacao, situacaoAte: b.situacaoAte });
  }
  await ref.delete();
}

export async function nivelAdmin(db, auth, donoEmail) {
  if (!auth) return null;
  const { email, email_verified: ok } = auth.token;
  if (ok && donoEmail && email?.toLowerCase() === donoEmail.toLowerCase()) return 'master';
  const d = await db.doc(`administradores/${auth.uid}`).get();
  return d.data()?.ativo === true ? 'admin' : null;
}

export async function admin({ db, auth, contas, donoEmail }, d) {
  const nivel = await nivelAdmin(db, auth, donoEmail);
  if (d?.op === 'quemSou') return { nivel };
  if (!nivel) nega('Área restrita a administradores.', 'permission-denied');
  const auditar = (acao, dados) => db.collection('auditoria').add({
    acao, porUid: auth.uid, porNome: auth.token.name || auth.token.email || '', dados, em: FieldValue.serverTimestamp(),
  });
  const motivo = String(d.motivo || '').trim().slice(0, 300);
  const alvo = String(d.uid || '');
  const nomeDe = async (uid) => (await db.doc(`perfis/${idValido(uid)}`).get()).data()?.nome || 'Conta excluída';
  /** Administrador não mexe em administrador; em master, ninguém. */
  const podeMexer = async (uid) => {
    if (idValido(uid) === auth.uid) nega('Você não pode mudar a própria conta.');
    const conta = await contas.getUser(uid).catch(() => nega('Conta não encontrada.', 'not-found'));
    const n = await nivelAdmin(db, { uid, token: { email: conta.email, email_verified: conta.emailVerified } }, donoEmail);
    if (n === 'master' || (n && nivel !== 'master')) nega('Você não pode mudar a conta de um administrador.', 'permission-denied');
  };
  /** Junta o motivo da punição (guardado fora do perfil) a cada conta punida da lista. */
  const comMotivo = async (lista) => {
    const punidas = lista.filter((x) => x.situacao && x.situacao !== 'ativa');
    const docs = punidas.length ? await db.getAll(...punidas.map((x) => refPunicao(db, x.uid))) : [];
    punidas.forEach((x, i) => { x.situacaoMotivo = docs[i].data()?.motivo || x.situacaoMotivo || ''; });
    return lista;
  };

  switch (d.op) {
    case 'resumo': {
      const conta = async (q) => (await q.count().get()).data().count;
      const p = db.collection('partidas');
      const agora = Date.now();
      const semana = Timestamp.fromMillis(agora - 7 * DIA);
      const datas = async (q, campo) => (await q.where(campo, '>=', semana).select(campo).limit(2000).get()).docs.map((x) => ms(x.data()[campo]));
      const [pessoas, salas, jogando, terminadas, denuncias, suspensas, chegaram, abertas] = await Promise.all([
        conta(db.collection('perfis')), conta(p.where('status', '==', 'sala')), conta(p.where('status', '==', 'jogando')),
        conta(p.where('status', '==', 'fim')), conta(db.collection('denuncias').where('aberta', '==', true)),
        // Suspensão vencida continua gravada no perfil, mas não conta.
        Promise.all([
          conta(db.collection('perfis').where('situacao', '==', 'bloqueada')),
          db.collection('perfis').where('situacao', '==', 'suspensa').select('situacaoAte').get(),
        ]).then(([b, s]) => b + s.docs.filter((x) => punida({ situacao: 'suspensa', ...x.data() }, agora)).length),
        datas(db.collection('perfis'), 'criadoEm'), datas(p, 'criadaEm'),
      ]);
      return { pessoas, salas, jogando, terminadas, denuncias, suspensas, chegaram: porDia(chegaram, agora), abertas: porDia(abertas, agora), nivel };
    }
    case 'medidas': return medidas(db);
    case 'pessoas': {
      const busca = String(d.busca || '').trim().toLowerCase();
      const filtro = ['suspensa', 'bloqueada'].includes(d.situacao) ? d.situacao : null;
      if (filtro) {
        const s = await db.collection('perfis').where('situacao', '==', filtro).limit(200).get();
        const lista = s.docs.map((x) => ({ uid: x.id, ...x.data(), criadoEm: ms(x.data().criadoEm) })).filter((x) => x.nomeBusca.startsWith(busca) && punida(x));
        return { lista: await comMotivo(lista.sort((a, b) => a.nomeBusca.localeCompare(b.nomeBusca))) };
      }
      let q = db.collection('perfis').orderBy('nomeBusca');
      if (busca) q = q.startAt(busca).endAt(`${busca}\uf8ff`);
      const s = await q.limit(50).get();
      return { lista: await comMotivo(s.docs.map((x) => ({ uid: x.id, ...x.data(), criadoEm: ms(x.data().criadoEm) }))) };
    }
    /** Ficha de uma pessoa: o que um administrador precisa ver antes de decidir. */
    case 'pessoa': {
      const uid = idValido(alvo);
      const [perfil, recebidas, registros, jogos, adm] = await Promise.all([
        db.doc(`perfis/${uid}`).get(), db.collection('denuncias').where('alvo', '==', uid).limit(50).get(),
        db.collection('auditoria').where('dados.alvo', '==', uid).limit(50).get(),
        db.collection('partidas').where('membros', 'array-contains', uid).limit(50).get(), db.doc(`administradores/${uid}`).get(),
      ]);
      if (!perfil.exists) nega('Essa conta não existe mais.', 'not-found');
      const recentes = (a, b) => (b.em || 0) - (a.em || 0);
      const [{ situacaoMotivo = '' }] = await comMotivo([{ uid, ...perfil.data() }]);
      return {
        uid, ...perfil.data(), situacaoMotivo, criadoEm: ms(perfil.data().criadoEm), administrador: adm.data()?.ativo === true,
        denuncias: recebidas.docs.filter((x) => x.data().porUid !== uid)
          .map((x) => ({ id: x.id, motivo: x.data().motivo, aberta: x.data().aberta, nota: x.data().nota || '', em: ms(x.data().em) })).sort(recentes),
        registros: registros.docs.map((x) => ({ id: x.id, acao: x.data().acao, porNome: x.data().porNome, motivo: x.data().dados.motivo || '', em: ms(x.data().em) })).sort(recentes),
        ultimas: jogos.docs.map((x) => ({ id: x.id, nome: x.data().nome, status: x.data().status, em: ms(x.data().atualizadaEm) })).sort(recentes).slice(0, 10),
      };
    }
    /** Aviso da equipe, sem punição. Chega no sino da pessoa. */
    case 'advertir': {
      if (!motivo) nega('Escreva o aviso.');
      await podeMexer(alvo);
      const nome = await nomeDe(alvo);
      await db.collection('avisos').doc(`equipe_${Date.now()}_${alvo}`).set({ para: alvo, tipo: 'equipe', texto: `Aviso da equipe: ${motivo}`, url: '/perfil', em: FieldValue.serverTimestamp() });
      await auditar('conta_advertida', { alvo, nome, motivo });
      return { ok: true };
    }
    /** Troca um nome impróprio por um neutro. A pessoa escolhe outro no perfil. */
    case 'trocarNome': {
      if (!motivo) nega('Diga o motivo.');
      await podeMexer(alvo);
      const antes = await nomeDe(alvo);
      const nome = `Capitão ${alvo.slice(0, 4)}`;
      await db.doc(`perfis/${alvo}`).update({ nome, nomeBusca: nome.toLowerCase(), lema: '' });
      // As cópias públicas do nome: o ranking da temporada e as chaves de torneio.
      const cap = db.doc(`temporadas/${temporadaDe(Date.now())}/capitaes/${alvo}`);
      if ((await cap.get()).exists) await cap.update({ nome });
      const ts = await db.collection('torneios').where('membros', 'array-contains', alvo).get();
      await Promise.all(ts.docs.map((x) => db.runTransaction(async (tx) => {
        const t = (await tx.get(x.ref)).data();
        if (t) tx.update(x.ref, { inscritos: t.inscritos.map((i) => (i.uid === alvo ? { ...i, nome } : i)) });
      })));
      const renomear = (lista) => lista.map((j) => (j.id === alvo ? { ...j, nome } : j));
      const abertas = await db.collection('partidas').where('membros', 'array-contains', alvo).get();
      await Promise.all(abertas.docs.filter((x) => x.data().status !== 'fim').map((x) => db.runTransaction(async (tx) => {
        const segredo = x.ref.collection('segredo').doc('estado');
        const [p, e] = [(await tx.get(x.ref)).data(), (await tx.get(segredo)).data()];
        if (!p) return;
        const v = p.visao && JSON.parse(p.visao);
        tx.update(x.ref, { assentos: renomear(p.assentos), ...(v ? { visao: JSON.stringify({ ...v, jogadores: renomear(v.jogadores) }) } : {}) });
        if (e?.json) { const est = JSON.parse(e.json); tx.update(segredo, { json: JSON.stringify({ ...est, jogadores: renomear(est.jogadores) }) }); }
      })));
      await db.collection('avisos').doc(`equipe_${Date.now()}_${alvo}`).set({ para: alvo, tipo: 'equipe', texto: `A equipe trocou seu nome de capitão. Motivo: ${motivo} Escolha outro no perfil.`, url: '/perfil', em: FieldValue.serverTimestamp() });
      await auditar('nome_trocado', { alvo, nome: antes, motivo });
      return { ok: true };
    }
    case 'situacao': {
      const situacao = ['ativa', 'suspensa', 'bloqueada'].includes(d.situacao) ? d.situacao : nega('Situação inválida.');
      if (situacao !== 'ativa' && !motivo) nega('Diga o motivo.');
      await podeMexer(alvo);
      const dias = Math.min(365, Math.max(1, Number(d.dias) || 7));
      // O motivo vai antes: se a segunda gravação falhar, não fica punição sem motivo.
      if (situacao === 'ativa') await refPunicao(db, alvo).delete();
      else await refPunicao(db, alvo).set({ motivo });
      await db.doc(`perfis/${alvo}`).update({
        situacao, situacaoMotivo: FieldValue.delete(),
        situacaoAte: situacao === 'suspensa' ? Date.now() + dias * 86400000 : null,
      });
      await auditar(`conta_${situacao}`, { alvo, nome: await nomeDe(alvo), motivo, ...(situacao === 'suspensa' ? { dias } : {}) });
      return { ok: true };
    }
    case 'partidas': {
      const s = await db.collection('partidas').orderBy('atualizadaEm', 'desc').limit(50).get();
      return {
        lista: s.docs.map((x) => {
          const { nome, status, modo, assentos, codigo, atualizadaEm } = x.data();
          return { id: x.id, nome, status, modo, codigo, pessoas: assentos.map((a) => a.nome), atualizadaEm: ms(atualizadaEm) };
        }),
      };
    }
    case 'apagarPartida':
      if (!motivo) nega('Diga o motivo.');
      if (!/^[\w-]{1,40}$/.test(d.id || '')) nega('Partida inválida.');
      { // o nome sai antes, para a auditoria dizer qual partida era
        const nome = (await db.doc(`partidas/${d.id}`).get()).data()?.nome || '';
        await apagar(db, d.id);
        await auditar('partida_apagada', { id: d.id, nome, motivo });
      }
      return { ok: true };
    case 'torneios': {
      const s = await db.collection('torneios').orderBy('criadoEm', 'desc').limit(50).get();
      return {
        lista: s.docs.map((x) => {
          const { nome, status, inscritos, vagas, codigo, atualizadoEm } = x.data();
          return { id: x.id, nome, status, codigo, vagas, pessoas: inscritos.map((a) => a.nome), atualizadaEm: ms(atualizadoEm) };
        }),
      };
    }
    case 'apagarTorneio':
      if (!motivo) nega('Diga o motivo.');
      if (!/^[\w-]{1,40}$/.test(d.id || '')) nega('Torneio inválido.');
      {
        const nome = (await db.doc(`torneios/${d.id}`).get()).data()?.nome || '';
        await apagarTorneio(db, d.id);
        await auditar('torneio_apagado', { id: d.id, nome, motivo });
      }
      return { ok: true };
    case 'denuncias': {
      // Abertas: a mais antiga primeiro, que é quem espera há mais tempo.
      const s = await db.collection('denuncias').where('aberta', '==', d.resolvidas !== true).orderBy('em', d.resolvidas === true ? 'desc' : 'asc').limit(100).get();
      const lista = s.docs.map((x) => ({ id: x.id, ...x.data(), em: ms(x.data().em) }));
      // alvoNome é o que o cliente escreveu; o nome de hoje vem do perfil.
      const alvos = [...new Set(lista.map((x) => x.alvo).filter(uidOk))];
      const perfis = alvos.length ? await db.getAll(...alvos.map((u) => db.doc(`perfis/${u}`))) : [];
      const nomes = new Map(perfis.map((x) => [x.id, x.data()?.nome]));
      return { lista: lista.map((x) => ({ ...x, nomeAtual: nomes.get(x.alvo) || 'Conta excluída' })) };
    }
    /** A conversa da mesa denunciada, para decidir com o que foi dito. */
    case 'conversa': {
      const s = await db.collection(`partidas/${idValido(d.id)}/recados`).orderBy('em', 'desc').limit(100).get();
      return { lista: s.docs.map((x) => ({ id: x.id, ...x.data(), em: ms(x.data().em) })).reverse() };
    }
    case 'apagarRecado': {
      if (!motivo) nega('Diga o motivo.');
      const ref = db.doc(`partidas/${idValido(d.id)}/recados/${idValido(d.recado)}`);
      const r = (await ref.get()).data() || nega('Esse recado já foi apagado.', 'not-found');
      await ref.delete();
      await auditar('recado_apagado', { alvo: r.uid, nome: r.nome, texto: r.texto, motivo });
      return { ok: true };
    }
    case 'resolverDenuncia': {
      if (!motivo) nega('Escreva o que foi decidido.');
      const ref = db.doc(`denuncias/${idValido(d.id)}`);
      const x = (await ref.get()).data() || nega('Essa denúncia não existe mais.', 'not-found');
      if (!x.aberta) nega('Outra pessoa da equipe já resolveu essa denúncia.');
      await ref.update({ aberta: false, resolvidaPor: auth.uid, nota: motivo });
      const revisao = x.porUid === x.alvo;
      // Quem denunciou fica sabendo que foi lido, sem a nota interna. Quem pediu revisão recebe a resposta.
      await db.doc(`avisos/denuncia_${d.id}_${x.porUid}`).set({
        para: x.porUid, tipo: 'denuncia', url: revisao ? '/perfil' : '/', em: FieldValue.serverTimestamp(),
        texto: revisao ? `Resposta da equipe ao seu pedido: ${motivo}` : `A equipe analisou sua denúncia sobre ${x.alvoNome}. Obrigado por avisar.`,
      });
      await auditar('denuncia_resolvida', { id: d.id, alvo: x.alvo, nome: uidOk(x.alvo) ? await nomeDe(x.alvo) : 'Conta excluída', motivo });
      return { ok: true };
    }
    case 'config': {
      const c = {
        manutencao: d.manutencao === true, convidados: d.convidados === true, aviso: String(d.aviso || '').trim().slice(0, 200),
        tempoTurno: Math.min(86400, Math.max(30, Math.round(Number(d.tempoTurno)) || 120)),
      };
      await db.doc('config/global').set(c, { merge: true });
      await auditar('config_alterada', c);
      return { ok: true };
    }
    /** Regras das próximas partidas. Sem `regras`, volta ao manual. Quem já está jogando termina com as que tinha. */
    case 'regras': {
      let regras = null;
      if (d.regras) { try { regras = lerRegras(d.regras); } catch (e) { nega(e.message, 'invalid-argument'); } }
      await db.doc('config/global').set({ regras }, { mergeFields: ['regras'] });
      await auditar('regras_alteradas', { regras, nota: mudancas(regras).join('. ') || 'Regras do manual' });
      return { ok: true };
    }
    case 'auditoria': {
      let q = db.collection('auditoria').orderBy('em', 'desc');
      if (Number.isFinite(d.antes)) q = q.where('em', '<', Timestamp.fromMillis(d.antes));
      const s = await q.limit(100).get();
      return { lista: s.docs.map((x) => ({ id: x.id, ...x.data(), em: ms(x.data().em) })) };
    }
    case 'admins': {
      const s = await db.collection('administradores').get();
      return { lista: s.docs.map((x) => ({ uid: x.id, email: x.data().email, ativo: x.data().ativo })), podeNomear: nivel === 'master' };
    }
    case 'nomear': {
      if (nivel !== 'master') nega('Só o admin master nomeia ou remove administradores.', 'permission-denied');
      const email = String(d.email || '').trim().toLowerCase();
      const conta = await contas.getUserByEmail(email).catch(() => nega('Ninguém entrou no jogo com esse e-mail ainda.', 'not-found'));
      if (!conta.emailVerified) nega('Essa pessoa ainda não confirmou o e-mail.');
      await db.doc(`administradores/${conta.uid}`).set({ email, ativo: true, porUid: auth.uid, em: FieldValue.serverTimestamp() });
      await auditar('admin_nomeado', { alvo: conta.uid, nome: conta.displayName || (await db.doc(`perfis/${conta.uid}`).get()).data()?.nome || email });
      return { ok: true };
    }
    /** Pelo uid, que é por onde o acesso vale: o e-mail da conta pode ter mudado desde a nomeação. */
    case 'remover': {
      if (nivel !== 'master') nega('Só o admin master nomeia ou remove administradores.', 'permission-denied');
      if (!motivo) nega('Diga o motivo.');
      const ref = db.doc(`administradores/${idValido(alvo)}`);
      const a = (await ref.get()).data() || nega('Essa pessoa não é administradora.', 'not-found');
      await ref.update({ ativo: false, porUid: auth.uid, em: FieldValue.serverTimestamp() });
      const nome = await nomeDe(alvo);
      await auditar('admin_removido', { alvo, nome: nome === 'Conta excluída' ? a.email || nome : nome, motivo });
      return { ok: true };
    }
    default: return nega('Operação desconhecida.', 'invalid-argument');
  }
}
