/** Peças pequenas usadas em várias telas: ícones, cartas, contadores e a janela de diálogo. */
import { useEffect, useRef } from 'react';
import { RECURSOS } from '../engine/data.js';
import { DADOS } from '../engine/premios.js';
import { fotoDado } from './dados.js';
import { PERSONAGENS } from './personagens.js';

export const NOME_RECURSO = { madeira: 'Madeira', ferro: 'Ferro', rum: 'Rum', ouro: 'Ouro' };

const DESENHOS = {
  madeira: <><path d="M3 15l11-9 6 3-11 10z" fill="#b0743c" stroke="#5a3415" /><ellipse cx="6" cy="17" rx="3.6" ry="3" fill="#e6bd84" stroke="#5a3415" /><circle cx="6" cy="17" r="1" fill="#5a3415" /></>,
  ferro: <><path d="M2 17l4-8h12l4 8z" fill="#8fa3b3" stroke="#33424e" /><path d="M6 9l2 4h8l2-4z" fill="#cfdbe4" stroke="#33424e" /></>,
  rum: <><path d="M10 2h4v5l3 4v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9l3-4z" fill="#8a3b1e" stroke="#3d170a" /><path d="M7.500 13h9v5h-9z" fill="#f4e4bd" /></>,
  ouro: <><circle cx="12" cy="12" r="9" fill="#f2b632" stroke="#7a5206" /><circle cx="12" cy="12" r="5.800" fill="none" stroke="#7a5206" /><path d="M12 8.500v7M9 12h6" stroke="#7a5206" /></>,
  canhao: <><path d="M2 12l14-5 3 5-14 5z" fill="#47525b" stroke="#0d151b" /><circle cx="9" cy="18" r="3.500" fill="#8a5a2c" stroke="#3c200c" /></>,
  mastro: <><path d="M11 2v20" stroke="#5a3415" strokeWidth="2.500" /><path d="M12.500 4q9 6 0 13z" fill="#fffaf0" stroke="#5a3415" /></>,
  vida: <path d="M12 21S3 14.500 3 8.500A4.700 4.700 0 0 1 12 6a4.700 4.700 0 0 1 9 2.500C21 14.500 12 21 12 21z" fill="#ff5a4f" stroke="#6d140e" />,
  navio: <><path d="M3 14h18q-2 6-7 6H9q-4 0-6-6z" fill="#8a5a2c" stroke="#3c200c" /><path d="M12 13V3q8 4 0 9" fill="#fffaf0" stroke="#3c200c" /></>,
  ilha: <><path d="M2 19q10-9 20 0z" fill="#ecd59c" stroke="#7a5a2c" /><path d="M12 14V6m0 0q-5-3-7 1m7-1q5-3 7 1" fill="none" stroke="#1c8a4a" strokeWidth="2.200" /></>,
  saque: <><circle cx="12" cy="5" r="2.500" fill="none" stroke="#f0c75e" strokeWidth="2.200" /><path d="M12 8v7a4 4 0 1 1-8 0" fill="none" stroke="#f0c75e" strokeWidth="2.600" strokeLinecap="round" /></>,
  xis: <path d="M5 5l14 14M19 5L5 19" stroke="#ff5a4f" strokeWidth="4.500" strokeLinecap="round" />,
  carta: <path d="M6 3h12v18H6z" fill="#e9ddc0" stroke="#5a4a2a" />,
};
export const Icone = ({ nome, t = 22 }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" aria-hidden="true" strokeWidth="1.200" strokeLinejoin="round" fill="none">{DESENHOS[nome]}</svg>
);

export const Custo = ({ c }) => (
  <span className="custo">{RECURSOS.filter((r) => c?.[r]).map((r) => (
    <span key={r}><b>{c[r]}</b><Icone nome={r} t={16} /><span className="sr">{NOME_RECURSO[r]}</span></span>
  ))}</span>
);

/** Face do dado. `pele` é um visual de DADOS. */
const Dado = ({ n, pele }) => {
  const { fundo, pinta, um } = DADOS[pele];
  const P = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  return (
    <svg className="dado" viewBox="0 0 40 40" role="img" aria-label={`dado: ${n}`}>
      <rect x="1.500" y="1.500" width="37" height="37" rx="9" fill={fundo} />
      <image href={fotoDado(pele)} x="1.500" y="1.500" width="37" height="37" style={{ clipPath: 'inset(0 round 9px)' }} />
      <rect x="1.500" y="1.500" width="37" height="37" rx="9" fill="none" stroke="#fff" strokeOpacity=".5" />
      {P[n].map((i) => <circle key={i} cx={10 + (i % 3) * 10} cy={10 + Math.floor(i / 3) * 10} r={n === 1 ? 5 : 3.600} fill={n === 1 ? um : pinta} stroke={fundo} strokeWidth="1" strokeOpacity=".6" />)}
    </svg>
  );
};
export { Dado };

