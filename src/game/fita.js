/** Grava a partida local quadro a quadro e guarda a última para o replay. */
import { montarFita, quadro } from '../engine/replay.js';

const CHAVE = 'mare:fita:v1';
let fita = [];
let ultimo = null;
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(fita)); } catch { /* sem espaço: o replay vale até fechar a página */ } };
const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch { return []; } };

export function iniciarFita(s) { fita = [quadro(null, s)]; ultimo = s; }

/** Reabre a partida salva. Se a página fechou sem guardar a fita, um quadro inteiro emenda o buraco. */
export function retomarFita(s) {
  if (ultimo === s) return;
  fita = ler();
  const fim = montarFita(fita).at(-1);
  if (!fim || fim.seq !== s.seq || JSON.stringify(fim.navios) !== JSON.stringify(s.navios)) fita.push(quadro(null, s));
  ultimo = s;
}

export function gravarQuadro(s) {
  fita.push(quadro(ultimo, s));
  ultimo = s;
  if (s.fim) guardar();
}

export function esquecerFita() { fita = []; ultimo = null; }

export const fitaLocal = () => montarFita(fita.length ? fita : ler());

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden && fita.length) guardar(); });
