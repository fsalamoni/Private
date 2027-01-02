/** Desenhos da entrada do jogo: logotipo, figura de corpo inteiro, carta náutica em miniatura, silhueta do mar e ilhas da campanha. Só apresentação. */
import { memo, useId } from 'react';
import { PLACAS } from '../engine/data.js';
import { lerDesenho, montarMapa } from '../engine/engine.js';
import { MAPAS } from '../engine/extras.js';
import { Icone, QTD_ROSTOS } from './pecas.jsx';
import { PERSONAGENS } from './personagens.js';
import { projetar, U } from './grade.js';
import { Filtros, Terra } from './Tabuleiro.jsx';
import { paleta, Tema } from './Tema.jsx';

const K = '#2b1a14';

// ------------------------------------------------------------ logotipo

/** Letras da Almendra 700 (licença OFL) em curvas: o logotipo não depende da fonte ter chegado. */
const LETRAS = {
  mare: 'M36.1 -8.4Q36.1 -17.3 32.2 -31.7Q28.2 -46.1 23.6 -57.4L22.7 -57.2L21.2 -41.6Q20 -28.3 20 -13.1Q20 -4 25.1 -1.3L24.7 0.6Q19.1 0 12.7 0Q6.4 0 0 1L-0.5 -2.3Q1.8 -3.5 6.2 -4.4L17.6 -73.7Q13.6 -74.5 10.9 -76L11.4 -79.2Q18.5 -78.1 28.6 -78.1Q38.6 -78.1 45.6 -79L46 -76.9Q41.9 -75.8 41.9 -72.8Q41.9 -70.6 44.9 -57.1Q48 -43.7 50.2 -34L50.9 -30.6L52.1 -31Q52.4 -37.7 62.4 -72.8Q62.4 -75.8 59.3 -76.8L59.6 -78.8Q65.8 -78.1 76.2 -78.1Q86.6 -78.1 92.9 -79.1L93.5 -76.1Q91.1 -74.8 87.8 -73.9Q87.1 -70.6 87.1 -62.9Q87.1 -55.3 89.2 -34.5Q91.2 -13.7 93.1 -4.1Q98.4 -3.2 101.5 -2L101.2 1.1Q93.5 0 83.3 0Q73.1 0 66 1.1L65.5 -2.2Q67.8 -3.6 71 -4.4Q70.8 -32.2 67.1 -57.2L66.2 -57.4Q59.2 -35.4 57.4 -27.1Q55.6 -18.8 55.6 -12.6Q45.2 -9 37.6 -3.6L36 -4.4Q36.1 -5.8 36.1 -8.4ZM104.5 -23Q104.5 -35 112.9 -45.2Q121.3 -55.4 133.6 -60.6Q143.8 -60.6 154.2 -57.1Q157 -60.4 158.3 -64.7L160.9 -63.8Q158.2 -52.2 158.2 -24.2Q158.2 -11.9 159.1 -4.8Q162 -3.5 165.8 -3.2V-0.6Q152.8 -0.6 139.3 1.8L138.5 1Q140.8 -8.9 140.8 -19.1L139.6 -19.2Q135.1 -7.3 124.8 1.8Q115.8 1.8 110.2 -5.7Q104.5 -13.2 104.5 -23ZM123.6 -28.6Q123.6 -12.1 128.8 -12.1Q130.8 -12.1 133.9 -16Q136.9 -19.8 139.7 -27.2Q139.7 -42.5 139.2 -47.6Q136.1 -51.5 130.9 -51.5Q128 -51.5 126 -50.9Q123.6 -41.4 123.6 -28.6ZM170.2 -58.2Q183.1 -58.2 196.7 -60.6L197.5 -59.8Q195.2 -49.9 195.2 -39.7L196.4 -39.6Q202.8 -55.6 210.4 -60.6Q215.8 -60.6 220.7 -58.4V-56.5Q213.5 -46.7 212.8 -32.2H209.9Q209.5 -37 208.7 -40Q206.5 -41 204.2 -41Q198.5 -41 196.2 -31.6Q196.2 -9.4 197.3 -4.2Q202.8 -3.2 207.6 -1.3L207.2 1.2Q199.1 0 187.1 0Q175.2 0 169.1 0.8L168.7 -1.6Q170.6 -2.6 176.2 -4.6Q177.8 -13 177.8 -38.6Q177.6 -48 176.9 -54Q174 -55.3 170.2 -55.6ZM254.5 -11Q259.1 -11 263.5 -13.5Q268 -16 271.2 -19.9L272.8 -18.6Q265.3 -5.3 249.8 1.8Q237.1 1.8 229.6 -5.2Q222.1 -12.1 222.1 -23.8Q222.1 -35.5 230.6 -45.7Q239.2 -55.9 250.4 -60.6Q272.3 -60.6 272.3 -45.5Q272.3 -41.6 271.2 -37.3Q274.4 -35.8 277.2 -35.6L277.1 -33Q276.2 -33 275.4 -33Q260 -33 241.3 -28.9Q241.3 -20 244.1 -15.5Q247 -11 254.5 -11ZM247.6 -51.8Q245.3 -51.8 243.4 -50.9Q241.6 -41.9 241.3 -32.2Q247.3 -34.7 253.3 -36Q253.3 -45.4 252.2 -48.6Q251.2 -51.8 247.6 -51.8ZM265.7 -89.3Q266.8 -89.6 268.7 -89.6Q270.7 -89.6 271.4 -89.4Q272.5 -87.6 273.4 -82.9Q274.3 -78.1 274.4 -74.9L243 -63.2L241.8 -66.1Q256.8 -74.3 265.7 -89.3Z',
  de: 'M25.8 -36.6Q24.4 -30.1 24.4 -17.8Q24.4 -5.6 24.9 -2.1Q26.2 -1.5 27.8 -1.4V-0.3Q22.2 -0.3 16.3 0.8L16 0.4Q17 -3.8 17 -8.3L16.4 -8.3Q14.5 -3.2 10 0.8Q6.1 0.8 3.7 -2.5Q1.2 -5.7 1.2 -10Q1.2 -15.2 4.9 -19.6Q8.5 -24 13.8 -26.3Q15.4 -26.3 17.3 -25.9Q17.3 -31.1 16.9 -34.1Q15.7 -34.7 14 -34.8V-35.9Q19.7 -35.9 25.5 -37ZM9.6 -12.4Q9.6 -5.3 11.8 -5.3Q12.7 -5.3 14 -6.9Q15.3 -8.6 16.5 -11.8Q16.5 -18.4 16.3 -20.6Q15 -22.3 12.7 -22.3Q11.5 -22.3 10.6 -22Q9.6 -17.9 9.6 -12.4ZM43.7 -4.8Q45.7 -4.8 47.6 -5.8Q49.5 -6.9 50.9 -8.6L51.6 -8.1Q48.4 -2.3 41.7 0.8Q36.1 0.8 32.9 -2.2Q29.6 -5.3 29.6 -10.3Q29.6 -15.4 33.3 -19.8Q37 -24.2 41.9 -26.3Q51.4 -26.3 51.4 -19.7Q51.4 -18 50.9 -16.2Q52.3 -15.5 53.5 -15.4L53.5 -14.3Q53.1 -14.3 52.7 -14.3Q46.1 -14.3 38 -12.5Q38 -8.7 39.2 -6.7Q40.4 -4.8 43.7 -4.8ZM40.7 -22.5Q39.7 -22.5 38.8 -22Q38.1 -18.1 38 -13.9Q40.6 -15 43.2 -15.6Q43.2 -19.7 42.7 -21.1Q42.2 -22.5 40.7 -22.5Z',
  saque: 'M27.6 -9.1Q37.7 -9.1 37.7 -17.8Q37.7 -20.6 32.7 -24.7Q27.7 -28.8 21.7 -32.3Q15.7 -35.9 10.7 -40.3Q5.8 -44.8 5.8 -48.2Q5.8 -58.4 14.3 -67.4Q22.9 -76.3 34.1 -79.9Q45.4 -79.9 54.8 -77.3V-74.9Q51.7 -72 50 -66.4Q48.2 -60.8 47.9 -55.2H44.6Q44.6 -61.2 43.9 -65Q38.5 -69.7 31 -69.7Q26.9 -69.7 23.9 -67.8Q21 -65.9 21 -62.6Q21 -59.4 26.2 -55.4Q31.3 -51.4 37.5 -47.9Q43.7 -44.4 48.8 -40Q54 -35.6 54 -32.2Q54 -23.2 44.6 -12.4Q35.3 -1.7 25.8 1.8Q16.1 1.8 6.7 -1Q4.6 0.1 1.7 3.5L-0.7 1.2Q6.7 -6.6 7.8 -24H11.2L11.8 -15.7Q19 -9.1 27.6 -9.1ZM58.7 -23Q58.7 -35 67.1 -45.2Q75.5 -55.4 87.7 -60.6Q97.9 -60.6 108.4 -57.1Q111.1 -60.4 112.4 -64.7L115.1 -63.8Q112.3 -52.2 112.3 -24.2Q112.3 -11.9 113.3 -4.8Q116.2 -3.5 120 -3.2V-0.6Q106.9 -0.6 93.5 1.8L92.6 1Q94.9 -8.9 94.9 -19.1L93.7 -19.2Q89.3 -7.3 79 1.8Q70 1.8 64.3 -5.7Q58.7 -13.2 58.7 -23ZM77.8 -28.6Q77.8 -12.1 82.9 -12.1Q85 -12.1 88 -16Q91.1 -19.8 93.8 -27.2Q93.8 -42.5 93.4 -47.6Q90.2 -51.5 85.1 -51.5Q82.2 -51.5 80.2 -50.9Q77.8 -41.4 77.8 -28.6ZM179.4 -53.9Q177.4 -39.7 177.4 -17.7Q177.4 4.3 178.7 17.3Q182.2 17.9 185.3 18.8L185.5 21.1Q167.4 21.8 151.8 25.9L151 23.4Q156.7 21.4 158 20Q159.1 15.5 159.8 1.7Q160.6 -12.1 160.6 -19.1L159.4 -19.2Q154.9 -7.3 144.6 1.8Q135.6 1.8 130 -5.7Q124.3 -13.2 124.3 -23Q124.3 -35 132.7 -45.2Q141.1 -55.4 153.4 -60.6Q162.4 -60.6 174 -57.1Q179.5 -58.2 184.6 -60.4L185.2 -58.1Q183.6 -56.5 179.4 -53.9ZM142.9 -28.6Q142.9 -12.1 148.1 -12.1Q150.1 -12.1 153.2 -16Q156.2 -19.8 159 -27.2Q159 -42.5 158.5 -47.6Q155.4 -51.5 150.2 -51.5Q147.4 -51.5 145.3 -50.9Q142.9 -41.4 142.9 -28.6ZM214.2 -27.7Q214.2 -19.3 214.9 -15.7Q215.6 -12.1 217.7 -12.1Q220.6 -12.1 223.9 -16.3Q227.2 -20.5 229.4 -27.2Q229.4 -49.4 228.4 -54.6Q224.2 -55.8 220.4 -57.5L220.8 -59.9Q229 -58.8 239.7 -58.8Q250.4 -58.8 256.6 -59.6L256.9 -57.2Q255 -56.2 249.5 -54.2Q247.8 -45.8 247.8 -20.2Q248 -10.8 248.8 -4.8Q251.6 -3.5 255.5 -3.2V-0.6Q242.4 -0.6 229 1.8L228.1 1Q230.4 -8.9 230.4 -19.1L229.2 -19.2Q226.8 -13.1 222.6 -7.2Q218.4 -1.3 213.6 1.8Q202.7 1.8 199 -4.3Q195.2 -10.3 195.2 -22Q195.2 -22.7 195.2 -23.4L195.6 -38.6Q195.6 -40.2 195.6 -44.1Q195.6 -48 194.9 -54Q192 -55.3 188.2 -55.6V-58.2Q202.3 -58.2 215.9 -60.6L216.7 -59.8Q214.2 -49 214.2 -27.7ZM294 -11Q298.6 -11 303 -13.5Q307.4 -16 310.7 -19.9L312.2 -18.6Q304.8 -5.3 289.3 1.8Q276.6 1.8 269.1 -5.2Q261.6 -12.1 261.6 -23.8Q261.6 -35.5 270.1 -45.7Q278.6 -55.9 289.9 -60.6Q311.8 -60.6 311.8 -45.5Q311.8 -41.6 310.7 -37.3Q313.9 -35.8 316.7 -35.6L316.6 -33Q315.7 -33 314.9 -33Q299.5 -33 280.8 -28.9Q280.8 -20 283.6 -15.5Q286.4 -11 294 -11ZM287 -51.8Q284.8 -51.8 282.8 -50.9Q281 -41.9 280.8 -32.2Q286.8 -34.7 292.8 -36Q292.8 -45.4 291.7 -48.6Q290.6 -51.8 287 -51.8Z',
};
/** Cada pedaço: [letras, x, linha de base]. */
const ARRANJO = {
  pilha: { v: '0 0 372 236', em: [['mare', 14, 104], ['de', 302, 104], ['saque', 28, 198]], mares: [[84, 30], [178, 60]] },
  linha: { v: '0 0 704 138', em: [['mare', 12, 104], ['de', 302, 104], ['saque', 372, 104]], mares: [[84, 60]] },
};
const onda = (y, ate) => `M-20 ${y}${'q12-11 24 0t24 0'.repeat(16)}V${ate}H-20z`;
/** "Maré de Saque": a maré que sobe nas letras é de ouro. `linha` põe tudo em uma linha só, para o topo. */
export function Logotipo({ linha, className = '' }) {
  const id = useId();
  const a = ARRANJO[linha ? 'linha' : 'pilha'];
  const letras = a.em.map(([k, x, y]) => <path key={k} d={LETRAS[k]} transform={`translate(${x} ${y})`} />);
  return (
    <svg viewBox={a.v} className={`logotipo ${className}`} role="img" aria-label="Maré de Saque">
      <clipPath id={id}>{letras}</clipPath>
      <g stroke={K} strokeWidth="17" strokeLinejoin="round" fill={K} transform="translate(0 5)">{letras}</g>
      <g stroke={K} strokeWidth="15" strokeLinejoin="round">{letras}</g>
      <g fill="#fbf3dc">{letras}</g>
      <g clipPath={`url(#${id})`}>
        {a.mares.map(([y, h]) => [[-9, '#f8dc94'], [0, '#e7ab2f'], [13, '#c9881f']].map(([d, cor]) => <path key={`${y}${d}`} d={onda(y + d, y + h)} fill={cor} />))}
      </g>
    </svg>
  );
}

