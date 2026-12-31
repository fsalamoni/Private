/**
 * Dados do jogo: custos, placas do tabuleiro e cartas de Tesouro.
 * É a única fonte: o jogo online, a IA, o servidor e o kit de impressão leem daqui.
 */

export const RECURSOS = ['madeira', 'ferro', 'rum', 'ouro'];

/** O manual dá o total (150), não a divisão por tipo. Esta divisão é nossa. */
export const CARTAS_RECURSO = { madeira: 40, ferro: 35, rum: 38, ouro: 37 };
export const PILHA_ABERTA = 10;

export const CUSTOS = {
  navio: { madeira: 2, ferro: 1, ouro: 2 },
  mastro: { madeira: 1, rum: 2 },
  canhao: { ferro: 2, rum: 1, ouro: 1 },
  vida: { madeira: 1, ferro: 1, rum: 1, ouro: 1 },
  enterrar: { ouro: 5 },
};

export const LIMITES = { navios: 3, mastros: 2, canhoes: 2, vidas: 3 };

export const MODOS = {
  livre: { nome: 'Cada um por si', jogadores: [2, 3, 4, 5, 6], equipes: 0, meta: 10 },
  '2x2': { nome: 'Duplas (2 contra 2)', jogadores: [4], equipes: 2, meta: 16 },
  '3x3': { nome: 'Trios (3 contra 3)', jogadores: [6], equipes: 2, meta: 16 },
  '2x2x2': { nome: 'Três duplas', jogadores: [6], equipes: 3, meta: 14 },
};

/**
 * Placas 6×6, dupla face. Legenda:
 *   .  mar        n  ilha normal (só obstáculo)     m  Ilha Mercante
 *   1 2 3  ilha de recursos com esse número de caveiras
 *   P  porto: casa de mar encostada na ilha de recursos ou mercante
 * muros: barreiras terrestres entre duas casas [linha, coluna, 'E' leste | 'S' sul].
 * As placas 5 e 6 (índices 4 e 5) têm as Ilhas Mercantes e saem no duelo.
 */
export const PLACAS = [
  {
    a: { mapa: ['......', '.11.2.', '.1P.22', '....P.', '.P....', '.1..n.'], muros: [[3, 2, 'S'], [3, 3, 'S']] },
    b: { mapa: ['..11..', '..P1..', '......', '.n..3.', '.nn33.', '....P.'], muros: [] },
  },
  {
    a: { mapa: ['......', '.22...', '..2P..', '....1.', '.n.P1.', '......'], muros: [[1, 4, 'S']] },
    b: { mapa: ['.P....', '.11.n.', '......', '...P..', '.1.33.', '.1P...'], muros: [] },
  },
  {
    a: { mapa: ['..1P..', '.n1.P.', '....1.', '.P..1.', '.22...', '..2...'], muros: [[3, 2, 'E']] },
    b: { mapa: ['......', '.P1...', '..1.n.', '....n.', '.2P...', '.22...'], muros: [[2, 1, 'S']] },
  },
  {
    a: { mapa: ['...1..', '...1P.', '......', '.33...', '.3P.n.', '......'], muros: [[1, 1, 'S'], [1, 2, 'S']] },
    b: { mapa: ['......', '.1..2.', '.1P.2.', '...P2.', '.n....', '.nn...'], muros: [] },
  },
  {
    a: { mapa: ['......', '.P....', '.mm.1.', '.mP.1.', '....P.', '......'], muros: [] },
    b: { mapa: ['.1....', '.1P...', '....n.', '..mm..', '..Pm..', '......'], muros: [[2, 2, 'E']] },
  },
  {
    a: { mapa: ['......', '.n.1..', '...1P.', '.P....', '.mm.n.', '......'], muros: [] },
    b: { mapa: ['.2P...', '.2....', '...mP.', '...m..', '.P....', '.1..n.'], muros: [[3, 1, 'E']] },
  },
];

export const NOMES_ILHAS = [
  'Ilha do Papagaio', 'Baía da Forca', 'Ilha do Galeão', 'Pedra Rachada', 'Ilha da Moreia', 'Ponta do Corvo',
  'Ilha das Garrafas', 'Recife Torto', 'Ilha do Contramestre', 'Praia dos Ossos', 'Ilha da Pólvora', 'Farol Cego',
  'Ilha do Baú', 'Enseada Fria', 'Ilha do Tatu', 'Morro Partido', 'Ilha da Sereia', 'Costa Brava', 'Ilha do Grumete',
  'Laguna Escura', 'Ilha do Trovão', 'Cabo da Fome', 'Ilha das Tartarugas', 'Atol do Cego', 'Ilha do Vigia', 'Barra Funda',
  'Ilha da Caldeira', 'Rochedo Só', 'Ilha do Sino', 'Porto Velho',
];

