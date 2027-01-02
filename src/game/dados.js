/**
 * Física dos dados que rolam no mapa, sem desenho. Quem sorteia o número é o motor de regras:
 * aqui o lance é calculado inteiro antes de aparecer, vê-se em que face ele para e o dado entra
 * girado de modo que essa face seja o número sorteado. Nenhum empurrão no meio do caminho.
 * Medidas: lado do dado = 1, chão em y = 0, lance correndo no sentido de +x.
 * O jeito do lance (arremesso para o centro, giro forte, face lida pela que aponta para cima e
 * som conforme a força da batida) segue os roladores OmniDice e Dice Roller, do Flavio.
 */
import { BANDEIRAS, DADOS } from '../engine/premios.js';
import { semCena, useAjustes } from './som.js';

/** O que o dado está fazendo. O visual é de quem joga, então a função aparece na cor e no desenho (24×24) da plaquinha e do aro. */
export const PAPEIS = {
  navegar: { nome: 'navegação', pele: 'perola', cor: '#f2b632', d: BANDEIRAS.ancora.d },
  atacar: { nome: 'ataque', pele: 'sangue', cor: '#ff5a48', d: BANDEIRAS.sabres.d },
  defender: { nome: 'defesa', pele: 'obsidiana', cor: '#5db8f5', d: 'M12 1.500L21.500 5v6.500c0 5.500-4 9.300-9.500 11-5.500-1.700-9.500-5.500-9.500-11V5z' },
  sorte: { nome: 'sorte', pele: 'ouro', cor: '#f2b632', d: 'M12 1.500l3.200 6.900 7.300.9-5.400 5.100 1.400 7.400L12 18.200l-6.500 3.600 1.400-7.400L1.500 9.300l7.300-.9z' },
};
/** Visual do dado de `id` nesta função: o que a pessoa escolheu ou, sem escolha, o da função. */
export const peleDe = (s, id, papel) => { const v = s.jogadores.find((j) => j.id === id)?.visual?.dado; return Object.hasOwn(DADOS, v || '') ? v : PAPEIS[papel].pele; };
export const fotoDado = (id) => `${globalThis.VIDEOS ? '' : '/'}dados/${id}.webp`; // a demonstração leva a pasta ao lado dela

/** A Cena3D liga quando consegue desenhar; sem ela o dado aparece no cartão, como antes. */
export const mapa = { pronto: false };
/** O dado deste momento rola no mapa (e o cartão não o repete)? */
export function useDadosNoMapa() {
  const gosto = useAjustes();
  return Boolean(gosto.tresD && gosto.dados && !semCena() && mapa.pronto);
}

/** Lado do cubo onde fica cada número; lados opostos somam 7. */
export const FACE = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [1, 0, 0], 5: [-1, 0, 0], 3: [0, 1, 0], 4: [0, -1, 0] };

const G = 42; // gravidade, em lados por segundo²
const H = 1 / 240; // passo da simulação
const QUADRO = 4; // guarda um a cada 4 passos: 60 por segundo
const INERCIA = 1 / 6; // cubo de massa 1: igual em todos os eixos
const CANTOS = [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].flatMap((y) => [-0.5, 0.5].map((z) => [x, y, z])));

const soma = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const ponto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vetor = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unir = (a, b) => { // produto de quatérnios [x, y, z, w]
  const v = soma(soma(vetor(a, b), b, a[3]), a, b[3]);
  return [...v, a[3] * b[3] - ponto(a, b)];
};
const normal = (q) => { const n = Math.hypot(...q); return q.map((x) => x / n); };
/** Gira o vetor `v` pelo quatérnio `q`. */
export const girar = (q, v) => { const t = vetor(q, v).map((x) => x * 2); return soma(soma(v, t, q[3]), vetor(q, t)); };
/** Menor giro que leva o eixo `a` ao eixo `b`. */
function levar(a, b) {
  const d = ponto(a, b);
  if (d < -0.9999) return [...normal(vetor(a, Math.abs(a[1]) > 0.5 ? [1, 0, 0] : [0, 1, 0])), 0]; // meia-volta
  return normal([...vetor(a, b), 1 + d]);
}
/** Número da face que aponta para cima e quanto falta para ela ficar deitada (1 = plana). */
export function faceDeCima(q) {
  return Object.entries(FACE).map(([n, f]) => [Number(n), girar(q, f)[1]]).reduce((a, b) => (b[1] > a[1] ? b : a));
}

/** Batida de uma quina no chão: devolve a velocidade de chegada (0 se não bateu). */
function bater(d, r) {
  const v = soma(d.v, vetor(d.w, r));
  if (v[1] >= 0) return 0;
  const empurrar = (j) => { d.v = soma(d.v, j); d.w = soma(d.w, vetor(r, j), 1 / INERCIA); };
  const massa = (n) => 1 + ponto(vetor(r, n), vetor(r, n)) / INERCIA;
  const jn = (-v[1] * (v[1] < -1.5 ? 1.42 : 1)) / massa([0, 1, 0]);
  empurrar([0, jn, 0]);
  const desliza = Math.hypot(v[0], v[2]);
  if (desliza > 1e-4) { // atrito: freia o escorregão e é o que faz o dado rolar
    const t = [-v[0] / desliza, 0, -v[2] / desliza];
    const jt = Math.min(desliza / massa(t), 0.45 * jn);
    empurrar(t.map((x) => x * jt));
  }
  return -v[1];
}

