/** O visual de cada mapa: cores do mar e da terra, gelo, vulcão e névoa. Só desenha; as regras estão no motor. */
import { useMemo } from 'react';
import { casasVistas } from '../engine/engine.js';

export const PALETAS = {
  classico: { mar: ['#1f6f8f', '#155270', '#0d3a55'], raso: '#3fb6bd', areia: '#ecd59c', mata: '#5f9b4d' },
  arquipelago: { mar: ['#2aa3ad', '#167a92', '#0c5270'], raso: '#86e6d6', areia: '#f7e6b4', mata: '#4fae5a' },
  gelo: { mar: ['#5b8fb0', '#346789', '#1d4466'], raso: '#c6eaf5', areia: '#f3f9fc', mata: '#cfe3ee', pinheiro: true },
  vulcao: { mar: ['#46506d', '#2d3654', '#181f36'], raso: '#8d7791', areia: '#7b6c62', mata: '#46633f' },
  nevoa: { mar: ['#4f7078', '#3a5760', '#263f49'], raso: '#94b8b4', areia: '#d2ccb1', mata: '#6f8c68' },
};
export const paleta = (tema) => PALETAS[tema] || PALETAS.classico;

const Gelo = ({ x, y, c }) => (
  <g transform={`translate(${x} ${y}) rotate(${(c * 47) % 360})`}>
    <path d="M-15-6L-6-15 9-13 16-3 11 12-5 15-14 8z" fill="#1d4466" fillOpacity=".45" transform="translate(1.5 2.5)" />
    <path d="M-15-6L-6-15 9-13 16-3 11 12-5 15-14 8z" fill="#e6f5fc" stroke="#9fd0e6" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M-9-4l6-6 8 2M-7 7l6 3" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    <path d="M2 1l7 5M-1-3l3 4" stroke="#a9d6ea" strokeWidth="1.3" strokeLinecap="round" fill="none" />
  </g>
);

const Vulcao = ({ x, y, k, monte }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <circle r="27" fill="url(#lava)" className="brasa" />
    {monte && <><path d="M-18 13L-7-9h14l11 22z" fill="#4d3d38" stroke="#201614" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M-18 13L-7-9h5l-6 22z" fill="#6a554d" />
    <path d="M-7-9h14l-2.500 5-3-2.500-2.500 3.500-2-3.500z" fill="#ff7a2e" stroke="#ffd166" strokeWidth=".8" />
    <path d="M-2-5q-3 8 0 17M3.500-4q3 6 1.500 11" stroke="#ffb13b" strokeWidth="1.800" fill="none" strokeLinecap="round" className="lava" /></>}
    <g className="fumaca" fill="#d9d2cf"><circle cx="0" cy="-15" r="5" /><circle cx="5" cy="-22" r="4" /><circle cx="-2" cy="-28" r="3" /></g>
  </g>
);

/** Camada do tema: entra depois da terra e antes das peças. Com `semMata`, o monte do vulcão já está em 3D e sai do desenho. `p` converte casa em [x, y] e `u` é o lado da casa. */
export function Tema({ s, eu, p, u, semMata }) {
  const vistas = useMemo(() => casasVistas(s, eu), [s, eu]);
  const vulcao = s.vulcao != null ? s.ilhas[s.vulcao] : null;
  const meio = vulcao && vulcao.casas.map(p).reduce(([a, b], [x, y]) => [a + x / vulcao.casas.length, b + y / vulcao.casas.length], [0, 0]);
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id="lava"><stop offset="0" stopColor="#ff9a3c" stopOpacity=".85" /><stop offset=".55" stopColor="#ff5a1f" stopOpacity=".35" /><stop offset="1" stopColor="#ff5a1f" stopOpacity="0" /></radialGradient>
        <filter id="bruma" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="7" /></filter>
        <pattern id="fiapos" width="120" height="80" patternUnits="userSpaceOnUse">
          <path d="M5 22q20-12 42 0t44-2M30 60q22-12 44 0t40-4" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="5" strokeLinecap="round" />
        </pattern>
      </defs>
      {s.gelo?.map((c) => { const [x, y] = p(c); return <Gelo key={c} x={x + u / 2} y={y + u / 2} c={c} />; })}
      {meio && <Vulcao x={meio[0] + u / 2} y={meio[1] + u / 2 - (vulcao.casas.length > 1 ? 0 : 9)} k={vulcao.casas.length > 1 ? 1 : 0.7} monte={!semMata} />}
      {vistas && (
        <g className="nevoa">
          <g filter="url(#bruma)">
            {s.casas.map((_, c) => { if (vistas.has(c)) return null; const [x, y] = p(c); return <rect key={c} x={x} y={y} width={u} height={u} fill="#dfe8e6" fillOpacity=".62" />; })}
          </g>
          <g className="fiapos">
            {s.casas.map((_, c) => { if (vistas.has(c)) return null; const [x, y] = p(c); return <rect key={c} x={x} y={y} width={u} height={u} fill="url(#fiapos)" />; })}
          </g>
        </g>
      )}
    </g>
  );
}
