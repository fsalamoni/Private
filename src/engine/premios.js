/**
 * Conquistas, visuais de navio e temporadas. Só dados e contas puras: a tela e o
 * servidor leem daqui. Nada disto muda a regra do jogo; visual é só enfeite.
 *
 * "Feitos" são contadores somados partida a partida. No aparelho eles ficam no
 * próprio navegador; online, só o servidor grava, em perfis/{uid}.feitos.
 */

/** O motor chama isto a cada linha do diário. Conta só o que a própria pessoa fez. */
export function contarFeito(s, tipo, d) {
  if (s.fase === 'escolha') return;
  const mais = (id, nome) => {
    if (!id) return;
    s.feitos ??= {};
    const f = (s.feitos[id] ??= {});
    f[nome] = (f[nome] || 0) + 1;
  };
  if (tipo === 'afundou') { mais(d.por, 'afundados'); mais(d.quem, 'perdidos'); }
  if (tipo === 'conquista' && !d.cedida) mais(d.quem, 'ilhas'); // ilha cedida por aliado não é feito
  if (tipo === 'tesouro') mais(d.quem, 'tesouros');
  if (tipo === 'enterrou') mais(d.quem, 'enterros');
  if (tipo === 'tratado') { mais(d.quem, 'tratados'); mais(d.rival, 'tratados'); }
  if (tipo === 'sorte') mais(d.quem, 'naufragios');
}

/** O que uma partida terminada soma aos feitos de alguém. */
export function feitosDaPartida(s, id) {
  const f = s.feitos?.[id] || {};
  const venceu = Boolean(s.fim?.vencedores.includes(id));
  return {
    partidas: 1,
    vitorias: venceu ? 1 : 0,
    afundados: f.afundados || 0,
    ilhas: f.ilhas || 0,
    tesouros: f.tesouros || 0,
    enterros: f.enterros || 0,
    tratados: f.tratados || 0,
    invictas: venceu && !f.perdidos ? 1 : 0,
    viradas: venceu && f.naufragios ? 1 : 0,
  };
}

export const somarFeitos = (a = {}, b = {}) => {
  const out = { ...a };
  for (const k of Object.keys(b)) out[k] = (out[k] || 0) + b[k];
  return out;
};

/** feito: qual contador; alvo: quanto precisa. `online` só existe com servidor. */
export const CONQUISTAS = [
  { id: 'viagem', nome: 'Primeira viagem', texto: 'Termine uma partida.', feito: 'partidas', alvo: 1 },
  { id: 'lobo', nome: 'Lobo do mar', texto: 'Termine 25 partidas.', feito: 'partidas', alvo: 25 },
  { id: 'gloria', nome: 'Gosto de glória', texto: 'Vença uma partida.', feito: 'vitorias', alvo: 1 },
  { id: 'almirante', nome: 'Almirante', texto: 'Vença 10 partidas.', feito: 'vitorias', alvo: 10 },
  { id: 'caca', nome: 'Caça-navios', texto: 'Afunde 5 navios rivais.', feito: 'afundados', alvo: 5 },
  { id: 'terror', nome: 'Terror dos mares', texto: 'Afunde 30 navios rivais.', feito: 'afundados', alvo: 30 },
  { id: 'cartografo', nome: 'Cartógrafo', texto: 'Conquiste 15 ilhas.', feito: 'ilhas', alvo: 15 },
  { id: 'governador', nome: 'Governador', texto: 'Conquiste 80 ilhas.', feito: 'ilhas', alvo: 80 },
  { id: 'pa', nome: 'Pá de ouro', texto: 'Cave 10 tesouros.', feito: 'tesouros', alvo: 10 },
  { id: 'cofre', nome: 'Cofre de areia', texto: 'Enterre ouro 5 vezes.', feito: 'enterros', alvo: 5 },
  { id: 'diplomata', nome: 'Diplomata', texto: 'Feche 10 tratados de paz.', feito: 'tratados', alvo: 10 },
  { id: 'casco', nome: 'Casco de ferro', texto: 'Vença sem perder nenhum navio.', feito: 'invictas', alvo: 1 },
  { id: 'fenix', nome: 'De volta do fundo', texto: 'Vença depois de ficar sem navios.', feito: 'viradas', alvo: 1 },
  { id: 'podio', nome: 'Pódio da temporada', texto: 'Termine uma temporada entre os 3 primeiros.', feito: 'podios', alvo: 1, online: true },
  { id: 'campeao', nome: 'Campeão de torneio', texto: 'Vença um torneio.', feito: 'torneios', alvo: 1, online: true },
];

