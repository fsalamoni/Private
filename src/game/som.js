/**
 * Sons, música e vibração. Tudo é sintetizado na hora com Web Audio: não há arquivo de áudio para baixar.
 * O navegador só libera som depois de um toque; até lá, as chamadas não fazem nada.
 */
import { useSyncExternalStore } from 'react';
import { mudou } from '../core/aparelho.js';

// ------------------------------------------------------------ ajustes da pessoa
const CHAVE = 'mare:ajustes:v1';
const calmo = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let ajustes = { som: true, musica: true, vibra: true, tresD: !calmo, calmo: false, texto: 'normal', contraste: false, marcas: false, vista: false, mapao: false, videos: true, cartas: true, cena: true, dados: true, contar: true };
// `em` é quando a pessoa mexeu: 0 nunca, 1 antes de o jogo anotar a hora.
ajustes.em = 0;
try { const salvos = JSON.parse(localStorage.getItem(CHAVE)); if (salvos) ajustes = { ...ajustes, em: 1, ...salvos }; } catch { /* sem armazenamento: vale o padrão */ }
const ouvintes = new Set();
/** Leitura e movimento viram atributos do <html>, e o CSS faz o resto. */
function pintar() {
  if (typeof document === 'undefined') return;
  Object.assign(document.documentElement.dataset, { texto: ajustes.texto, contraste: ajustes.contraste, calmo: ajustes.calmo });
}
pintar();
/** A pessoa pediu menos movimento, aqui ou no sistema. */
export const querCalma = () => ajustes.calmo || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Sem a animação das cartas chegando à mão. */
export const semCartas = () => querCalma() || ajustes.cartas === false;
/** Sem as animações da cena 3D: batalha, abordagem, avaria, piratas, esteira e câmera que se aproxima. */
export const semCena = () => querCalma() || ajustes.cena === false;
/** O que é gosto da pessoa e vale em qualquer aparelho dela. Som, 3D e efeitos pesados ficam em cada aparelho. */
const PESSOAIS = ['calmo', 'texto', 'contraste', 'marcas', 'videos', 'cartas'];
export const pessoais = () => Object.fromEntries([...PESSOAIS, 'em'].map((k) => [k, ajustes[k]]));
/** Quem traz `em` é a conta, repetindo uma escolha feita em outro aparelho. */
export function ajustar(x) {
  const escolha = !('em' in x) && PESSOAIS.some((k) => k in x);
  ajustes = { ...ajustes, ...x, ...(escolha && { em: Date.now() }) };
  pintar();
  try { localStorage.setItem(CHAVE, JSON.stringify(ajustes)); } catch { /* idem */ }
  if (!ajustes.musica) pararMusica(); else if (tocando) musica(true);
  ouvintes.forEach((f) => f());
  if (escolha) mudou();
}
const assinar = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };
export const useAjustes = () => useSyncExternalStore(assinar, () => ajustes);

// ------------------------------------------------------------ motor
let ctx = null;
let saida = null;
let ruido = null;
function motor() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  saida = ctx.createDynamicsCompressor();
  saida.connect(ctx.destination);
  ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = ruido.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  return ctx;
}
if (typeof window !== 'undefined') {
  const destravar = () => { if (motor()?.state === 'suspended') ctx.resume(); };
  window.addEventListener('pointerdown', destravar);
  window.addEventListener('keydown', destravar);
}

/** Um envelope simples: sobe rápido, cai em `dura` segundos. */
function env(t, vol, dura, ataque = 0.005) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  g.connect(saida);
  return g;
}
function chiado(t, { vol = 0.5, dura = 0.4, tipo = 'lowpass', de = 800, ate = de, q = 0.7 }) {
  const s = ctx.createBufferSource();
  s.buffer = ruido; s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = tipo; f.Q.value = q;
  f.frequency.setValueAtTime(de, t); f.frequency.exponentialRampToValueAtTime(ate, t + dura);
  s.connect(f).connect(env(t, vol, dura));
  s.start(t, Math.random()); s.stop(t + dura + 0.05);
}
function nota(t, freq, { vol = 0.2, dura = 0.3, onda = 'triangle', ate = freq, ataque = 0.005 } = {}) {
  const o = ctx.createOscillator();
  o.type = onda;
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(ate, t + dura);
  o.connect(env(t, vol, dura, ataque));
  o.start(t); o.stop(t + dura + 0.05);
}

