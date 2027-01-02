/**
 * Textos, limites e conferência dos modos de vitória, das regiões e das frotas. Criação nossa; o manual só tem a vitória por pontos.
 * Só dados: quem joga com eles são `vitoria.js`, `regioes.js` e `frotas.js`. Ausentes no estado, vale o jogo do manual.
 */

// ---------------------------------------------------------------- vitória: { modo, parte, ilhas, rodadas, regioes, cargas, limite }

/** `resumo` aparece na escolha; `unidade` é o que se conta; `icone` é o desenho do placar; `usa` diz quais números o modo lê. */
export const VITORIAS = {
  pontos: { nome: 'Pontos', unidade: ['ponto', 'pontos'], icone: 'saque', resumo: 'O jogo do manual: vence quem chegar primeiro aos pontos da partida.', usa: [] },
  ilhas: { nome: 'Conquista de ilhas', unidade: ['ilha', 'ilhas'], icone: 'ilha', resumo: 'Vence na hora quem tiver o número combinado de ilhas.', usa: ['ilhas', 'limite'] },
  coroa: { nome: 'Ilha da Coroa', unidade: ['rodada', 'rodadas'], icone: 'ilha', resumo: 'Uma ilha marcada no mapa. Vence quem a conquistar e segurar por algumas rodadas.', usa: ['rodadas', 'limite'] },
  dominacao: { nome: 'Dominação total', unidade: ['ilha', 'ilhas'], icone: 'ilha', resumo: 'Vence quem dominar as ilhas do mapa. Quem ficar sem navio e sem ilha sai da partida.', usa: ['parte', 'limite'] },
  eliminacao: { nome: 'Eliminação', unidade: ['rival', 'rivais'], icone: 'navio', resumo: 'Quem ficar sem navio e sem ilha sai da partida. Vence o último no mar.', usa: ['limite'] },
  regioes: { nome: 'Senhor das regiões', unidade: ['região', 'regiões'], icone: 'ilha', resumo: 'Vence quem dominar regiões inteiras ao mesmo tempo. O mapa vem dividido em regiões.', usa: ['regioes', 'limite'] },
  tesouro: { nome: 'Galeão do tesouro', unidade: ['carga', 'cargas'], icone: 'ouro', resumo: 'Um galeão espanhol carregado cruza o mapa. Vence quem tomar a carga e levá-la a um porto próprio. Rival que vencer o navio no caminho fica com ela.', usa: ['cargas', 'limite'] },
};

/** Números que o admin ajusta: [mínimo, máximo, nome, explicação]. */
export const NUMEROS_VITORIA = {
  ilhas: [3, 20, 'Ilhas para vencer', 'Se o mapa tiver menos ilhas que isso, valem todas.'],
  rodadas: [1, 10, 'Rodadas segurando a ilha', 'Conta no começo de cada vez de quem a tem. Perdeu a ilha, a conta zera.'],
  parte: [40, 100, 'Parte das ilhas (%)', '100 exige todas as ilhas de recursos do mapa. Entre 60 e 70 a partida acaba mais cedo.'],
  regioes: [1, 4, 'Regiões para vencer', 'Região completa é a que tem todas as ilhas com a mesma bandeira. Com 2 ou mais, a partida fica bem longa.'],
  cargas: [1, 5, 'Cargas para vencer', 'Cada carga entregue conta 1. Outro galeão aparece depois.'],
  limite: [10, 80, 'Limite de rodadas', 'Se ninguém cumprir o objetivo até aqui, vence quem estiver mais perto dele. No empate, quem tiver mais pontos.'],
};
/** Medidos com `scripts/duelo-modos.mjs`: partidas que acabam pelo objetivo na grande maioria das vezes. */
export const VITORIA_PADRAO = { modo: 'pontos', ilhas: 6, rodadas: 5, parte: 100, regioes: 1, cargas: 2, limite: 40 };

