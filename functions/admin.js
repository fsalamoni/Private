/**
 * Painel do admin. Tudo passa por aqui e tudo o que muda algo vai para a auditoria.
 * Dois níveis: 'master' (o dono, pelo e-mail verificado em DONO_EMAIL) e 'admin'
 * (documento administradores/{uid} ativo). Só o master nomeia e remove admins.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { apagar } from './partidas.js';
import { apagarTorneio } from './torneios.js';

const nega = (msg, codigo = 'failed-precondition') => { throw new HttpsError(codigo, msg); };
const ms = (t) => t?.toMillis?.() ?? null;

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

  switch (d.op) {
    case 'resumo': {
      const conta = async (q) => (await q.count().get()).data().count;
      const p = db.collection('partidas');
      const [pessoas, salas, jogando, terminadas, denuncias] = await Promise.all([
        conta(db.collection('perfis')), conta(p.where('status', '==', 'sala')), conta(p.where('status', '==', 'jogando')),
        conta(p.where('status', '==', 'fim')), conta(db.collection('denuncias').where('aberta', '==', true)),
      ]);
      return { pessoas, salas, jogando, terminadas, denuncias, nivel };
    }
    case 'pessoas': {
      const busca = String(d.busca || '').trim().toLowerCase();
      let q = db.collection('perfis').orderBy('nomeBusca');
      if (busca) q = q.startAt(busca).endAt(`${busca}\uf8ff`);
      const s = await q.limit(50).get();
      return { lista: s.docs.map((x) => ({ uid: x.id, ...x.data(), criadoEm: ms(x.data().criadoEm) })) };
    }
    case 'situacao': {
      const situacao = ['ativa', 'suspensa', 'bloqueada'].includes(d.situacao) ? d.situacao : nega('Situação inválida.');
      if (situacao !== 'ativa' && !motivo) nega('Diga o motivo.');
      if (alvo === auth.uid) nega('Você não pode mudar a própria conta.');
      const conta = await contas.getUser(alvo).catch(() => nega('Conta não encontrada.', 'not-found'));
      const alvoNivel = await nivelAdmin(db, { uid: alvo, token: { email: conta.email, email_verified: conta.emailVerified } }, donoEmail);
      if (alvoNivel === 'master' || (alvoNivel && nivel !== 'master')) nega('Você não pode mudar a conta de um administrador.', 'permission-denied');
      const dias = Math.min(365, Math.max(1, Number(d.dias) || 7));
      await db.doc(`perfis/${alvo}`).update({
        situacao, situacaoMotivo: situacao === 'ativa' ? null : motivo,
        situacaoAte: situacao === 'suspensa' ? Date.now() + dias * 86400000 : null,
      });
      await auditar(`conta_${situacao}`, { alvo, motivo, ...(situacao === 'suspensa' ? { dias } : {}) });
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
      await apagar(db, d.id);
      await auditar('partida_apagada', { id: d.id, motivo });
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
      await apagarTorneio(db, d.id);
      await auditar('torneio_apagado', { id: d.id, motivo });
      return { ok: true };
    case 'denuncias': {
      const s = await db.collection('denuncias').where('aberta', '==', true).limit(50).get();
      return { lista: s.docs.map((x) => ({ id: x.id, ...x.data(), em: ms(x.data().em) })) };
    }
    case 'resolverDenuncia':
      await db.collection('denuncias').doc(String(d.id)).update({ aberta: false, resolvidaPor: auth.uid, nota: motivo });
      await auditar('denuncia_resolvida', { id: d.id, nota: motivo });
      return { ok: true };
    case 'config': {
      const c = {
        manutencao: d.manutencao === true, aviso: String(d.aviso || '').trim().slice(0, 200),
        tempoTurno: Math.min(86400, Math.max(30, Math.round(Number(d.tempoTurno)) || 120)),
      };
      await db.doc('config/global').set(c, { merge: true });
      await auditar('config_alterada', c);
      return { ok: true };
    }
    case 'auditoria': {
      const s = await db.collection('auditoria').orderBy('em', 'desc').limit(100).get();
      return { lista: s.docs.map((x) => ({ id: x.id, ...x.data(), em: ms(x.data().em) })) };
    }
    case 'admins': {
      const s = await db.collection('administradores').get();
      return { lista: s.docs.map((x) => ({ uid: x.id, email: x.data().email, ativo: x.data().ativo })), podeNomear: nivel === 'master' };
    }
    case 'nomear':
    case 'remover': {
      if (nivel !== 'master') nega('Só o admin master nomeia ou remove administradores.', 'permission-denied');
      const email = String(d.email || '').trim().toLowerCase();
      const conta = await contas.getUserByEmail(email).catch(() => nega('Ninguém entrou no jogo com esse e-mail ainda.', 'not-found'));
      if (d.op === 'nomear' && !conta.emailVerified) nega('Essa pessoa ainda não confirmou o e-mail.');
      await db.doc(`administradores/${conta.uid}`).set({ email, ativo: d.op === 'nomear', porUid: auth.uid, em: FieldValue.serverTimestamp() });
      await auditar(d.op === 'nomear' ? 'admin_nomeado' : 'admin_removido', { alvo: conta.uid });
      return { ok: true };
    }
    default: return nega('Operação desconhecida.', 'invalid-argument');
  }
}
