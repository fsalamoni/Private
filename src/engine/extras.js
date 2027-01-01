/**
 * Variedades opcionais: mapas temáticos, capitães, eventos no mar e missões.
 * Nada daqui entra na partida padrão. Nomes e textos são originais.
 */

const espelhar = (mapa) => mapa.map((l) => [...l].reverse().join(''));
const ilhota = (mapa) => ({ a: { mapa, muros: [] }, b: { mapa: espelhar(mapa), muros: [] } });

/** Mesma legenda de PLACAS. Ilhas de uma casa só; as duas últimas têm Ilha Mercante. */
export const PLACAS_ARQUIPELAGO = [
  ['.P....', '.1..P.', '....2.', '.P....', '.1.P1.', '......'],
  ['......', '.1P.n.', '....P.', '.P..2.', '.1....', '...P1.'],
  ['..P...', '..3.1.', '....P.', '.1P...', '....2P', '......'],
  ['......', '.P1...', '....P.', '.n..1.', '.2P...', '....1P'],
  ['......', '.1P.P.', '....mm', '.P....', '.2.P1.', '......'],
  ['.P....', '.1..1P', '......', '..mP..', '.n....', '...P1.'],
].map(ilhota);

export const MAPAS = {
  classico: { nome: 'Mar Aberto', resumo: 'O mapa do manual, sem regra extra.' },
  arquipelago: {
    nome: 'Arquipélago', resumo: 'Ilhotas por todo lado e um X a mais.', placas: PLACAS_ARQUIPELAGO, xExtra: 1,
    regra: 'As ilhas têm uma casa só e são muitas. Há um X de tesouro a mais no mapa.',
  },
  gelo: {
    nome: 'Mar de Gelo', resumo: 'Placas de gelo seguram os navios.',
    regra: 'O navio que entra em uma casa de gelo encalha e só volta a andar no turno seguinte. Ele ainda ataca, cava e negocia.',
  },
  vulcao: {
    nome: 'Boca do Vulcão', resumo: 'Uma ilha vale 2 pontos, mas cospe fogo.',
    regra: 'A Ilha do Vulcão vale 2 pontos. Quando alguém tira 6 na navegação, ela entra em erupção e todo navio encostado nela perde 1 vida.',
  },
  nevoa: {
    nome: 'Névoa', resumo: 'Você só vê navios perto dos seus.',
    regra: 'Você só enxerga navios rivais a até 3 casas dos seus navios e das suas ilhas. O placar continua à vista de todos.',
  },
};

export const CAPITAES = {
  artilheira: { nome: 'Iara Trovão', titulo: 'a Artilheira', poder: 'Soma 1 ao atacar navios.' },
  navegador: { nome: 'Nuno Vento-Largo', titulo: 'o Navegador', poder: 'Ganha 1 movimento a mais em todo dado de navegação.' },
  abordadora: { nome: 'Catarina Gancho', titulo: 'a Abordadora', poder: 'Ao vencer um ataque contra navio, rouba 1 carta do dono, às cegas.' },
  mercador: { nome: 'Baltazar Pechincha', titulo: 'o Mercador', poder: 'Troca 2 cartas por 1 com o banco também nos portos das próprias ilhas.' },
  cacadora: { nome: 'Dandara Pá-de-Ouro', titulo: 'a Caça-Tesouros', poder: 'Cartas de Tesouro ruins não fazem efeito nela.' },
  tempestade: { nome: 'Velho Jonas', titulo: 'o Filho da Tempestade', poder: 'Cruza a borda da Tempestade sem pagar.' },
  guardia: { nome: 'Dona Muralha', titulo: 'a Guardiã', poder: 'As ilhas dela somam 1 na defesa.' },
  carpinteiro: { nome: 'Mestre Cavilha', titulo: 'o Carpinteiro', poder: 'Todo navio dele já nasce com 1 mastro.' },
};

/** Um por rodada, a partir da segunda. `dura` = vale até a rodada acabar. */
export const EVENTOS = {
  ventos: { titulo: 'Ventos alísios', efeito: 'Nesta rodada, todo dado de navegação vale 2 a mais.', dura: true },
  calmaria: { titulo: 'Calmaria', efeito: 'Nesta rodada, todo dado de navegação vale 1 a menos (mínimo 1).', dura: true },
  polvora: { titulo: 'Pólvora molhada', efeito: 'Nesta rodada, os canhões não somam em nenhuma batalha.', dura: true },
  patrulha: { titulo: 'Patrulha da Coroa', efeito: 'Nesta rodada, ninguém ataca ilhas.', dura: true },
  feira: { titulo: 'Feira de contrabando', efeito: 'Nesta rodada, todos trocam 2 cartas por 1 com o banco de qualquer lugar.', dura: true },
  generosa: { titulo: 'Maré generosa', efeito: 'Cada capitão compra 1 carta do baralho.' },
  kraken: { titulo: 'Kraken', efeito: 'Um navio sorteado com mais de 1 vida perde 1 vida.' },
  mares: { titulo: 'Mapas trocados', efeito: 'Todos os X de tesouro mudam de lugar.' },
  tormenta: { titulo: 'Tormenta', efeito: 'A Tempestade muda de lugar.' },
};

