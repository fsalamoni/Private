/**
 * Onde cada casa fica no desenho, nos dois mapas (quadrado e hexágono). O mapa plano, a Vista 3D e a
 * impressão usam estas contas; as regras de vizinhança estão no motor.
 */
import { centro, emHex, linhasDe } from '../engine/engine.js';

export const U = 40; // distância entre o centro de duas casas vizinhas
const RAIO = U / Math.sqrt(3); // do centro à ponta do hexágono

/** Canto do quadro de 40 × 40 em volta do centro da casa. Em tela em pé o mapa deita: linhas viram colunas e as casas ficam maiores. */
export function projetar(s, casa, deitado) {
  const [x, y] = centro(s, casa).map((v) => v * U);
  const b = emHex(s) ? y + RAIO - U / 2 : y; // a ponta de cima da primeira linha encosta na borda
  return deitado ? [b, x] : [x, b];
}

/** Largura e altura do mar. Múltiplos de 5, para o relevo da Vista 3D cair certo na borda. */
export function medidas(s, deitado) {
  const l = linhasDe(s);
  const m = emHex(s) ? [(s.colunas + 0.5) * U, Math.ceil(((l - 1) * U * Math.sqrt(0.75) + 2 * RAIO) / 5) * 5] : [s.colunas * U, l * U];
  return deitado ? m.reverse() : m;
}

/** Casa que fica no ponto (x, y) do desenho, ou null fora do mapa. */
export function casaEm(s, x, y, deitado) {
  const [a, b] = deitado ? [y, x] : [x, y];
  const l = linhasDe(s);
  const na = (r, c) => (r >= 0 && c >= 0 && r < l && c < s.colunas ? r * s.colunas + c : null);
  if (!emHex(s)) return na(Math.floor(b / U), Math.floor(a / U));
  // a casa é a do centro mais perto, e ele só pode estar na linha mais próxima ou nas duas ao lado dela
  const perto = Math.round((b - RAIO) / (U * Math.sqrt(0.75)));
  let melhor = null;
  for (let r = perto - 1; r <= perto + 1; r += 1) {
    const desvio = Math.abs(r % 2) / 2;
    const c = Math.floor(a / U - desvio);
    const d = Math.hypot((c + desvio + 0.5) * U - a, RAIO + r * U * Math.sqrt(0.75) - b);
    if (!melhor || d < melhor.d) melhor = { r, c, d };
  }
  return melhor.d <= RAIO ? na(melhor.r, melhor.c) : null;
}

/** Pontas da casa. `folga` encolhe o desenho (ou aumenta, se negativa). */
export function pontas(s, casa, deitado, folga = 0) {
  const [x, y] = projetar(s, casa, deitado).map((v) => v + U / 2);
  const m = U / 2 - folga;
  if (!emHex(s)) return [[x - m, y - m], [x + m, y - m], [x + m, y + m], [x - m, y + m]];
  return Array.from({ length: 6 }, (_, k) => {
    const [a, b] = [Math.sin((k * Math.PI) / 3), Math.cos((k * Math.PI) / 3)].map((v) => (v * m * 2) / Math.sqrt(3));
    return deitado ? [x + b, y + a] : [x + a, y + b];
  });
}
const n1 = (v) => Math.round(v * 10) / 10;
export const contorno = (s, casa, deitado, folga) => `M${pontas(s, casa, deitado, folga).map((q) => q.map(n1).join(' ')).join('L')}z`;

/** Linha em volta de um grupo de casas: só os lados que não ficam entre duas delas. */
export function volta(s, casas, deitado) {
  const lados = new Map();
  casas.forEach((c) => pontas(s, c, deitado).forEach((a, i, l) => {
    const b = l[(i + 1) % l.length];
    const k = `${Math.round(a[0] + b[0])}|${Math.round(a[1] + b[1])}`;
    if (lados.has(k)) lados.delete(k); else lados.set(k, `M${a.map(n1).join(' ')}L${b.map(n1).join(' ')}`);
  }));
  return [...lados.values()].join('');
}