export const conquistou = (c, feitos) => (feitos?.[c.feito] || 0) >= c.alvo;
export const conquistasDe = (feitos) => CONQUISTAS.filter((c) => conquistou(c, feitos));

/** Velas: cor do pano e da listra (null = lisa). `pede` é a conquista que libera. */
export const VELAS = {
  lona: { nome: 'Lona crua', cor: '#fffaf0', faixa: null, pede: null },
  listrada: { nome: 'Listrada', cor: '#fffaf0', faixa: '#c8322a', pede: 'viagem' },
  noturna: { nome: 'Noturna', cor: '#26323f', faixa: '#7d97a5', pede: 'caca' },
  coral: { nome: 'Coral', cor: '#ff8d7b', faixa: '#fff3d6', pede: 'cartografo' },
  esmeralda: { nome: 'Esmeralda', cor: '#2a8f6a', faixa: '#dff3e2', pede: 'diplomata' },
  fantasma: { nome: 'Fantasma', cor: '#a9d8d3', faixa: '#5f9a99', pede: 'fenix' },
  real: { nome: 'Púrpura real', cor: '#6b3fa0', faixa: '#f0c75e', pede: 'almirante' },
  dourada: { nome: 'Dourada', cor: '#f0c75e', faixa: '#8a5a10', pede: 'campeao' },
};

/** Bandeiras: desenho em caixa 24×24, pintado sobre a cor do capitão (regra evenodd). */
export const BANDEIRAS = {
  caveira: { nome: 'Caveira', pede: null, d: 'M12 2.500a8.500 8.500 0 0 0-8.500 8.500c0 3 1.500 4.800 3.500 6v4.500h10V17c2-1.200 3.500-3 3.500-6A8.500 8.500 0 0 0 12 2.500zM8.700 9a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400zM15.300 9a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400z' },
  sabres: { nome: 'Sabres', pede: 'gloria', d: 'M2 2L4 2L12 10L20 2L22 2L22 4L14 12L18 16L20 14L22 16L19.500 18.500L22 21L21 22L18.500 19.500L16 22L14 20L16 18L12 14L8 18L10 20L8 22L5.500 19.500L3 22L2 21L4.500 18.500L2 16L4 14L6 16L10 12L2 4z' },
  ancora: { nome: 'Âncora', pede: 'lobo', d: 'M12 1.500a3.500 3.500 0 0 1 1.500 6.700V10H18v3h-4.500v5.500c2.800-.5 4.500-2 5-4.500h-2L20 9.500 23.500 14h-2c-.5 5-4.500 8.500-9.500 8.500S3 19 2.500 14h-2L4 9.500 7.500 14h-2c.5 2.500 2.200 4 5 4.500V13H6v-3h4.500V8.200A3.500 3.500 0 0 1 12 1.500zM12 3.700a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z' },
  bau: { nome: 'Baú', pede: 'pa', d: 'M6 4h12a4 4 0 0 1 4 4v3.500h-7V9.500H9v2H2V8a4 4 0 0 1 4-4zM2 13h7v2.500h6V13h7v7.500H2zM11 11h2v3h-2z' },
  coracao: { nome: 'Coração de ferro', pede: 'casco', d: 'M12 21.500S2 15 2 8.600A5.200 5.200 0 0 1 12 6a5.200 5.200 0 0 1 10 2.600C22 15 12 21.500 12 21.500z' },
  kraken: { nome: 'Kraken', pede: 'terror', d: 'M12 1.500c4.500 0 7 3 7 6.500 0 2-.7 3.300-1 4.500 1.500.6 3-.2 3-2h2c0 3.500-2.500 5-5 4.500.5 2 2 2.800 4 2v2.200c-3 1-5.300-.3-6-2.700 0 2 .5 3.500 1.500 5h-2.800c-.9-1.500-1.200-3-1.200-5h-3c0 2-.3 3.500-1.200 5H6.500c1-1.500 1.500-3 1.500-5-.7 2.400-3 3.700-6 2.700V17c2 .8 3.500 0 4-2-2.500.5-5-1-5-4.500h2c0 1.800 1.500 2.600 3 2-.3-1.200-1-2.500-1-4.500 0-3.500 2.500-6.500 7-6.500zM9.300 7a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400zM14.700 7a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400z' },
  coroa: { nome: 'Coroa', pede: 'podio', d: 'M1.500 6l5.500 4.500L12 2.500l5 8L22.500 6l-3 12h-15zM4.500 19.500h15v3h-15z' },
};