// ------------------------------------------------------------ figuras

/** Um dos 16 capitães, de corpo inteiro. O recorte (busto ou figura toda) é de quem usa, por CSS. */
export const Figura = ({ n = 0, className = '', ...resto }) => (
  <img src={`${globalThis.VIDEOS ? '' : import.meta.env.BASE_URL}personagens/${PERSONAGENS[(n || 0) % QTD_ROSTOS]}.webp`} alt="" decoding="async" className={`figura ${className}`} {...resto} />
);

const Ondas = ({ y, cor, d = 0 }) => <path d={`M${-60 - d} ${y}${'q15-14 30 0t30 0'.repeat(26)}V400H-60z`} fill={cor} stroke={K} strokeWidth="3" />;
const RUMOS = Array.from({ length: 32 }, (_, i) => { const g = i * Math.PI / 16; return `M0 0L${(Math.cos(g) * 1200).toFixed(0)} ${(Math.sin(g) * 1200).toFixed(0)}`; }).join('');
/** Linhas de rumo que saem da rosa. */
export const Rumos = () => <svg className="rumos" viewBox="-700 -400 1400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d={RUMOS} stroke="#dca93f" strokeOpacity=".28" /></svg>;
/** Chão da capa: mar de duas cores e o banco de areia onde a tripulação pisa. */
export const Praia = () => (
  <svg className="praia" viewBox="0 0 1400 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <Ondas y={38} cor="#1d6f78" /><Ondas y={66} cor="#2b949a" d={17} />
    <path d="M-60 92q15-9 30 0t30 0 30 0 30 0 30 0 30 0" fill="none" stroke="#a8e3dd" strokeWidth="4" strokeLinecap="round" />
    <path d="M640 150Q700 76 860 70q190-14 340 6 120 14 150 74z" fill="#f0d38e" stroke={K} strokeWidth="4" strokeLinejoin="round" />
    <path d="M660 150q60-36 190-40 210-12 370 8 80 8 120 32z" fill="#d9ad62" />
    <path d="M1288 120l24 13M1312 118l-23 17" stroke={K} strokeWidth="13" strokeLinecap="round" /><path d="M1288 120l24 13M1312 118l-23 17" stroke="#d8383c" strokeWidth="7" strokeLinecap="round" />
  </svg>
);