const inteiro = (n, min, max, nome) => {
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${nome}: escolha um número de ${min} a ${max}.`);
  return n;
};

/** Confere o que vem do painel e completa com o padrão. Lança a frase que a pessoa lê. */
export function lerVitoria(v) {
  const r = { ...VITORIA_PADRAO };
  if (v?.modo != null) {
    if (typeof v.modo !== 'string' || !Object.hasOwn(VITORIAS, v.modo)) throw new Error('Modo de vitória desconhecido.');
    r.modo = v.modo;
  }
  for (const [k, [min, max, nome]] of Object.entries(NUMEROS_VITORIA)) if (v?.[k] != null) r[k] = inteiro(v[k], min, max, nome);
  return r;
}
export const modoVitoria = (s) => s.regras?.vitoria?.modo ?? 'pontos';

// ---------------------------------------------------------------- regiões: { modo, bonus }

export const MODOS_REGIAO = {
  nao: { nome: 'Cartas sorteadas', resumo: 'O jogo do manual: cada ilha rende 1 carta sorteada.' },
  ilhas: { nome: 'Recurso por ilha', resumo: 'Cada ilha rende sempre o mesmo recurso. Quem não tem a ilha certa negocia, usa o banco ou conquista.' },
  regioes: { nome: 'Regiões', resumo: 'O mapa se divide em regiões, cada uma com um recurso. Quem domina uma região inteira recebe cartas a mais.' },
};
export const REGIOES_PADRAO = { modo: 'nao', bonus: 1 };
export const MAX_BONUS = 3;

export function lerRegioes(v) {
  const r = { ...REGIOES_PADRAO };
  if (v?.modo != null) {
    if (typeof v.modo !== 'string' || !Object.hasOwn(MODOS_REGIAO, v.modo)) throw new Error('Divisão do mapa desconhecida.');
    r.modo = v.modo;
  }
  if (v?.bonus != null) r.bonus = inteiro(v.bonus, 0, MAX_BONUS, 'Cartas da região completa');
  return r;
}

// ---------------------------------------------------------------- frotas: { patrulha, galeao, procurado }

export const COROAS = {
  'coroa:britanica': { nome: 'Marinha Britânica', cor: '#b3262b', sigla: 'GB', casco: 3 },
  'coroa:espanhola': { nome: 'Frota Espanhola', cor: '#e0a81e', sigla: 'ES', casco: 4 },
};
export const FROTAS = {
  patrulha: {
    nome: 'Patrulha britânica', dono: 'coroa:britanica', vidas: 2, canhoes: 2, mastros: 1, passos: 3,
    resumo: 'Persegue os piratas e ataca os navios deles. Nunca ataca o último navio de ninguém. Quem a afunda ganha 1 Ponto de Saque.',
  },
  galeao: {
    nome: 'Galeão espanhol', dono: 'coroa:espanhola', vidas: 2, canhoes: 1, mastros: 2, passos: 2,
    resumo: 'Cruza o mapa carregado e não ataca. Quem o afunda recebe 3 Ouro.',
  },
};
export const MAX_FROTA = 3;
export const MAX_RECOMPENSA = 5;
export const PROCURADO = `Cada navio afundado, ilha tomada de rival e galeão saqueado soma 1 à recompensa pela sua cabeça, até ${MAX_RECOMPENSA}. Quem afundar um navio seu recebe esse tanto em Ouro e a recompensa volta a zero. A patrulha britânica persegue o mais procurado.`;
export const FROTAS_PADRAO = { patrulha: 0, galeao: 0, procurado: false };

export function lerFrotas(v) {
  const r = { ...FROTAS_PADRAO };
  for (const k of Object.keys(FROTAS)) if (v?.[k] != null) r[k] = inteiro(v[k], 0, MAX_FROTA, FROTAS[k].nome);
  if (v?.procurado != null) r.procurado = v.procurado === true;
  return r;
}

// ---------------------------------------------------------------- o que muda, em frases

const conta = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;
/** Como se vence, em poucas palavras: "até 10 pontos", "Ilha da Coroa (segurar por 5 rodadas)". */
export function comoVence(vitoria, meta) {
  const v = vitoria || VITORIA_PADRAO;
  if (v.modo === 'pontos') return `até ${meta} pontos`;
  const alvo = {
    ilhas: () => conta(v.ilhas, 'ilha', 'ilhas'), coroa: () => `segurar por ${conta(v.rodadas, 'rodada', 'rodadas')}`,
    dominacao: () => (v.parte === 100 ? 'todas as ilhas' : `${v.parte}% das ilhas`), regioes: () => conta(v.regioes, 'região', 'regiões'),
    tesouro: () => conta(v.cargas, 'carga entregue', 'cargas entregues'), eliminacao: () => 'o último no mar',
  }[v.modo]();
  return `${VITORIAS[v.modo].nome} (${alvo})`;
}
/** Regiões, recursos e frotas ligados, uma frase por um. */
export const marDiferente = ({ regioes, frotas }) => [
  regioes?.modo === 'ilhas' && 'Cada ilha rende sempre o mesmo recurso',
  regioes?.modo === 'regioes' && `Mapa em regiões com recurso próprio${regioes.bonus ? ` e ${conta(regioes.bonus, 'carta', 'cartas')} a mais por região completa` : ''}`,
  frotas?.patrulha > 0 && conta(frotas.patrulha, 'patrulha britânica', 'patrulhas britânicas'),
  frotas?.galeao > 0 && conta(frotas.galeao, 'galeão espanhol', 'galeões espanhóis'),
  frotas?.procurado && 'Recompensa pela cabeça de quem saqueia (Procurado)',
].filter(Boolean);
/** O que muda em relação ao manual, uma frase por troca. Recebe as três partes já conferidas. */
export const mudancasDosModos = (r) => [r.vitoria.modo !== 'pontos' && `Vitória: ${comoVence(r.vitoria)}, até a rodada ${r.vitoria.limite}`, ...marDiferente(r)].filter(Boolean);