/**
 * Visuais do dado, todos livres. `fundo` é a cor da pedra (a foto fica em public/dados/<id>.webp), `pinta` a das pintas e `um` a da
 * caveira no lugar do 1. Quem não escolhe joga com a cor da função: pérola navega, sangue ataca, obsidiana defende, ouro é a sorte.
 */
export const DADOS = {
  perola: { nome: 'Pérola', fundo: '#efe6d2', pinta: '#2b1409', um: '#b3201a', metal: 0, aspero: 0.34 },
  sangue: { nome: 'Sangue', fundo: '#8e120e', pinta: '#fff0cc', um: '#fff0cc', metal: 0, aspero: 0.3 },
  obsidiana: { nome: 'Obsidiana', fundo: '#14171b', pinta: '#f0bd4e', um: '#f0bd4e', metal: 0.1, aspero: 0.24 },
  ouro: { nome: 'Ouro', fundo: '#c99a1c', pinta: '#4a1206', um: '#4a1206', metal: 0.35, aspero: 0.36 },
  safira: { nome: 'Safira', fundo: '#1a3fae', pinta: '#ffffff', um: '#ffe27a', metal: 0.05, aspero: 0.2 },
  esmeralda: { nome: 'Esmeralda', fundo: '#2a7a58', pinta: '#fff6d8', um: '#ffe27a', metal: 0, aspero: 0.3 },
  gelo: { nome: 'Gelo', fundo: '#a9cfdc', pinta: '#0c2c44', um: '#0c2c44', metal: 0, aspero: 0.16 },
  ametista: { nome: 'Ametista', fundo: '#5b2391', pinta: '#ffe9b0', um: '#ffe9b0', metal: 0, aspero: 0.22 },
  nebulosa: { nome: 'Nebulosa', fundo: '#2b2150', pinta: '#ffffff', um: '#ffcf6b', metal: 0.05, aspero: 0.26 },
  relampago: { nome: 'Relâmpago', fundo: '#171025', pinta: '#d9c4ff', um: '#d9c4ff', metal: 0.05, aspero: 0.24 },
};

/** Quantos cascos há para escolher, todos livres: 0 a 7, na ordem de NAVIOS em src/game/navios.js. */
export const CASCOS = 8;

export const VISUAL_PADRAO = { vela: 'lona', bandeira: 'caveira' };

export const liberado = (item, feitos) => !item.pede || conquistou(CONQUISTAS.find((c) => c.id === item.pede), feitos);

/** Devolve um visual válido: o que não existe ou ainda não foi liberado volta ao padrão. Dado e casco sem escolha continuam ausentes. */
export function visualValido(v, feitos) {
  const um = (lista, id, padrao) => (Object.hasOwn(lista, id || '') && liberado(lista[id], feitos) ? id : padrao);
  return { vela: um(VELAS, v?.vela, VISUAL_PADRAO.vela), bandeira: um(BANDEIRAS, v?.bandeira, VISUAL_PADRAO.bandeira), ...(Object.hasOwn(DADOS, v?.dado || '') && { dado: v.dado }),
    ...(Number.isInteger(v?.casco) && v.casco >= 0 && v.casco < CASCOS && { casco: v.casco }) };
}

// ---------------------------------------------------------------- temporadas

/** A temporada é o mês, no horário de Brasília. Ex.: '2027-01'. */
export const temporadaDe = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(ms).slice(0, 7);
export function temporadaAnterior(t) {
  const [a, m] = t.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
}
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeTemporada = (t) => `${MESES[Number(t.slice(5)) - 1]} de ${t.slice(0, 4)}`;
/** Vitória vale 3, jogar até o fim vale 1. */
export const pontosDeTemporada = (venceu) => (venceu ? 3 : 1);
