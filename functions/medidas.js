/**
 * Os números do jogo: só somas por dia em medidas/{AAAA-MM-DD}, sem nome, conta, aparelho nem endereço.
 * Cada aparelho sabe sozinho há quantos dias chegou e manda só "voltei no dia 7", então ninguém é seguido.
 */
import { FieldPath, FieldValue } from 'firebase-admin/firestore';

const DIA = 86400000;
export const diaDe = (ms = Date.now()) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const DO_APARELHO = ['novo', 'estreou', 'partida', 'fim', 'link', 'chamou', 'volta1', 'volta7', 'volta30'];

/** `quem` grava: a transação da partida ou null para gravar direto. */
export const somar = (quem, db, soma) => {
  const ref = db.doc(`medidas/${diaDe()}`);
  const dados = Object.fromEntries(Object.entries(soma).map(([k, n]) => [k, FieldValue.increment(n)]));
  return quem ? quem.set(ref, dados, { merge: true }) : ref.set(dados, { merge: true });
};

/** O que o aparelho contou desde a última vez. Vem de fora e sem conta: só nomes conhecidos e números pequenos entram. */
export async function medir(db, d) {
  // ponytail: quem insistir consegue inflar a soma; se acontecer, ligar o App Check
  const soma = Object.fromEntries(DO_APARELHO.filter((k) => Number.isInteger(d?.[k]) && d[k] > 0).map((k) => [k, Math.min(d[k], 20)]));
  if (Object.keys(soma).length) await somar(null, db, soma);
  return { ok: true };
}

/** Os seis números dos últimos 30 dias, cada um como "tantos de tantos". */
export function resumir(porDia, agora = Date.now()) {
  const total = (campo, atraso = 0) => Array.from({ length: 30 }, (_, i) => porDia[diaDe(agora - (i + atraso) * DIA)]?.[campo] || 0).reduce((a, b) => a + b, 0);
  const t = (campo, de, atraso) => ({ n: total(campo), de: total(de, atraso) });
  return {
    estreia: t('estreou', 'novo'),
    fim: { n: total('fim') + total('fimOnline'), de: total('partida') + total('partidaOnline') },
    link: t('link', 'novo'),
    chamou: t('chamou', 'link'),
    // Quem voltou hoje no 7º dia chegou há 7 dias: a comparação é com quem chegou naquela época.
    volta1: t('volta1', 'novo', 1), volta7: t('volta7', 'novo', 7), volta30: t('volta30', 'novo', 30),
    jogadas: { n: total('jogadasOnline'), de: total('fimOnline') },
  };
}

export async function medidas(db, agora = Date.now()) {
  const s = await db.collection('medidas').where(FieldPath.documentId(), '>=', diaDe(agora - 61 * DIA)).get();
  return resumir(Object.fromEntries(s.docs.map((x) => [x.id, x.data()])), agora);
}
