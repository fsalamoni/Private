/** O mapa em SVG. Só desenha e avisa qual casa foi tocada; quem decide é a Mesa. */
import { lazy, memo, Suspense, useMemo, useRef, useState } from 'react';
import { coord, emHex, jogador, linhasDe, naTempestade, ventoDe, vizinhas } from '../engine/engine.js';
import { limitesDe } from '../engine/regras.js';
import { contorno, medidas, projetar, U, volta } from './grade.js';
import { COROAS } from '../engine/modos.js';
import { COR_REGIAO, nomeDoNavio, SeloCarga, SeloCoroa, SeloFrota, SeloRecurso } from './Modos.jsx';
import { paleta, Tema } from './Tema.jsx';
import { Simbolo, velaDe } from './visuais.jsx';
import { NOME_RECURSO } from './pecas.jsx';
import { ajustar, useAjustes } from './som.js';

const Cena3D = lazy(() => import('./Cena3D.jsx'));
const LETRAS = 'ABCDEFGHIJKLMNOPQR';

/** Efeito "goo": junta casas vizinhas em uma costa contínua. */
export const Filtros = ({ tema }) => (
  <defs>
    <filter id="costa" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="5" result="b" />
      <feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
    </filter>
    <filter id="sombra" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="2" stdDeviation="1.6" floodColor="#04121d" floodOpacity=".55" />
    </filter>
    <radialGradient id="mar" cx="45%" cy="40%" r="80%">
      <stop offset="0" stopColor={paleta(tema).mar[0]} /><stop offset=".6" stopColor={paleta(tema).mar[1]} /><stop offset="1" stopColor={paleta(tema).mar[2]} />
    </radialGradient>
    <pattern id="ondas" width="80" height="40" patternUnits="userSpaceOnUse">
      <path d="M6 13q6-6 12 0t12 0M46 32q6-6 12 0t12 0" fill="none" stroke="#bfe6ee" strokeOpacity=".13" strokeWidth="1.6" strokeLinecap="round" />
    </pattern>
  </defs>
);

const Palmeira = ({ x, y, k = 1, pinheiro }) => (pinheiro ? (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M0 10V4" stroke="#5a3a22" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M0-12l6 8H3l5 7H-8l5-7h-3z" fill="#2f6b62" stroke="#1d4a45" strokeWidth=".8" strokeLinejoin="round" />
    <path d="M0-12l3 4-3 1-3-1z" fill="#fff" />
  </g>
) : (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M0 9Q1 2 -1 -4" stroke="#6d4524" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <path d="M-1-4q-8-3-10 3 5-3 10-3zM-1-4q8-4 11 2-5-2-11-2zM-1-4q-5-8-10-6 6 1 10 6zM-1-4q3-8 9-7-5 2-9 7z" fill="#1c6b3c" />
  </g>
));