const SONS = {
  canhao: (t) => { chiado(t, { vol: 0.9, dura: 0.55, de: 1400, ate: 120 }); nota(t, 110, { vol: 0.9, dura: 0.45, onda: 'sine', ate: 38 }); },
  explosao: (t) => { chiado(t, { vol: 0.7, dura: 0.8, de: 2200, ate: 90 }); nota(t, 70, { vol: 0.6, dura: 0.6, onda: 'sine', ate: 30 }); },
  agua: (t) => chiado(t, { vol: 0.35, dura: 0.5, tipo: 'bandpass', de: 2400, ate: 500, q: 0.9 }),
  moeda: (t) => [0, 0.07, 0.16].forEach((d, i) => { nota(t + d, 1568 + i * 262, { vol: 0.16, dura: 0.35, onda: 'sine' }); nota(t + d, 3136 + i * 524, { vol: 0.05, dura: 0.2, onda: 'sine' }); }),
  dado: (t) => [0, 0.09, 0.16, 0.27, 0.36].forEach((d) => chiado(t + d, { vol: 0.3, dura: 0.04, tipo: 'bandpass', de: 1800 + Math.random() * 1500, q: 3 })),
  quique: (t, f) => { chiado(t, { vol: 0.08 + 0.34 * f, dura: 0.035, tipo: 'bandpass', de: 1500 + Math.random() * 1200, q: 2.5 }); nota(t, 300 + Math.random() * 90, { vol: 0.05 + 0.2 * f, dura: 0.05, onda: 'triangle', ate: 170 }); }, // um toque do dado na mesa
  carta: (t) => chiado(t, { vol: 0.16, dura: 0.12, tipo: 'bandpass', de: 5000, ate: 1800, q: 1.2 }),
  martelo: (t) => [0, 0.16].forEach((d) => { nota(t + d, 240, { vol: 0.35, dura: 0.09, onda: 'square', ate: 120 }); chiado(t + d, { vol: 0.2, dura: 0.04, de: 3000 }); }),
  vez: (t) => { nota(t, 587, { vol: 0.14, dura: 0.5, onda: 'sine' }); nota(t + 0.14, 880, { vol: 0.14, dura: 0.7, onda: 'sine' }); },
  trovao: (t) => { chiado(t, { vol: 0.8, dura: 1.6, de: 500, ate: 60 }); chiado(t + 0.05, { vol: 0.3, dura: 0.15, tipo: 'highpass', de: 3000 }); },
  bandeira: (t) => { [392, 523, 659].forEach((f, i) => nota(t + i * 0.1, f, { vol: 0.16, dura: 0.35 })); chiado(t, { vol: 0.3, dura: 0.12, de: 300 }); },
  afundou: (t) => { chiado(t, { vol: 0.45, dura: 1.4, tipo: 'bandpass', de: 900, ate: 150, q: 0.6 }); for (let i = 0; i < 9; i += 1) nota(t + 0.2 + i * 0.13, 180 + Math.random() * 260, { vol: 0.1, dura: 0.1, onda: 'sine', ate: 700 }); },
  vitoria: (t) => [294, 370, 440, 587, 440, 587, 740].forEach((f, i) => nota(t + i * 0.13, f, { vol: 0.2, dura: i > 5 ? 1.2 : 0.3, onda: 'sawtooth' })),
  derrota: (t) => [440, 415, 349, 294].forEach((f, i) => nota(t + i * 0.28, f, { vol: 0.16, dura: 0.6 })),
  revela: (t) => { chiado(t, { vol: 0.12, dura: 0.5, tipo: 'bandpass', de: 600, ate: 5000, q: 1 }); nota(t + 0.1, 784, { vol: 0.1, dura: 0.8, onda: 'sine' }); },
};

/** Toca um som pelo nome, agora ou daqui a `atraso` milissegundos. `forca` (0 a 1) só vale no quique do dado. */
export function tocar(nome, atraso = 0, forca = 1) {
  if (!ajustes.som || !motor() || ctx.state !== 'running') return;
  SONS[nome]?.(ctx.currentTime + atraso / 1000, forca);
}

export function vibrar(padrao) {
  if (ajustes.vibra) try { navigator.vibrate?.(padrao); } catch { /* aparelho sem vibração */ }
}