// ------------------------------------------------------------ miniaturas do mapa do jogo

const disposicao = (n) => Array.from({ length: n }, (_, i) => ({ placa: i % PLACAS.length, face: i < PLACAS.length ? 'a' : 'b', giro: 0 }));
const prontos = {};
const mapaDe = (tema) => { prontos[tema] ||= montarMapa(disposicao(6), 18, MAPAS[tema].placas); return prontos[tema]; };

/** Pedaço de verdade do mapa do jogo, com a mesma terra e o mesmo mar. `desenho` mostra um mapa do editor. */
export const CartaMar = memo(({ tema, desenho }) => {
  const m = desenho ? lerDesenho(desenho) : mapaDe(tema);
  const maior = m.ilhas.reduce((a, x, i) => (x.tipo === 'recurso' && x.casas[0] < 72 && x.casas[0] % 18 < 8 && x.casas.length > (m.ilhas[a]?.casas.length || 0) ? i : a), 0);
  const livre = (c) => m.casas[c] < 0 && !m.ilhas.some((i) => i.portos.includes(c));
  const s = { ...m, mapa: tema, navios: [], jogadores: [], fim: true, gelo: tema === 'gelo' ? m.casas.flatMap((_, c) => (livre(c) && (c * 7) % 9 === 1 ? [c] : [])) : [], vulcao: tema === 'vulcao' && !desenho ? maior : null };
  const p = (c) => projetar(s, c);
  const w = desenho ? m.colunas * U : 380;
  const h = desenho ? 12 * U : 230;
  const mar = paleta(tema).mar;
  return (
    <svg className="carta-mar" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <Filtros tema={tema} />
      <rect width={w} height={h} fill={mar[0]} /><path d={`M0 ${h * .7}Q${w / 2} ${h * .45} ${w} ${h * .8}V${h}H0z`} fill={mar[1]} />
      <rect width={w} height={h} fill="url(#ondas)" />
      <Terra s={s} /><Tema s={s} p={p} u={U} />
      {tema === 'nevoa' && <g fill="#e6eeec" fillOpacity=".9"><path d={`M${w * .5} -20q-30 40 10 70-50 30-10 80-60 30-20 90-20 40 10 100H${w + 20}V-20z`} /><path d="M-20 210q50-26 90 4 50-10 70 26 40 0 50 70H-20z" fillOpacity=".75" /><path d={`M${w * .62} 60h120M${w * .7} 130h130M${w * .6} 205h110`} stroke="#b9cbc9" strokeWidth="9" strokeLinecap="round" /></g>}
    </svg>
  );
});