/** Secreta. Vale 1 Carta de Ponto de Saque. `conta` = feito que soma desde que a missão chegou. */
export const MISSOES = {
  frota: { titulo: 'Almirante', texto: 'Tenha 3 navios no mar.' },
  armada: { titulo: 'Nau capitânia', texto: 'Tenha um navio com 2 canhões e 2 mastros.' },
  imperio: { titulo: 'Império de areia', texto: 'Tenha 3 ilhas.' },
  fortaleza: { titulo: 'Toma-fortaleza', texto: 'Tenha uma ilha de 2 ou 3 caveiras.' },
  fartura: { titulo: 'Porão cheio', texto: 'Tenha 2 cartas de cada recurso na mão.' },
  cacador: { titulo: 'Pá incansável', texto: 'Cave 2 tesouros.', conta: 'cavou', alvo: 2 },
  terror: { titulo: 'Terror dos mares', texto: 'Afunde 1 navio rival.', conta: 'afundou', alvo: 1 },
  feirante: { titulo: 'Bom de lábia', texto: 'Feche 2 trocas, com o banco ou com capitães.', conta: 'trocou', alvo: 2 },
  trovao: { titulo: 'Sem medo de trovão', texto: 'Cruze a borda da Tempestade 2 vezes.', conta: 'cruzou', alvo: 2 },
};
export const MAX_MISSOES = 2;

/**
 * Tamanhos de mapa, em placas de 6 × 6 casas. `capitaes` é a faixa em que o mapa fica bom de jogar; `metaExtra`, os pontos a mais que a tela sugere, porque mapa maior tem mais ilhas.
 * Sem escolher tamanho, o jogo usa o do manual: pequeno no duelo e médio nos demais.
 */
export const TAMANHOS = {
  pequeno: { nome: 'Pequeno', placas: [2, 2], capitaes: [2, 3], xs: 2, metaExtra: 0 },
  medio: { nome: 'Médio', placas: [3, 2], capitaes: [2, 4], xs: 3, metaExtra: 0 },
  grande: { nome: 'Grande', placas: [3, 3], capitaes: [3, 5], xs: 4, metaExtra: 2 },
  enorme: { nome: 'Enorme', placas: [4, 3], capitaes: [4, 6], xs: 5, metaExtra: 4 },
  gigantesco: { nome: 'Gigantesco', placas: [5, 3], capitaes: [5, 6], xs: 6, metaExtra: 6 },
};
/** Tamanho que melhor serve a uma mesa de `n` capitães. */
export const tamanhoPara = (n) => (n <= 2 ? 'pequeno' : n <= 4 ? 'medio' : n === 5 ? 'grande' : 'enorme');

/** Nomes para as ilhas que passam da lista do manual nos mapas maiores. */
export const NOMES_ILHAS_EXTRA = [
  'Ilha do Albatroz', 'Baixio da Viúva', 'Ilha do Canhão Mudo', 'Pontal do Enforcado', 'Ilha da Âncora', 'Saco do Tubarão',
  'Ilha do Rum Velho', 'Restinga Amarga', 'Ilha do Timoneiro', 'Angra dos Afogados', 'Ilha da Bússola', 'Laje do Mosquete',
  'Ilha do Caranguejo', 'Canal do Medo', 'Ilha da Lanterna', 'Coroa Vermelha', 'Ilha do Corsário', 'Furna da Maré',
  'Ilha das Gaivotas', 'Pedra do Sal', 'Ilha do Naufrágio', 'Boqueirão Fundo', 'Ilha da Carranca', 'Mangue Seco',
  'Ilha do Arpão', 'Ponta da Neblina', 'Ilha do Velame', 'Toca da Garoupa', 'Ilha da Caveira Rindo', 'Parcel Quieto',
  'Ilha do Mastro Partido', 'Baía do Eco', 'Ilha da Maré Morta', 'Cabo do Último Gole', 'Ilha do Gancho', 'Praia do Motim',
];
