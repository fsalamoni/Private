/**
 * O progresso que acompanha a conta: campanha, mapas desenhados, conquistas e diário contra a IA, e preferências.
 * O jogo sempre lê e grava no aparelho, então funciona sem conta e sem internet. Com conta, o que está aqui
 * se junta ao que está em perfis/{uid}/guardado/jogo, e os dois lados ficam iguais. Só a própria pessoa lê.
 */
import { useSyncExternalStore } from 'react';
import { ajustar, pessoais } from '../game/som.js';
import { aoMudar, diarioLocal, lembrado, lembrar, novoAparelho, todosOsMapas } from './aparelho.js';

// ---------------------------------------------------------------- juntar

const uniao = (a = {}, b = {}) => [...new Set([...Object.keys(a), ...Object.keys(b)])];

/**
 * Junta dois lados sem perder progresso. A ordem não importa, e repetir não muda nada. Campanha: o capítulo mais avançado.
 * Feitos: cada aparelho tem a sua conta, que só cresce. Mapas e preferências: vale a gravação mais nova.
 */
export function juntar(a, b) {
  const feitos = {};
  for (const ap of uniao(a.feitos, b.feitos)) {
    const [x, y] = [a.feitos?.[ap] || {}, b.feitos?.[ap] || {}];
    feitos[ap] = Object.fromEntries(uniao(x, y).map((k) => [k, Math.max(x[k] || 0, y[k] || 0)]));
  }
  const mapas = new Map();
  for (const m of [...(a.mapas || []), ...(b.mapas || [])]) if (!mapas.has(m.id) || m.em > mapas.get(m.id).em) mapas.set(m.id, m);
  const diario = new Map([...(a.diario || []), ...(b.diario || [])].map((p) => [p.id, p])); // partida terminada não muda
  return {
    campanha: Math.max(a.campanha || 0, b.campanha || 0),
    feitos,
    diario: [...diario.values()].sort((x, y) => y.em - x.em || (x.id < y.id ? -1 : 1)).slice(0, 50),
    // ponytail: teto de 200, contando os apagados; passar disso pede um documento por mapa
    mapas: [...mapas.values()].sort((x, y) => y.em - x.em).slice(0, 200).sort((x, y) => (x.criado || 0) - (y.criado || 0) || (x.id < y.id ? -1 : 1)),
    ajustes: (b.ajustes?.em ?? -1) > (a.ajustes?.em ?? -1) ? b.ajustes : a.ajustes || {},
  };
}

/** Texto igual para conteúdo igual, seja qual for a ordem dos campos. */
const impressao = (x) => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => (p < q ? -1 : 1))) : v));
export const iguais = (a, b) => impressao(a) === impressao(b);

// ---------------------------------------------------------------- aparelho

export const lerLocal = () => ({ campanha: lembrado('campanha:v1') || 0, feitos: lembrado('feitosPor') || {}, mapas: todosOsMapas(), diario: diarioLocal(), ajustes: pessoais() });

let versao = 0;
const telas = new Set();
/** A tela que mostra progresso chama isto para se redesenhar quando chega algo da conta. */
export const useGuardado = () => useSyncExternalStore((f) => { telas.add(f); return () => telas.delete(f); }, () => versao);

function gravarLocal(x) {
  const antes = lerLocal();
  if (iguais(antes, x)) return;
  lembrar('campanha:v1', x.campanha); lembrar('feitosPor', x.feitos); lembrar('mapas:v1', x.mapas); lembrar('diario', x.diario || []);
  if (!iguais(antes.ajustes, x.ajustes)) ajustar({ ...x.ajustes });
  versao += 1;
  telas.forEach((f) => f());
}

/** Quem entra leva o que foi jogado sem conta. Se o aparelho já era de outra conta, o progresso dela sai de cena e espera por ela. */
export function adotarDono(uid) {
  const dono = lembrado('dono');
  if (dono === uid) return;
  if (dono) {
    lembrar(`guardado-${dono}`, lerLocal());
    novoAparelho();
    const espera = lembrado(`guardado-${uid}`);
    gravarLocal({ campanha: 0, feitos: {}, mapas: [], diario: [], ...espera, ajustes: espera?.ajustes || { ...pessoais(), em: 0 } });
  }
  lembrar('dono', uid);
}

// ---------------------------------------------------------------- conta

let conta = null;
let fila = Promise.resolve();
let relogio = 0;

async function juntarComConta() {
  if (!conta) return;
  const { fb: { F, db }, uid } = conta;
  const ref = F.doc(db, 'perfis', uid, 'guardado', 'jogo');
  let junto;
  await F.runTransaction(db, async (t) => {
    const la = (await t.get(ref)).data();
    junto = juntar(la || {}, lerLocal());
    if (!la || !iguais(la, junto)) t.set(ref, junto);
  });
  if (conta?.uid === uid) gravarLocal(juntar(junto, lerLocal())); // o que mudou aqui durante a viagem não se perde
}
/** Uma de cada vez. Rejeita se a conta não respondeu; o aparelho continua com tudo e tenta de novo depois. */
export const sincronizar = () => { const vez = fila.then(juntarComConta); fila = vez.catch(() => {}); return vez; };

/** Liga a conta ao progresso deste aparelho. Devolve como desligar. */
export function ligarGuardado(fb, uid) {
  adotarDono(uid);
  conta = { fb, uid };
  const tentar = () => sincronizar().catch(() => {});
  const logo = () => { clearTimeout(relogio); relogio = setTimeout(tentar, 1500); };
  const voltou = () => { if (document.visibilityState === 'visible') logo(); };
  const soltar = aoMudar(logo);
  window.addEventListener('online', logo);
  document.addEventListener('visibilitychange', voltou);
  tentar();
  return () => {
    conta = null;
    clearTimeout(relogio); soltar();
    window.removeEventListener('online', logo);
    document.removeEventListener('visibilitychange', voltou);
  };
}