/** Silhueta do mar em escala: uma casa tem sempre o mesmo tamanho, então mapa maior aparece maior. */
export const Silhueta = memo(({ placas: [l, a] }) => {
  const m = montarMapa(disposicao(l * a), l * 6, PLACAS, a * 6);
  const mesma = (c, d) => m.casas[c] >= 0 && m.casas[c] === m.casas[c + d];
  const terra = m.casas.map((v, c) => (v < 0 ? '' : `M${c % m.colunas + .5} ${Math.floor(c / m.colunas) + .5}h${mesma(c, 1) ? 1 : .01}${mesma(c, m.colunas) ? `M${c % m.colunas + .5} ${Math.floor(c / m.colunas) + .5}v1` : ''}`)).join('');
  return (
    <svg className="silhueta" viewBox={`-.6 -.6 ${l * 6 + 1.2} ${a * 6 + 1.2}`} style={{ '--l': l }} aria-hidden="true">
      <rect x="-.3" y="-.3" width={l * 6 + .6} height={a * 6 + .6} fill="#1f6f8f" stroke={K} strokeWidth=".6" /><g fill="none" strokeLinecap="round"><path d={terra} stroke="#f0d38e" strokeWidth="1.3" /><path d={terra} stroke="#5f9b4d" strokeWidth=".6" /></g>
    </svg>
  );
});