// Giro do cubo que deixa cada face virada para a frente, e onde cada face fica no cubo.
const GIRO = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
const FACES = ['rotateY(0deg)', 'rotateY(90deg)', 'rotateX(90deg)', 'rotateX(-90deg)', 'rotateY(-90deg)', 'rotateY(180deg)'];
/** Dado que cai rolando e para no número sorteado. */
export const Dado3D = ({ n, pele, atraso = 0 }) => (
  <span className="dado3d" role="img" aria-label={`dado: ${n}`}>
    <span className="cubo" aria-hidden="true" style={{ '--rx': `${GIRO[n][0]}deg`, '--ry': `${GIRO[n][1]}deg`, animationDelay: `${atraso}ms` }}>
      {FACES.map((t, i) => <span key={t} style={{ transform: `${t} translateZ(28px)` }}><Dado n={i + 1} pele={pele} /></span>)}
    </span>
  </span>
);

/** Escolher quantidades de cartas. `max` é a mão (ou nada, para pedir livremente). */
export function Contador({ valor, max, mudar, rotulo }) {
  return (
    <fieldset className="contador"><legend>{rotulo}</legend>
      {RECURSOS.map((r) => {
        const v = valor[r] || 0;
        const teto = max ? max[r] : 9;
        return (
          <div key={r}><Icone nome={r} /><span>{NOME_RECURSO[r]}</span>
            <button type="button" className="mini" disabled={!v} aria-label={`Menos ${NOME_RECURSO[r]}`} onClick={() => mudar({ ...valor, [r]: v - 1 })}>−</button>
            <output>{v}{max ? <small> de {teto}</small> : null}</output>
            <button type="button" className="mini" disabled={v >= teto} aria-label={`Mais ${NOME_RECURSO[r]}`} onClick={() => mudar({ ...valor, [r]: v + 1 })}>+</button>
          </div>
        );
      })}
    </fieldset>
  );
}

/** Janela modal nativa: foco preso e tecla Esc vêm do navegador. Sem `fechar`, ela exige uma resposta. */
export function Janela({ titulo, fechar, children, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    const abriu = document.activeElement; // o dialog sai da página antes do close(): o navegador não devolve o foco sozinho
    if (!d.open) d.showModal();
    return () => { d.close(); if (abriu?.isConnected) abriu.focus(); };
  }, []);
  return (
    <dialog ref={ref} className={`janela ${className}`} aria-label={titulo}
      onCancel={(e) => { e.preventDefault(); fechar?.(); }}
      onClick={(e) => { if (e.target === ref.current) fechar?.(); }}>
      <div className="janela-dentro">
        <header><h2>{titulo}</h2>{fechar && <button type="button" className="mini" aria-label="Fechar" onClick={fechar}>×</button>}</header>
        {children}
      </div>
    </dialog>
  );
}

/** Nome de cada retrato de public/personagens, na ordem de PERSONAGENS, para quem escolhe sem ver a figura. */
export const NOME_ROSTO = [
  'Capitão de tricórnio', 'Capitã de bandana vermelha', 'Espadachim jovem', 'Contramestre com arara',
  'Marujo tatuado', 'Navegadora com luneta', 'Lobo do mar de cachimbo', 'Corsário aristocrata',
  'Artilheira da pólvora', 'Cozinheiro do navio', 'Mística encapuzada', 'Grumete sardento',
  'Bucaneiro de barba trançada', 'Rainha pirata', 'Timoneiro da âncora', 'Ladino com macaquinho',
];
export const QTD_ROSTOS = PERSONAGENS.length;
/** Retrato redondo do capitão, com anel na cor do jogador. Enfeite ao lado do nome: sem texto alternativo. */
export const Rosto = ({ n = 0, cor = '#f0c75e', t = 36 }) => (
  <span className="rosto" style={{ '--t': `${t}px`, '--anel': cor }}>
    {/* a demonstração em arquivo único leva a pasta de figuras ao lado dela */}
    <img src={`${globalThis.VIDEOS ? '' : import.meta.env.BASE_URL}personagens/${PERSONAGENS[(n || 0) % QTD_ROSTOS]}.webp`} alt="" loading="lazy" width={t} height={t} />
  </span>
);