function simular(quantos, rand) {
  const entre = (a, b) => a + rand() * (b - a);
  const vao = quantos > 2 ? 1.45 : 1.9; // muitos dados entram em zigue-zague, para caberem na tela
  const dados = Array.from({ length: quantos }, (_, i) => ({
    p: [quantos > 2 ? -(i % 2) * 1.5 : 0, entre(2.2, 3), (i - (quantos - 1) / 2) * vao],
    v: [entre(6.5, 8.5), entre(-1, 2), (quantos > 2 ? entre(-0.3, 0.3) : entre(-0.7, 0.7) - (i - (quantos - 1) / 2) * 0.6)],
    q: normal([entre(-1, 1), entre(-1, 1), entre(-1, 1), entre(-1, 1)]),
    w: [entre(-6, 6), entre(-7, 7), entre(-17, -9)], // giro para a frente, no sentido do lance
    passos: [], batidas: [], fim: 0,
  }));
  for (let n = 0; n < 4 / H; n += 1) {
    dados.forEach((d) => {
      if (n % QUADRO === 0) d.passos.push({ p: d.p, q: d.q });
      d.v = soma(d.v, [0, -G * H, 0]);
      d.p = soma(d.p, d.v, H);
      d.q = normal(soma4(d.q, unir([...d.w, 0], d.q), H / 2));
      let fundo = 0; let forca = 0;
      CANTOS.forEach((c) => {
        const r = girar(d.q, c);
        const y = d.p[1] + r[1];
        if (y > 0) return;
        fundo = Math.min(fundo, y);
        forca = Math.max(forca, bater(d, r));
      });
      if (fundo < 0) { d.p = soma(d.p, [0, -fundo * 0.6, 0]); d.w = d.w.map((x) => x * 0.994); d.v = [d.v[0] * 0.996, d.v[1], d.v[2] * 0.996]; }
      if (forca > 1.8 && !(n * H - d.batidas.at(-1)?.t < 0.06)) d.batidas.push({ t: n * H, forca: Math.min(1, forca / 11) });
      const quieto = d.p[1] < 0.53 && Math.hypot(...d.v) < 0.7 && Math.hypot(...d.w) < 1.2 && faceDeCima(d.q)[1] > 0.99;
      d.fim = quieto ? d.fim || n * H : 0;
    });
    // um dado esbarra no outro: bolas de raio 0,65 bastam para nenhum atravessar o vizinho
    for (let i = 0; i < quantos; i += 1) for (let k = i + 1; k < quantos; k += 1) {
      const [a, b] = [dados[i], dados[k]];
      const ab = soma(b.p, a.p, -1); const longe = Math.hypot(...ab);
      const eixo = ab.map((x) => x / longe); const chega = ponto(soma(a.v, b.v, -1), eixo);
      if (longe < 1.3 && chega > 0) { a.v = soma(a.v, eixo, -chega * 0.75); b.v = soma(b.v, eixo, chega * 0.75); a.fim = 0; b.fim = 0; }
    }
    if (dados.every((d) => d.fim && n * H - d.fim > 0.04)) break;
  }
  return dados;
}
const soma4 = (a, b, k) => a.map((x, i) => x + b[i] * k);

/**
 * Lance pronto para os números sorteados: para cada dado, `passos` (60 por segundo, com posição e giro),
 * `batidas` no chão (instante e força), `fim` (segundos até parar) e o número que ficou em cima.
 * O ponto de parada do conjunto é a origem.
 */
export function lancar(numeros, rand = Math.random) {
  let dados;
  let melhor = Infinity;
  // alguns lances param de quina ou demoram: fica o primeiro de bom tamanho, ou o mais curto de doze
  for (let i = 0; i < (numeros.length > 6 ? 5 : 12) && melhor > 1.25; i += 1) {
    const x = simular(numeros.length, rand);
    const dura = Math.max(...x.map((d) => d.fim || 9));
    const vaos = x.flatMap((a, k) => x.slice(k + 1).map((b) => Math.hypot(...soma(a.p, b.p, -1))));
    const ruim = vaos.length ? Math.max(0, 1.35 - Math.min(...vaos), Math.max(...vaos) - Math.max(3, x.length * 1.5)) * 4 : 0; // parados lado a lado: sem encostar e sem um fugir da tela
    if (dura + ruim < melhor || !dados) { melhor = dura + ruim; dados = x; }
  }
  const meio = dados.reduce((m, d) => soma(m, d.p, 1 / dados.length), [0, 0, 0]);
  return dados.map((d, i) => {
    const ultimo = d.passos.at(-1);
    // assenta a face de cima bem plana, misturada nos últimos quadros para não haver tranco
    const face = FACE[faceDeCima(ultimo.q)[0]];
    const planar = levar(girar(ultimo.q, face), [0, 1, 0]);
    const troca = levar(FACE[numeros[i]], face); // o número sorteado entra no lugar da face que vai parar em cima
    const N = d.passos.length;
    const passos = d.passos.map(({ p, q }, k) => {
      const m = Math.max(0, 1 - (N - 1 - k) / 8);
      const giro = unir(normal([...planar.slice(0, 3).map((x) => x * m), 1 - m + planar[3] * m]), q);
      return { p: [p[0] - meio[0], p[1] + (0.5 - p[1]) * m, p[2] - meio[2]], q: normal(unir(giro, troca)) };
    });
    return { numero: numeros[i], passos, batidas: d.batidas, fim: (N - 1) / 60 };
  });
}