/** 55 cartas (soma de n). Textos e efeitos são originais: o manual não lista as cartas. */
export const TESOUROS = [
  { id: 'dobroes', n: 3, tom: 'bom', titulo: 'Baú de dobrões', historia: 'O cadeado cedeu na primeira martelada.', efeito: 'Receba 3 Ouro.', fx: { ganha: { ouro: 3 } } },
  { id: 'lendario', n: 5, tom: 'bom', titulo: 'Saque lendário', historia: 'Vão cantar sobre isto em todas as tavernas.', efeito: 'Receba 1 Carta de Ponto de Saque.', fx: { saque: 1 } },
  { id: 'deriva', n: 3, tom: 'bom', titulo: 'Madeira à deriva', historia: 'O que sobrou de um galeão azarado.', efeito: 'Receba 3 Madeira.', fx: { ganha: { madeira: 3 } } },
  { id: 'forja', n: 3, tom: 'bom', titulo: 'Forja do náufrago', historia: 'Ele trocou o ferro por uma carona.', efeito: 'Receba 2 Ferro e 1 Madeira.', fx: { ganha: { ferro: 2, madeira: 1 } } },
  { id: 'barris', n: 3, tom: 'bom', titulo: 'Barris perdidos', historia: 'Três barris cheios. Um milagre.', efeito: 'Receba 3 Rum.', fx: { ganha: { rum: 3 } } },
  { id: 'contrabando', n: 3, tom: 'bom', titulo: 'Contrabando', historia: 'Um pouco de tudo, sem perguntas.', efeito: 'Receba 1 carta de cada recurso.', fx: { ganha: { madeira: 1, ferro: 1, rum: 1, ouro: 1 } } },
  { id: 'vela', n: 3, tom: 'bom', titulo: 'Vela de seda', historia: 'Leve como fofoca de porto.', efeito: 'O navio que cavou ganha 1 mastro, se couber.', fx: { peca: 'mastros' } },
  { id: 'bronze', n: 3, tom: 'bom', titulo: 'Canhão de bronze', historia: 'Ainda quente da última batalha.', efeito: 'O navio que cavou ganha 1 canhão, se couber.', fx: { peca: 'canhoes' } },
  { id: 'carpinteiro', n: 3, tom: 'bom', titulo: 'Carpinteiro fantasma', historia: 'Trabalha de noite e não cobra.', efeito: 'O navio que cavou recupera 1 vida, se estiver danificado.', fx: { peca: 'vidas' } },
  { id: 'vento', n: 3, tom: 'bom', titulo: 'Vento de popa', historia: 'O mar resolveu ajudar.', efeito: 'Ganhe 3 movimentos neste turno.', fx: { movimentos: 3 } },
  { id: 'dedos', n: 3, tom: 'rival', titulo: 'Dedos leves', historia: 'Quem dorme de mão aberta acorda pobre.', efeito: 'Escolha um rival e roube 2 cartas dele, às cegas.', fx: { roubar: 2 } },
  { id: 'tributo', n: 2, tom: 'rival', titulo: 'Tributo dos mares', historia: 'Seu nome já basta como ameaça.', efeito: 'Cada rival entrega a você 1 carta, às cegas.', fx: { tributo: 1 } },
  { id: 'perdida', n: 2, tom: 'rival', titulo: 'Bala perdida', historia: 'Ninguém viu de onde veio.', efeito: 'Escolha um navio rival: ele perde 1 vida.', fx: { tiro: 1 } },
  { id: 'vazia', n: 2, tom: 'ruim', titulo: 'Caixa vazia', historia: 'Alguém chegou antes e deixou um bilhete.', efeito: 'Nada acontece.', fx: {} },
  { id: 'casco', n: 3, tom: 'ruim', titulo: 'Casco podre', historia: 'O X marcava um recife.', efeito: 'O navio que cavou perde 1 vida.', fx: { dano: 1 } },
  { id: 'motim', n: 3, tom: 'ruim', titulo: 'Motim', historia: 'A tripulação cobrou o salário atrasado.', efeito: 'Perca 2 cartas sorteadas da sua mão.', fx: { perde: 2 } },
  { id: 'ressaca', n: 2, tom: 'ruim', titulo: 'Ressaca', historia: 'O tesouro era líquido.', efeito: 'Seu turno termina agora.', fx: { fim: true } },
  { id: 'maldicao', n: 2, tom: 'ruim', titulo: 'Maldição do ouro', historia: 'Brilhou, e depois virou areia.', efeito: 'Perca todo o seu Ouro.', fx: { perdeOuro: true } },
  { id: 'redemoinho', n: 2, tom: 'ruim', titulo: 'Redemoinho', historia: 'A bússola girou até parar em outro lugar.', efeito: 'O navio que cavou vai para uma casa sorteada.', fx: { sorteia: true } },
  { id: 'netuno', n: 2, tom: 'rival', titulo: 'Sopro de Netuno', historia: 'O céu mudou de ideia.', efeito: 'Sorteie uma nova posição para a Tempestade.', fx: { tempestade: true } },
];

export const CORES = [
  { id: 'carmim', nome: 'Carmim', hex: '#e0483e' },
  { id: 'ouro', nome: 'Âmbar', hex: '#f2b632' },
  { id: 'jade', nome: 'Jade', hex: '#2fae7a' },
  { id: 'marfim', nome: 'Marfim', hex: '#f3ead6' },
  { id: 'violeta', nome: 'Violeta', hex: '#9a6be0' },
  { id: 'laranja', nome: 'Laranja', hex: '#f07f2e' },
];
