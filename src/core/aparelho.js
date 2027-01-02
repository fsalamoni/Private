/** O que o jogo lembra neste aparelho, sem conta: feitos contra a IA, visual escolhido e tutorial. */
import { conquistasDe, feitosDaPartida, somarFeitos, visualValido } from '../engine/premios.js';

const memoria = {}; // sem localStorage (janela anônima), vale até fechar a página
export const lembrado = (k) => { try { return JSON.parse(localStorage.getItem(`mare:${k}`)) ?? memoria[k]; } catch { return memoria[k]; } };
export const lembrar = (k, v) => { memoria[k] = v; try { localStorage.setItem(`mare:${k}`, JSON.stringify(v)); } catch { /* segue só na memória */ } };

export const feitosLocais = () => lembrado('feitos') || {};
export const visualLocal = () => visualValido(lembrado('visual'), feitosLocais());
export const rostoLocal = () => lembrado('rosto') || 0;
/** Capitão, navio e dado que valem neste aparelho, com ou sem conta. */
export const guardarVisual = ({ avatar, visual }) => { lembrar('rosto', avatar); lembrar('visual', visual); };

/** Soma a partida que acabou e devolve as conquistas novas. Só vale com uma pessoa contra a IA. */
export function registrarPartida(s) {
  const gente = s.jogadores.filter((j) => !j.ia);
  if (gente.length !== 1) return [];
  const antes = feitosLocais();
  const depois = somarFeitos(antes, feitosDaPartida(s, gente[0].id));
  lembrar('feitos', depois);
  const tinha = conquistasDe(antes);
  return conquistasDe(depois).filter((c) => !tinha.includes(c));
}