// ------------------------------------------------------------ ilhas da campanha

const palmeira = <Icone nome="ilha" t={48} />;
const ILHAS = {
  classico: <svg x="14" y="2" width="68" height="68">{palmeira}</svg>,
  arquipelago: <>{[[2, 22, 40], [50, 26, 42], [25, 0, 40]].map(([x, y, t]) => <svg key={x} x={x} y={y} width={t} height={t} viewBox="0 0 48 48">{palmeira}</svg>)}</>,
  gelo: <g strokeWidth="3"><path d="M8 62l12-30 10-4 10-20 12 6 8 18 14 6 14 24z" fill="#eef9fe" /><path d="M52 14l8 18 14 6 14 24H56l-8-22z" fill="#a9d3e6" stroke="none" /><path d="M8 62l12-30 10-4 10-20 12 6 8 18 14 6 14 24zM40 8l8 32M30 28l6 12" fill="none" /></g>,
  vulcao: <g strokeWidth="3"><path d="M6 63q10-8 16-10l18-34h18l18 34q8 2 14 10z" fill="#6a554d" /><path d="M52 19h6l18 34q8 2 14 10H58z" fill="#43332e" stroke="none" /><path d="M40 19h18l-2 10-5-5-3 20-5-16-4 6z" fill="#ff7a2e" /><path d="M42 12q-8-2-6-8 8-6 14-1 10-3 10 5-4 6-10 4z" fill="#e6dcd6" /><path d="M6 63q10-8 16-10l18-34h18l18 34q8 2 14 10z" fill="none" /></g>,
  nevoa: <><svg x="20" y="0" width="60" height="60" viewBox="0 0 48 48">{palmeira}</svg><path d="M6 64q-8-10 4-15 2-10 14-7 8-9 18 0 9-8 18 0 12-5 16 5 14 2 12 17z" fill="#eef3f1" strokeWidth="3" /><path d="M20 55h20M50 52h24" stroke="#9db3b1" strokeWidth="3" /></>,
};
export const Ilha = ({ mapa }) => <svg viewBox="0 0 96 70" className="ilha" aria-hidden="true" stroke={K} strokeLinejoin="round" strokeLinecap="round">{ILHAS[mapa]}</svg>;