export const Caveira = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`} fill="#fff7e2">
    <path d="M-4.6-1a4.6 4.6 0 1 1 9.2 0c0 1.6-.8 2.6-1.8 3.2v1.9h-5.6V2.2C-3.800 1.6-4.600.6-4.600-1z" />
    <circle cx="-1.8" cy="-.8" r="1.200" fill="#5b1410" /><circle cx="1.800" cy="-.8" r="1.200" fill="#5b1410" />
  </g>
);

export const Ancora = ({ x, y, k = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} fill="none" stroke="#ffe7a6" strokeWidth="2" strokeLinecap="round">
    <circle cx="0" cy="-7" r="2.400" /><path d="M0-4.500V8M-4.500-1.500h9M-7 3q1 5 7 5t7-5" />
  </g>
);

/** Terra, portos e barreiras. Não muda durante a partida, por isso é memo. */
export const Terra = memo(({ s, deitado, semMata }) => {
  const p = (c) => projetar(s, c, deitado);
  const cor = paleta(s.mapa);
  const terra = s.casas.flatMap((v, i) => (v >= 0 ? [i] : []));
  // Entre casas vizinhas da mesma ilha entra um elo, para a costa não abrir fresta.
  const quad = (folga, cor) => s.ilhas.flatMap((ilha) => ilha.casas.flatMap((c) => {
    const [x, y] = p(c);
    if (emHex(s)) return [
      <path key={c} d={contorno(s, c, deitado, folga + 2)} fill={cor} stroke={cor} strokeWidth="4" strokeLinejoin="round" />,
      ...vizinhas(s, c).filter((v) => v > c && ilha.casas.includes(v)).map((v) => { const [a, b] = p(v); return <path key={`${c}-${v}`} d={`M${x + 20} ${y + 20}L${a + 20} ${b + 20}`} stroke={cor} strokeWidth={36 - 2 * folga} />; }),
    ];
    const dir = [1, s.colunas].filter((d) => ilha.casas.includes(c + d) && (d > 1 || (c + 1) % s.colunas)).map((d) => p(c + d));
    return [
      <rect key={`${c}`} x={x + folga} y={y + folga} width={U - 2 * folga} height={U - 2 * folga} rx={9} fill={cor} />,
      ...dir.map(([a, b], k) => (
        <rect key={`${c}-${k}`} x={Math.min(x, a) + folga} y={Math.min(y, b) + folga}
          width={Math.abs(a - x) + U - 2 * folga} height={Math.abs(b - y) + U - 2 * folga} rx={9} fill={cor} />
      )),
    ];
  }));
  return (
    <g>
      <g className="base" filter="url(#costa)" opacity=".5">{quad(-6, cor.raso)}</g>
      <g className="base" filter="url(#costa)">{quad(1, cor.areia)}</g>
      <g className="base" filter="url(#costa)">{quad(7, cor.mata)}</g>
      {s.muros.map((m) => {
        const [[ax, ay], [bx, by]] = m.split('|').map((c) => p(Number(c)));
        const [x, y] = [(ax + bx) / 2 + 20, (ay + by) / 2 + 20];
        const giro = Math.atan2(by - ay, bx - ax) * (180 / Math.PI); // a cerca fica de través entre as duas casas
        const m2 = emHex(s) ? 10 : 16;
        return (
          <g key={m} className="base" strokeLinecap="round" strokeWidth="7" transform={`translate(${x} ${y}) rotate(${giro})`}>
            <path d={`M0 ${-m2}v${2 * m2}`} stroke="#e2c78a" />
            <path d={`M0 ${1 - m2}v${2 * m2 - 2}`} stroke="#7a5a3a" strokeWidth="3.500" strokeDasharray="4 5" />
          </g>
        );
      })}
      {!semMata && terra.map((c) => {
        const [x, y] = p(c);
        const ilha = s.ilhas[s.casas[c]];
        const k = ilha.casas.indexOf(c);
        return ilha.tipo === 'normal' || k > 0
          ? <Palmeira key={c} x={x + 13 + ((c * 7) % 14)} y={y + 20 + ((c * 5) % 7)} k={0.95} pinheiro={cor.pinheiro} /> : null;
      })}
      {s.ilhas.filter((i) => i.tipo === 'mercante').map((i) => {
        const [x, y] = p(i.casas[0]);
        return (
          <g key={i.id} className="base" transform={`translate(${x + 20} ${y + 20})`}>
            <ellipse cy="0" rx="9" ry="11" fill="#a4622d" stroke="#5f3414" strokeWidth="1.500" />
            <path d="M-8-5H8M-8 5H8" stroke="#f0c75e" strokeWidth="2.200" /><path d="M0-10V10" stroke="#5f3414" />
          </g>
        );
      })}
      {s.ilhas.flatMap((i) => i.portos).map((c) => {
        const [x, y] = p(c);
        return <g key={c}><circle cx={x + 20} cy={y + 20} r="13" fill="#0b2c42" fillOpacity=".55" /><Ancora x={x + 20} y={y + 20} /></g>;
      })}
    </g>
  );
});

/** Mancha no mar em volta das ilhas de cada região, vazada na terra para não cobrir as ilhas do 3D. Não muda durante a partida. */
const Regioes = memo(({ s, deitado }) => {
  const casas = (ilhas, folga, mais) => <path d={ilhas.flatMap((i) => s.ilhas[i].casas).map((c) => contorno(s, c, deitado, folga)).join('')} {...mais} />;
  return (
    <g mask="url(#so-o-mar)" pointerEvents="none">
      <mask id="so-o-mar" maskUnits="userSpaceOnUse" x="-100" y="-100" width="9999" height="9999">
        <rect x="-100" y="-100" width="9999" height="9999" fill="#fff" />{casas(s.regioes.flatMap((r) => r.ilhas), -1, { fill: '#000' })}
      </mask>
      {s.regioes.map((r) => <g key={r.id} filter="url(#costa)" opacity=".7">{casas(r.ilhas, -4, { fill: COR_REGIAO[r.id], stroke: COR_REGIAO[r.id], strokeWidth: 16, strokeLinejoin: 'round' })}</g>)}
    </g>
  );
}, (a, b) => a.s.casas === b.s.casas && a.deitado === b.deitado);

/** Com o 3D ligado (`base`), sobra a ficha: dono, seleção, vidas e canhões. O casco vem da Cena3D. */
const Navio = ({ n, vidas, cor, selecionado, meu, base, visual, vela = velaDe(visual) }) => (base ? (
  <g className="navio-arte">
    {selecionado && <ellipse rx="21" ry="15" cy="5" fill="none" stroke="#fff" strokeWidth="2.500" strokeDasharray="5 4" />}
    <ellipse rx="17.500" ry="12" cy="5" fill={cor} fillOpacity=".3" stroke={cor} strokeWidth={meu ? 2.6 : 1.6} />
    {Array.from({ length: n.canhoes }, (_, i) => <circle key={`c${i}`} cx={i % 2 ? 16 : -16} cy={13 - 6 * Math.floor(i / 2)} r="2.400" fill="#111" stroke="#f0c75e" strokeWidth=".9" />)}
    {Array.from({ length: vidas }, (_, i) => <circle key={i} cx={(i - (vidas - 1) / 2) * 7} cy="18" r="2.700" fill={i < n.vidas ? '#ff5a4f' : '#1c2b37'} stroke="#fff" strokeWidth=".8" />)}
  </g>
) : (
  <g className="navio-arte" filter="url(#sombra)">
    {selecionado && <circle r="19" fill="none" stroke="#fff" strokeWidth="2.500" strokeDasharray="5 4" />}
    <circle r="16.500" fill={cor} fillOpacity=".38" stroke={cor} strokeWidth={meu ? 2.6 : 1.6} />
    <path d="M-13 4h26q-2 8-8 8H-7q-5 0-6-8z" fill="#7b4a24" stroke="#3c200c" strokeWidth="1.200" />
    <path d="M-12 6.500H11" stroke="#d9a65a" strokeWidth="1.300" />
    {[-6, 6].slice(0, Math.max(1, n.mastros)).map((x, i, a) => {
      const cx = a.length === 1 ? 0 : x;
      return (
        <g key={x}><path d={`M${cx} 4v-17`} stroke="#3c200c" strokeWidth="1.600" />
          <path d={`M${cx + 0.8}-12q${a.length === 1 ? 10 : 7} 5 0 13z M${cx - 0.8}-11q-6 5 0 11z`} fill={vela.cor} fillOpacity={n.mastros ? 1 : 0.8} stroke={cor} strokeWidth="1.300" />
          {vela.faixa && <path d={`M${cx + 1}-7h${a.length === 1 ? 6 : 4.5}M${cx - 1}-6.500h-3`} stroke={vela.faixa} strokeWidth="2.600" />}</g>
      );
    })}
    {Array.from({ length: n.canhoes }, (_, i) => <circle key={i} cx={n.canhoes > 2 ? (i - (n.canhoes - 1) / 2) * 6 : -5 + i * 9} cy="8.500" r="2.200" fill="#111" stroke="#f0c75e" strokeWidth=".9" />)}
    {Array.from({ length: vidas }, (_, i) => <circle key={i} cx={(i - (vidas - 1) / 2) * 7} cy="16.500" r="2.700" fill={i < n.vidas ? '#ff5a4f' : '#1c2b37'} stroke="#fff" strokeWidth=".8" />)}
  </g>
));

/** Por cima do 3D: a bandeira dos navios das Coroas, a carga do tesouro e, com `numeros`, o número de cada capitão, para não depender da cor. */
const Marcas = ({ s, cores, p, vb, numeros }) => {
  const n = (id) => s.jogadores.findIndex((j) => j.id === id) + 1;
  const marca = (chave, x, y, dono) => <g key={chave} transform={`translate(${x} ${y})`}><circle r="8" fill="#0a1822" stroke={cores[dono]} strokeWidth="2" /><text y="4">{n(dono)}</text></g>;
  return (
    <svg className="marcas" viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} aria-hidden="true">
      {numeros && s.ilhas.filter((i) => i.dono).map((i) => { const [x, y] = p(i.casas[0]); return marca(`i${i.id}`, x + 6, y + 30, i.dono); })}
      {s.navios.filter((v) => v.casa != null && (v.classe || v.carga)).map((v) => { const [x, y] = p(v.casa); return (
        <g key={`s${v.id}`} transform={`translate(${x} ${y})`}>{v.classe && <g transform="translate(34 5)"><SeloFrota sigla={COROAS[v.dono].sigla} cor={cores[v.dono]} /></g>}{v.carga && <g transform="translate(7 5)"><SeloCarga /></g>}</g>
      ); })}
      {numeros && s.navios.filter((v) => v.casa != null && !v.classe).map((v) => { const [x, y] = p(v.casa); return marca(v.id, x + 34, y + 6, v.dono); })}
    </svg>
  );
};

export default function Tabuleiro({ s, cores, eu, deitado: emPe, selecionado, passos, alvos = [], xs = [], livres = [], aoTocar, foco, aoCentrar }) {
  const { tresD, marcas, vista } = useAjustes();
  const [pronto, setPronto] = useState(false);
  const livre = tresD && pronto && vista; // vista 3D que gira: o mapa desenhado some e vira a pele do relevo
  const deitado = emPe && !livre; // no celular o palco é baixo e largo: em 3D o mapa fica de lado e enche o quadro
  const LINHAS = linhasDe(s);
  const [W, H] = medidas(s, deitado);
  const M = 18;
  const p = (c) => projetar(s, c, deitado);
  // no hexágono as linhas alternam meia casa: o número da coluna fica no meio das duas posições
  const reguaX = (i) => (deitado ? p(i * s.colunas)[0] + 20 : p(i)[0] + (emHex(s) ? 30 : 20));
  const reguaY = (i) => (deitado ? p(i)[1] + (emHex(s) ? 34 : 24) : p(i * s.colunas)[1] + 24);
  const visual = (id) => jogador(s, id)?.visual;
  const casas = useMemo(() => s.casas.map((_, i) => i), [s.casas]);
  const linhasDaGrade = useMemo(() => (emHex(s) ? casas.map((c) => contorno(s, c, deitado)).join('')
    : [...Array(Math.round(W / U) - 1).keys()].map((i) => `M${(i + 1) * U} 0V${H}`).join('') + [...Array(Math.round(H / U) - 1).keys()].map((i) => `M0 ${(i + 1) * U}H${W}`).join('')), [s.grade, casas, deitado, W, H]);
  const rot = (i, lado) => (lado ? LETRAS[i] : i + 1);
  const nome = (c) => {
    const n = s.navios.find((x) => x.casa === c);
    const ilha = s.casas[c] >= 0 ? s.ilhas[s.casas[c]] : s.ilhas.find((i) => i.portos.includes(c));
    const regiao = ilha && s.regioes?.[ilha.regiao];
    return `${coord(s, c)}${ilha ? `, ${s.casas[c] >= 0 ? '' : 'porto de '}${ilha.nome}${ilha.recurso ? `, rende ${NOME_RECURSO[ilha.recurso]}` : ''}${regiao ? `, região ${regiao.nome}` : ''}` : ''}${n ? `, ${nomeDoNavio(s, n)}${n.carga ? ' com a carga do tesouro' : ''}` : ''}`;
  };
  const [tx, ty] = s.tempestade == null ? [0, 0] : p(s.tempestade);
  const cobertas = emHex(s) ? casas.filter((c) => naTempestade(s, c)) : [];
  const vento = s.fim || !s.turno ? null : ventoDe(s);
  const desenho = useRef(null);
  const [mata, setMata] = useState(false); // as árvores 3D já estão no mapa: as desenhadas saem
  const vb = { x: -M, y: -M, w: W + 2 * M, h: H + 2 * M };
  // o toque na vista livre aciona a mesma casa do mapa desenhado
  const tocar3d = (c) => desenho.current?.querySelector(`[data-casa="${c}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

  return (
    <div className={livre ? 'tabuleiro-caixa livre' : 'tabuleiro-caixa'}>
    <svg ref={desenho} className="tabuleiro" onFocus={(e) => { if (livre && e.target.matches(':focus-visible')) ajustar({ vista: false }); }} viewBox={`${-M} ${-M} ${W + 2 * M} ${H + 2 * M}`} role="group" aria-label="Mapa da partida">
      <Filtros tema={s.mapa} />
      {/* `base` é o desenho do mar e da terra; na vista 3D livre ele dá lugar à água e ao relevo de verdade */}
      <g className="base">
        <rect x={-M} y={-M} width={W + 2 * M} height={H + 2 * M} rx="8" fill="#4a2d18" />
        <rect x="-3" y="-3" width={W + 6} height={H + 6} fill="#d9a441" />
        <rect width={W} height={H} fill="url(#mar)" /><rect width={W} height={H} fill="url(#ondas)" />
      </g>
      {Array.from({ length: deitado ? LINHAS : s.colunas }, (_, i) => [-7, H + 13].map((y) => (
        <text key={`x${i}${y}`} x={reguaX(i)} y={y} className="regua">{rot(i, deitado)}</text>
      )))}
      {Array.from({ length: deitado ? s.colunas : LINHAS }, (_, i) => [-10, W + 10].map((x) => (
        <text key={`y${i}${x}`} x={x} y={reguaY(i)} className="regua">{rot(i, !deitado)}</text>
      )))}
      <path d={linhasDaGrade} stroke="#d5f1f5" strokeOpacity={emHex(s) ? 0.28 : 0.1} fill="none" />
      {s.regioes && <Regioes s={s} deitado={deitado} />}
      <Terra s={s} deitado={deitado} semMata={tresD && mata} />
      {/* regra do vento: setas no mar mostram para onde ele sopra neste turno */}
      {vento != null && casas.filter((c) => s.casas[c] < 0 && (c * 7) % 11 === 3).map((c) => { const [x, y] = p(c); return <path key={c} transform={`translate(${x + 20} ${y + 20}) rotate(${deitado ? 90 - vento : vento})`} d="M-12 0H11M4-6L11 0 4 6" fill="none" stroke="#eafcff" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />; })}
      <Tema s={s} eu={eu} p={p} u={U} deitado={deitado} semMata={tresD && mata} />

      {s.ilhas.filter((i) => i.tipo === 'recurso').map((i) => {
        const [x, y] = p(i.casas[0]);
        const cor = i.dono && cores[i.dono];
        const w = 8 + i.caveiras * 10;
        return (
          <g key={i.id} className="base" transform={`translate(${x + 20} ${y + 20})`}>
            {cor && <g className="bandeira"><path d="M0-4v-24" stroke="#2c1708" strokeWidth="2" /><path d="M1-28h21l-4 7 4 7H1z" fill={cor} stroke="#14202a" strokeWidth="1" />
              <g transform="translate(2.500 -27) scale(.5)"><Simbolo visual={visual(i.dono)} cor="#14202a" /></g></g>}
            <rect x={-w / 2} y="-7" width={w} height="14" rx="7" fill="#7a1f18" stroke={cor || '#ffe7a6'} strokeWidth="1.500" />
            {Array.from({ length: i.caveiras }, (_, k) => <Caveira key={k} x={(k - (i.caveiras - 1) / 2) * 10} y={0} />)}
          </g>
        );
      })}

      {/* fora de `base`: aparecem também na vista 3D livre */}
      {s.ilhas.filter((i) => i.recurso || i.id === s.coroa).map((i) => {
        const [x, y] = p(i.casas[0]);
        return (
          <g key={i.id} pointerEvents="none">
            {i.recurso && <g transform={`translate(${x + 31} ${y + 34})`}><SeloRecurso nome={i.recurso} cor={s.regioes ? COR_REGIAO[i.regiao] : undefined} /></g>}
            {i.id === s.coroa && <g transform={`translate(${x + 10} ${y + 5})`}><SeloCoroa /></g>}
          </g>
        );
      })}

      {s.xs.map((x, i) => {
        const [a, b] = p(x);
        const junto = s.xs.slice(0, i).filter((k) => k === x).length * 6;
        return (
          <g key={i} transform={`translate(${a + 20 + junto} ${b + 20 - junto})`} className={xs.includes(i) ? 'xis ativo' : 'xis'}>
            <path d="M-9-9L9 9M9-9L-9 9" stroke="#fff3d6" strokeWidth="8" strokeLinecap="round" /><path d="M-9-9L9 9M9-9L-9 9" stroke="#d8281f" strokeWidth="5" strokeLinecap="round" />
          </g>
        );
      })}

      {/* rota de carta náutica: o tracejado liga cada casa à anterior no caminho que o navio faria */}
      {passos && <path className="derroteiro" d={[...passos].map(([c, v]) => { const [[x, y], [a, b]] = [p(v.de), p(c)]; return `M${x + 20} ${y + 20}L${a + 20} ${b + 20}`; }).join('')} />}
      {passos && [...passos.keys()].map((c) => { const [x, y] = p(c); return <circle key={c} cx={x + 20} cy={y + 20} r="7" className="passo" />; })}
      {livres.map((c) => { const [x, y] = p(c); return <g key={c} transform={`translate(${x + 20} ${y + 20})`} className="livre"><circle r="16" /><path d="M0-20v7M0 13v7M-20 0h7M13 0h7" /></g>; })}

      {s.navios.map((n) => {
        const [x, y] = p(n.casa);
        return (
          <g key={n.id} className="navio" style={{ transform: `translate(${x + 20}px, ${y + 18}px)` }}>
            <Navio n={n} vidas={limitesDe(s).vidas} cor={cores[n.dono]} meu={n.dono === eu} visual={visual(n.dono)} selecionado={n.id === selecionado} base={tresD && pronto} />
          </g>
        );
      })}

      {s.tempestade != null && (
        <g className="tempestade" style={{ transform: `translate(${tx - U}px, ${ty - U}px)` }} pointerEvents="none">
          {emHex(s) ? (
            <g transform={`translate(${U - tx} ${U - ty})`}>
              <path d={cobertas.map((c) => contorno(s, c, deitado)).join('')} fill="#101827" fillOpacity=".5" />
              <path d={volta(s, cobertas, deitado)} fill="none" stroke="#ff8d7b" strokeWidth="2.500" strokeDasharray="9 6" />
            </g>
          ) : <rect width={3 * U} height={3 * U} rx="14" fill="#101827" fillOpacity=".5" stroke="#ff8d7b" strokeWidth="2.500" strokeDasharray="9 6" />}
          <g className="redemoinho" fill="none" stroke="#dfe9f2" strokeLinecap="round" strokeOpacity=".5">
            <path d="M60 60m-8 0a8 8 0 1 1 14 6a22 22 0 1 1 10-22" strokeWidth="4" /><path d="M60 60m38 6a40 40 0 1 1-20-42" strokeWidth="5" /><path d="M22 74a42 42 0 0 0 40 28" strokeWidth="3" />
          </g>
          <path className="raio" d="M66 34l-14 24h11l-7 22 20-29H65l8-17z" fill="#ffe27a" />
        </g>
      )}

      {alvos.map((c) => { const [x, y] = p(c); return <g key={c} transform={`translate(${x + 20} ${y + 20})`} className="mira"><circle r="17" /><path d="M0-23v11M0 12v11M-23 0h11M12 0h11" /></g>; })}
      {foco != null && (() => { const [x, y] = p(foco); return <circle key={foco} cx={x + 20} cy={y + 20} r="24" className="foco" />; })()}

      {aoTocar && casas.map((c) => {
        const util = passos?.has(c) || alvos.includes(c) || livres.includes(c) || s.navios.some((n) => n.casa === c && n.dono === eu);
        return (
          <path key={c} d={contorno(s, c, deitado)} className={util ? 'toque util' : 'toque'} data-casa={c}
            {...(util ? { role: 'button', tabIndex: 0, 'aria-label': nome(c), onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aoTocar(c); } } } : {})}
            onClick={() => aoTocar(c)}><title>{nome(c)}</title></path>
        );
      })}
      {livre && <Marcas s={s} cores={cores} p={p} vb={vb} numeros={marcas} />}
    </svg>
    {tresD && <Suspense fallback={null}><Cena3D s={s} eu={eu} cores={cores} deitado={deitado} vb={vb} aoPronto={setPronto} aoMata={setMata} livre={livre} svg={desenho} aoCasa={tocar3d} /></Suspense>}
    {tresD && pronto && (
      <button type="button" className="vista" aria-pressed={Boolean(vista)} onClick={() => ajustar({ vista: !vista })}
        title={vista ? 'Voltar ao mapa visto de cima' : 'Girar e aproximar o mapa em 3D'}>{vista ? 'Vista de cima' : 'Vista 3D'}</button>
    )}
    {livre && <button type="button" className="vista centro" onClick={() => { desenho.current?.parentNode.querySelector('.cena3d')?.dispatchEvent(new Event('recentrar')); aoCentrar?.(); }}>Centralizar</button>}
    {livre && <p className="vista-dica">Arraste para girar. Dois dedos ou a roda do mouse aproximam.</p>}
    {!livre && <Marcas s={s} cores={cores} p={p} vb={vb} numeros={marcas} />}
    </div>
  );
}
