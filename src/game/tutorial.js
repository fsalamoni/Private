/**
 * Tutorial: uma partida de verdade, no motor de verdade, com mapa, mão e dados
 * arrumados para que cada lição aconteça. Aqui fica só a cena e o roteiro; a tela
 * está em pages/Tutorial.jsx.
 */
import {
  alcance, alvosDe, aplicar, caminho, coord, naviosDe, novaPartida, quemDecide, visao,
} from '../engine/engine.js';
import { decidir } from '../engine/ai.js';

export const EU = 'voce';
const RIVAL = 'zefa';
export const configTutorial = (eu) => ({
  modo: 'livre', meta: 10,
  jogadores: [{ nome: 'Você', avatar: 0, cor: 'carmim', ...eu, id: EU, ia: false }, { id: RIVAL, nome: 'Zefa Navalha', avatar: ((eu?.avatar || 0) + 1) % 16, cor: 'jade', ia: true, nivel: 1 }],
});

/** Sorteio repetível: o mapa do tutorial é sempre o mesmo. */
function semente(a) {
  let x = a;
  return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; };
}
/** Dados combinados primeiro, sorteio depois. */
const dados = (...f) => { const resto = semente(5); return () => (f.length ? (f.shift() - 0.5) / 6 : resto()); };

const MAO = { madeira: 0, ferro: 2, rum: 1, ouro: 6 };

/** Zefa já escolheu a ilha dela; falta você. */
export function cenaInicial(eu) {
  const rand = semente(11);
  let s = novaPartida(configTutorial(eu), rand, 0);
  s.ordemEscolha = [RIVAL, EU];
  s = aplicar(s, RIVAL, decidir(visao(s, RIVAL), RIVAL, rand), { rand, agora: 0 });
  return s;
}

/** Depois da escolha: a mão da lição, um X a dois passos e a Tempestade longe do caminho. */
function prepararLicao(s) {
  const navio = naviosDe(s, EU)[0];
  const mar = alcance({ ...s, tempestade: null }, navio.casa);
  const destino = s.ilhas.filter((i) => i.tipo === 'recurso' && !i.dono)
    .flatMap((i) => i.portos.filter((p) => mar.has(p)).map((p) => ({ ilha: i.id, porto: p, rota: caminho(mar, p) })))
    .filter((d) => d.rota.length >= 3 && d.rota.length <= 9)
    .sort((a, b) => a.rota.length - b.rota.length)[0];
  if (!destino) return null;
  const x = destino.rota[1];
  const rota = [navio.casa, ...destino.rota];
  const passos = (a, b) => Math.abs(Math.floor(a / s.colunas) - Math.floor(b / s.colunas)) + Math.abs((a % s.colunas) - (b % s.colunas));
  const folga = (c) => Math.min(...rota.map((r) => passos(c, r)));
  const longe = s.casas.reduce((m, _, c) => (folga(c) > folga(m) ? c : m), 0);
  const eu = s.jogadores.find((j) => j.id === EU);
  for (const r of Object.keys(MAO)) { s.banco[r] += eu.mao[r] - MAO[r]; eu.mao[r] = MAO[r]; }
  s.tempestade = longe;
  s.xs = [x, ...s.xs.slice(1).map((c) => (rota.includes(c) ? longe : c))];
  s.tesouros = ['vento', ...s.tesouros.toSpliced(s.tesouros.indexOf('vento'), 1)];
  s.licao = { x, ilha: destino.ilha, porto: destino.porto };
  return s;
}

const meuNavio = (s) => naviosDe(s, EU)[0];
const onde = (s, casa) => coord(s, casa);

/**
 * Passos. `permite`: ações aceitas (sem ele, só lê e segue pelo botão). `pronto`: quando avança.
 * `brilho`: parte da mesa em destaque. `guia`: casa do mapa em destaque.
 */
