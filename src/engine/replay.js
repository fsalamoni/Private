/**
 * Replay: a partida guardada como uma fita de quadros. Cada quadro tem só o que
 * mudou na visão PÚBLICA, então a fita nunca carrega mão nem baralho, e não depende
 * da versão das regras para ser vista depois. Exceção: na Névoa a fita mostra a frota
 * inteira, e por isso o servidor só a libera quando a partida acaba (firestore.rules).
 */
import { visao } from './engine.js';

const FORA = ['diario', 'feitos']; // o diário entra só com as linhas novas

const aberta = (s) => visao(s.mapa === 'nevoa' ? { ...s, revelada: true } : s, null);

/** Diferença entre dois estados completos. Sem `antes`, é o quadro inicial inteiro. */
export function quadro(antes, depois) {
  const a = antes ? aberta(antes) : {};
  const b = aberta(depois);
  const q = {};
  for (const k of Object.keys(b)) {
    if (!FORA.includes(k) && (!antes || JSON.stringify(a[k]) !== JSON.stringify(b[k]))) q[k] = b[k];
  }
  q.diario = b.diario.filter((d) => d.seq > (antes?.seq || 0));
  return q;
}

/** Fita → lista de visões públicas, prontas para a Mesa. O que não mudou é compartilhado na memória. */
export function montarFita(quadros) {
  const out = [];
  for (const q of quadros) {
    const a = q.casas ? null : out.at(-1); // quadro inteiro (início ou emenda) recomeça do zero
    out.push({ ...a, ...q, diario: [...(a?.diario || []), ...q.diario].slice(-80) });
  }
  return out;
}
