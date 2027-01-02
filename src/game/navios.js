/**
 * Os oito navios das figuras (public/modelos/navios e public/navios/<arquivo>.webp).
 * O casco é só aparência: mastros, canhões e vidas vêm da partida.
 */
export const NAVIOS = [
  { arquivo: '01_chalupa', nome: 'Chalupa pirata' },
  { arquivo: '02_escuna', nome: 'Escuna corsária' },
  { arquivo: '03_brigue', nome: 'Brigue de combate' },
  { arquivo: '04_fragata', nome: 'Fragata pirata' },
  { arquivo: '05_galeao', nome: 'Galeão do tesouro' },
  { arquivo: '06_fantasma', nome: 'Navio fantasma' },
  { arquivo: '07_junco', nome: 'Junco oriental' },
  { arquivo: '08_couracado', nome: 'Couraçado de cerco' },
];

/** Número do casco de um jogador. Partida antiga não traz a escolha: vale o lugar na mesa. */
export const cascoDe = (s, jogador) => jogador.visual?.casco ?? s.jogadores.indexOf(jogador) % NAVIOS.length;