export const PASSOS = [
  { id: 'ola', titulo: 'Bem-vindo a bordo', texto: () => 'Vence quem chegar primeiro a 10 pontos. Cada navio seu vale 1, cada ilha vale 1 e cada Ponto de Saque vale 1. Esta é uma partida de verdade, mais curta, contra a Zefa.', botao: 'Vamos lá' },
  { id: 'ilha', titulo: 'Escolha sua primeira ilha', texto: () => 'Toque em uma ilha com 1 caveira e confirme no botão. Ela rende uma carta por turno, e seu navio nasce no porto, a casa com a âncora.', brilho: 'acao', permite: ['escolherIlha'], pronto: (s) => s.fase !== 'escolha' },
  { id: 'cartas', titulo: 'Estas são suas cartas', texto: () => 'Madeira, Ferro, Rum e Ouro pagam navios, canhões e tudo mais. Só você vê a sua mão. Os rivais veem apenas quantas cartas você tem.', brilho: 'mao', botao: 'Entendi' },
  { id: 'dado', titulo: 'Role o dado', texto: () => 'O número é quantas casas sua frota anda no turno. Se sair 1, a Tempestade muda de lugar.', brilho: 'acao', permite: ['rolar'], pronto: (s) => s.fase === 'livre' },
  { id: 'navegar', titulo: 'Navegue até o X', texto: (s) => `Os pontos claros são as casas que você alcança. Toque na casa ${onde(s, s.licao.x)}, a do X vermelho.`, guia: (s) => s.licao.x, permite: ['mover'], pronto: (s) => meuNavio(s).casa === s.licao.x },
  { id: 'cavar', titulo: 'Cave o tesouro', texto: () => 'Você está em cima do X. Toque em "Cavar o tesouro". Pode sair coisa boa ou ruim; desta vez, confie.', brilho: 'agora', permite: ['cavar'], pronto: (s) => s.diario.some((d) => d.tipo === 'tesouro' && d.quem === EU) },
  { id: 'rumo', titulo: 'Aproveite o vento', texto: (s) => `Você ganhou 3 movimentos. Siga até ${onde(s, s.licao.porto)}, o porto de ${s.ilhas[s.licao.ilha].nome}.`, guia: (s) => s.licao.porto, permite: ['mover'], pronto: (s) => alvosDe(s, meuNavio(s)).some((a) => a.ilha === s.licao.ilha) },
  { id: 'atacar', titulo: 'Ataque a ilha', texto: (s) => `Cada lado rola um dado. Você soma seus canhões e a ilha soma as caveiras, que aqui são ${s.ilhas[s.licao.ilha].caveiras}. Empate é seu.`, brilho: 'agora', permite: ['atacar'], pronto: (s) => s.ilhas[s.licao.ilha].dono === EU },
  { id: 'canhao', titulo: 'Arme seu navio', texto: () => 'A ilha é sua. Agora compre um Canhão: ele soma 1 em todo ataque e em toda defesa. O mastro dá 1 movimento a mais por turno.', brilho: 'canhao', permite: ['construir'], so: (a) => a.item === 'canhao', pronto: (s) => meuNavio(s).canhoes > 0 },
  { id: 'enterrar', titulo: 'Enterre o ouro', texto: () => 'Cinco Ouros enterrados viram 1 Ponto de Saque, que ninguém tira de você. Toque em "Enterrar".', brilho: 'enterrar', permite: ['enterrar'], pronto: (s) => s.jogadores.find((j) => j.id === EU).saque > 0 },
  { id: 'passar', titulo: 'Encerre o turno', texto: () => 'Você já tem 4 pontos: um navio, duas ilhas e um saque. Passe a vez e veja a Zefa jogar.', brilho: 'acao', permite: ['passar'], pronto: (s) => s.turno.jogador === RIVAL },
  { id: 'rival', titulo: 'Vez da Zefa', texto: () => 'Se ela fizer uma proposta ou atacar você, uma janela pergunta o que fazer. Responda como quiser.', permite: ['responder'], pronto: (s) => quemDecide(s) === EU && s.turno.jogador === EU },
  { id: 'fim', titulo: 'Você já sabe navegar', texto: () => 'Falta pouco: cruzar a borda da Tempestade custa 2 cartas, e ilhas dentro dela não rendem. Perto de um rival aparece "Negociar": troca aceita vale paz até o fim do turno.' },
];

/** Aplica a jogada da pessoa, ou explica por que esta lição pede outra coisa. */
export function jogarLicao(s, passo, acao) {
  const p = PASSOS[passo];
  if (!p.permite?.includes(acao.tipo) || (p.so && !p.so(acao))) throw new Error(p.botao ? `Leia a lição e toque em "${p.botao}".` : `Agora a lição é outra: ${p.titulo.toLowerCase()}.`);
  if (acao.tipo === 'mover' && acao.caminho.at(-1) !== p.guia(s)) throw new Error(`Nesta lição, vá até a casa ${onde(s, p.guia(s))}.`);
  const rand = { rolar: dados(6), atacar: dados(6, 1) }[acao.tipo] || dados();
  const n = aplicar(s, EU, acao, { rand, agora: 0 });
  if (acao.tipo === 'escolherIlha') return prepararLicao(n) || (() => { throw new Error('Desta ilha a lição fica longe. Escolha outra com 1 caveira.'); })();
  return n;
}

export function jogarRival(s) {
  const a = decidir(visao(s, RIVAL), RIVAL, dados());
  return aplicar(s, RIVAL, a.tipo === 'mover' ? { ...a, caminho: a.caminho.slice(0, 1) } : a, { rand: Math.random, agora: 0 });
}

export const vezDoRival = (s) => quemDecide(s) === RIVAL;