// ------------------------------------------------------------ música e mar
// Toada em ré menor, 6/8. Cada compasso: [baixo, notas da melodia (0 = pausa)].
const R = { A2: 110, C3: 130.8, D3: 146.8, F3: 174.6, G3: 196, A3: 220, D4: 293.7, E4: 329.6, F4: 349.2, G4: 392, A4: 440, B4: 466.2, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5 };
const TOADA = [
  ['D3', ['D4', 0, 'F4', 'A4', 0, 'A4']], ['D3', ['G4', 0, 'F4', 'E4', 0, 'D4']], ['C3', ['E4', 0, 'G4', 'C5', 0, 'G4']], ['A2', ['A4', 0, 0, 'E4', 0, 0]],
  ['D3', ['D4', 0, 'F4', 'A4', 0, 'D5']], ['F3', ['C5', 0, 'A4', 'F4', 0, 'A4']], ['C3', ['G4', 0, 'E4', 'G4', 'F4', 'E4']], ['D3', ['D4', 0, 0, 0, 0, 0]],
  ['F3', ['A4', 0, 'C5', 'F5', 0, 'E5']], ['C3', ['E5', 0, 'C5', 'G4', 0, 'C5']], ['G3', ['B4', 0, 'D5', 'D5', 0, 'B4']], ['A2', ['A4', 0, 'E4', 'A4', 0, 0]],
  ['D3', ['D5', 0, 'A4', 'F4', 0, 'A4']], ['G3', ['G4', 0, 'B4', 'D5', 0, 'B4']], ['A2', ['A4', 0, 'G4', 'E4', 0, 'E4']], ['D3', ['D4', 0, 0, 'D4', 0, 0]],
];
const PASSO = 0.21; // segundos por colcheia
let tocando = false; // a tela pediu música
let relogio = 0;
let mar = null;
let compasso = 0;
let proximo = 0;

function agendar() {
  if (!ctx || ctx.state !== 'running') return;
  while (proximo < ctx.currentTime + 0.6) {
    const [baixo, mel] = TOADA[compasso % TOADA.length];
    nota(proximo, R[baixo], { vol: 0.11, dura: PASSO * 2.6, onda: 'triangle', ataque: 0.02 });
    nota(proximo + PASSO * 3, R[baixo] * 1.5, { vol: 0.07, dura: PASSO * 2.4, onda: 'triangle', ataque: 0.02 });
    mel.forEach((n, i) => {
      if (!n) return;
      const t = proximo + i * PASSO;
      nota(t, R[n], { vol: 0.055, dura: PASSO * 1.9, onda: 'triangle', ataque: 0.03 });
      nota(t, R[n] * 1.004, { vol: 0.018, dura: PASSO * 1.7, onda: 'sawtooth', ataque: 0.04 }); // um sopro de sanfona
    });
    proximo += PASSO * 6;
    compasso += 1;
  }
}

function pararMusica() {
  clearInterval(relogio); relogio = 0;
  if (mar) { mar.forEach((x) => { try { x.stop(); } catch { /* já parou */ } }); mar = null; }
}

/** Liga ou desliga a música de fundo e o som do mar. A mesa chama ao abrir e ao fechar. */
export function musica(ligar) {
  if (ligar && tocando && relogio) return; // já está tocando
  tocando = ligar;
  pararMusica();
  if (!ligar || !ajustes.musica || !motor()) return;
  const comecar = () => {
    if (!tocando || relogio || ctx.state !== 'running') return;
    proximo = ctx.currentTime + 0.3;
    relogio = setInterval(agendar, 200);
    // mar: ruído filtrado que sobe e desce devagar
    const fonte = ctx.createBufferSource();
    fonte.buffer = ruido; fonte.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const onda = ctx.createOscillator(); onda.frequency.value = 0.13;
    const fundo = ctx.createGain(); fundo.gain.value = 0.035;
    onda.connect(fundo).connect(g.gain);
    fonte.connect(f).connect(g).connect(saida);
    fonte.start(); onda.start();
    mar = [fonte, onda];
  };
  if (ctx.state === 'running') comecar();
  else { const f = () => { ctx.removeEventListener('statechange', f); comecar(); }; ctx.addEventListener('statechange', f); }
}
