/** Peças pequenas usadas em várias telas: ícones, cartas, contadores e a janela de diálogo. */
import { Children, useLayoutEffect, useRef } from 'react';
import { RECURSOS } from '../engine/data.js';
import { DADOS } from '../engine/premios.js';
import { fotoDado } from './dados.js';
import { PERSONAGENS } from './personagens.js';

export const NOME_RECURSO = { madeira: 'Madeira', ferro: 'Ferro', rum: 'Rum', ouro: 'Ouro' };

/** Objetos do jogo: contorno escuro, cor cheia, uma sombra e um brilho, no traço dos 16 retratos. Grade de 48. */
const DESENHOS = {
  madeira: <><path d="M10 15L31 5q9-1 11 8L21 25z" fill="#a65e2c" /><path d="M14 17l20-9" stroke="#d99250" strokeWidth="2.200" /><ellipse cx="14" cy="21" rx="7.500" ry="7" fill="#f3cc8e" /><path d="M14 21q3-1 2 2t-5 0q-2-5 4-6" strokeWidth="1.700" /><path d="M15 32L36 21q9-1 9 8L26 43z" fill="#8e4d22" /><path d="M20 33l19-10" stroke="#c98046" strokeWidth="2.200" /><ellipse cx="19" cy="38" rx="7.500" ry="7" fill="#f3cc8e" /><path d="M19 38q3-1 2 2t-5 0q-2-5 4-6" strokeWidth="1.700" /></>,
  ferro: <><path d="M13 9h22l5 12H8z" fill="#dce8ef" /><path d="M8 21h32l3 6H5z" fill="#6f8796" /><path d="M7 27h17l3 5H4z" fill="#dce8ef" /><path d="M4 32h23l3 10H2z" fill="#8ca3b1" /><path d="M25 27h16l3 5H27z" fill="#c6d6df" /><path d="M27 32h17l3 10H30z" fill="#748c9b" /><path d="M17 13h10M8 36l-1 3" stroke="#fff" strokeWidth="2.200" /></>,
  rum: <><path d="M19 9h10v8q8 4 8 12v12q0 4-4 4H15q-4 0-4-4V29q0-8 8-12z" fill="#5f8a3a" /><path d="M31 18q6 4 6 11v12q0 4-4 4h-6q6-12 4-27z" fill="#42652a" stroke="none" /><path d="M19 9h10v8q8 4 8 12v12q0 4-4 4H15q-4 0-4-4V29q0-8 8-12z" /><path d="M18 3h12v7H18z" fill="#d99250" /><path d="M11 28h26v11H11z" fill="#fbf6e8" /><path d="M19 30.500l10 6M29 30.500l-10 6" stroke="#be2a2c" strokeWidth="2.800" /><path d="M16 25q1-4 4-5" stroke="#c3dd9e" strokeWidth="2.400" /></>,
  ouro: <><ellipse cx="17" cy="38" rx="13" ry="6.500" fill="#db8a14" /><ellipse cx="17" cy="33" rx="13" ry="6.500" fill="#ffc53d" /><ellipse cx="34" cy="39" rx="11" ry="5.500" fill="#db8a14" /><ellipse cx="34" cy="35" rx="11" ry="5.500" fill="#ffc53d" /><circle cx="26" cy="16" r="13" fill="#ffc53d" /><path d="M34 6a13 13 0 0 1-16 20q16 0 16-20z" fill="#db8a14" stroke="none" /><circle cx="26" cy="16" r="13" /><path d="M26 10v12M21 14h10" /><path d="M17 13q2-5 6-6" stroke="#fff" strokeWidth="2.400" /></>,
  canhao: <><path d="M9 20l27-11 6 13-29 9q-7 1-8-4t4-7z" fill="#dca02f" /><path d="M10 27l31-10 1.500 5L13 31q-5 1-7-2z" fill="#a8701a" stroke="none" /><path d="M9 20l27-11 6 13-29 9q-7 1-8-4t4-7zM19 16l4.500 11M29 12l5 12" /><path d="M35 6.500l4-1.500 7 17-4 1.500z" fill="#ffc53d" /><path d="M10 31h23l4 8H8z" fill="#8e4d22" /><circle cx="14" cy="39" r="6" fill="#c98046" /><circle cx="32" cy="39" r="6" fill="#c98046" /><path d="M14 39h.01M32 39h.01" strokeWidth="4" /><path d="M13 21l14-6" stroke="#fff0b8" strokeWidth="2.200" /></>,
  mastro: <><path d="M21 3h5v42h-5z" fill="#a65e2c" /><path d="M8 11q16 5 32 0 3 10-1 20-15 5-30 0-4-10-1-20z" fill="#fbf3dc" /><path d="M8 11q16 5 32 0l1 5q-17 5-34 0zM7.500 23q16.500 5 33 0l-1.500 8q-15 5-30 0z" fill="#c9353a" stroke="none" /><path d="M8 11q16 5 32 0 3 10-1 20-15 5-30 0-4-10-1-20z" /><path d="M5 9.500h38" strokeWidth="5" /><path d="M6 9h36" stroke="#d99250" strokeWidth="1.800" /></>,
  vida: <><path d="M24 43S5 31 5 17Q5 7 14.500 7 21 7 24 13 27 7 33.500 7 43 7 43 17 43 31 24 43z" fill="#dd3b3f" /><path d="M37 8q6 2 6 9 0 14-19 26 15-15 13-35z" fill="#a1232b" stroke="none" /><path d="M24 43S5 31 5 17Q5 7 14.500 7 21 7 24 13 27 7 33.500 7 43 7 43 17 43 31 24 43z" /><path d="M11 18q0-5 4-5" stroke="#fff" strokeWidth="3" /></>,
  navio: <><path d="M24 31V3" strokeWidth="5.500" /><path d="M24 31V4" stroke="#c98046" strokeWidth="2" /><path d="M27.500 7q20 7 14 21h-14z" fill="#fbf3dc" /><path d="M28.800 15.500q9 0 13-.5 2 4 1 8-6 1-14 .5z" fill="#c9353a" stroke="none" /><path d="M27.500 7q20 7 14 21h-14z" /><path d="M20.500 14Q5 17 5 28h15.500z" fill="#fbf3dc" /><path d="M24 3H12l3 3.500-3 3.500h12z" fill="#dd3b3f" strokeWidth="2" /><path d="M3 31h42q-2 13-13 13H16Q5 44 3 31z" fill="#a65e2c" /><path d="M6 38.500h36q-3 5.500-10 5.500H16q-7 0-10-5.500z" fill="#74401f" stroke="none" /><path d="M3 31h42q-2 13-13 13H16Q5 44 3 31z" /><path d="M7 34.500h33" stroke="#e0a35c" strokeWidth="2.200" /></>,
  ilha: <><path d="M3 41q21-22 42 0z" fill="#f0d38e" /><path d="M28 31q11 3 17 10H24q8-3 4-10z" fill="#cf9f52" stroke="none" /><path d="M3 41q21-22 42 0z" /><path d="M21 33q4-9 1-19l4-1q5 10 1 20z" fill="#a65e2c" /><path d="M24 14Q14 6 6 15q9-2 12 5 1-5 6-6zM24 14Q34 5 43 15q-9-2-13 6-1-6-6-7zM24 14q-3-9 6-11 6 0 8 3-10 0-14 8z" fill="#3f9a55" /><path d="M11 12q5-2 9 1M29 12q5-2 9 0" stroke="#9bdc8c" strokeWidth="1.800" /></>,
  saque: <><path d="M25 17v14q0 11-9.500 11T6 32q0-4 3-6" strokeWidth="10.500" /><path d="M25 17v14q0 11-9.500 11T6 32q0-4 3-6" stroke="#dce8ef" strokeWidth="5.800" /><path d="M26.500 18v13q0 10-9 12" stroke="#8ca3b1" strokeWidth="2" /><path d="M18 3h14l4 15H14z" fill="#8e4d22" /><path d="M14.500 13h21l1 5h-23z" fill="#ffc53d" /><path d="M21 6l-1 5" stroke="#d99250" strokeWidth="2.200" /></>,
  xis: <><path d="M10 11q13 11 28 27M38 10Q23 22 11 38" strokeWidth="13" /><path d="M10 11q13 11 28 27M38 10Q23 22 11 38" stroke="#d8383c" strokeWidth="8" /><path d="M10 10.500q7 6 11 10" stroke="#ff9a8a" strokeWidth="2.200" /></>,
  carta: <><path d="M17 5l24 5-7 33-24-5z" fill="#1d5060" /><path d="M8 6h25v35H8z" fill="#ebe7da" /><path d="M12 10h17v27H12z" fill="#dca93f" strokeWidth="1.800" /><path d="M16 19l9 9M25 19l-9 9" stroke="#a1232b" strokeWidth="3.600" /></>,
};
export const Icone = ({ nome, t = 22 }) => (
  <svg width={t} height={t} viewBox="0 0 48 48" aria-hidden="true" stroke="#2b1a14" strokeWidth="2.600" strokeLinejoin="round" strokeLinecap="round" fill="none">{DESENHOS[nome]}</svg>
);

/** Navegação e menus: traço na cor do texto. Grade de 24. */
const TRACOS = {
  leme: 'M12 6.500a5.500 5.500 0 1 1 0 11 5.500 5.500 0 0 1 0-11zM12 10.400a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200zM12 2v8.400M12 13.600V22M2 12h8.400M13.600 12H22M5 5l5.900 5.900M13.100 13.100L19 19M19 5l-5.900 5.900M10.900 13.100L5 19',
  navio: 'M3 15h18q-1.500 6-6 6H9q-4.500 0-6-6zM12 15V2.500M14 4q6.500 3 .5 8.500zM10 5.500Q5 8.500 4.500 12H10z',
  bandeira: 'M4.500 22V2.500M4.500 4q4-2 7.750 0t7.750 0v11q-4 2-7.750 0t-7.750 0M12.500 6.800a2.800 2.800 0 0 1 1.600 5v1h-3.200v-1a2.800 2.800 0 0 1 1.600-5z',
  tripulacao: 'M2.500 8.500Q4 3.500 9 3.500t6.500 5Q9 5.800 2.500 8.500zM5 9a4 4 0 0 0 8 0M2 20.500Q2 14.500 9 14.500t7 6M16.500 5.500a3.500 3.500 0 0 1 .3 6.800M18.500 14.800q3.500 1.500 3.500 5.700',
  mapa: 'M3 6l6-2.500L15 6l6-2.500V18l-6 2.500L9 18l-6 2.500zM9 3.500V8M15 6v3.500M12.300 12.300l4 4M16.300 12.300l-4 4',
  rota: 'M16 3l5 5M21 3l-5 5M3 18.500a2.300 2.300 0 1 0 4.600 0 2.300 2.300 0 1 0-4.600 0M10.500 18.500h1M14 17.500l.6-.5M15 13.800l-.3-.7M13.500 10.500l.4-.6',
  sabres: 'M4 3q8 3.500 14 15M20 3Q12 6.500 6 18M3.500 15.500q2.500 4 6.500 4M20.500 15.500q-2.500 4-6.500 4M5.500 18.500L3 21.500M18.500 18.500l2.500 3',
  luneta: 'M2.500 14.500L14 7.500l3 5.200-12 6zM14 7.500l4-3 4 7-5 1.200M9.500 16.500L7 22M11 15.800l4 6.200',
  livro: 'M12 6Q8 3 3 4v14q5-1 9 2 4-3 9-2V4q-5-1-9 2zM12 6v14M6 8q2 0 3.500 1M6 11.500q2 0 3.500 1M18 8q-2 0-3.500 1M18 11.500q-2 0-3.500 1',
  dado: 'M4 4h16v16H4zM8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01',
  chapeu: 'M2 16Q4 6 8 8.500 12 2 16 8.500 20 6 22 16 12 10.500 2 16zM5.500 17.500Q12 14 18.500 17.500M12 9.200h.01',
  medalha: 'M12 9a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM8.500 9.500L5 2.500h4.500L12 8l2.500-5.500H19l-3.500 7M12 12.500v5M10.500 13.500l1.500-1',
  coroa: 'M4.500 17.500h15L21.500 7l-5.500 4-4-7-4 7-5.500-4zM5 21h14',
  pena: 'M20.500 3Q10 4 7 14l-3.500 7.500M7 14q9 1 11-5.500M9.500 9.500l5 1M12.500 6.500l4.500.500',
  bussola: 'M12 2.500a9.500 9.500 0 1 1 0 19 9.500 9.500 0 0 1 0-19zM16 8l-2.500 5.500L8 16l2.500-5.500zM12 5v.01M12 19v.01M5 12h.01M19 12h.01',
  chave: 'M2.500 12a4.500 4.500 0 1 1 9 0 4.500 4.500 0 0 1-9 0zM11.500 12H22M18 12v4M21.500 12v3M7 12h.01',
  descer: 'M4 4.500h16M5.500 11l6.500 7 6.500-7',
  subir: 'M4 19.500h16M5.500 13L12 6l6.500 7',
  sino: 'M12 2v2.500M4.500 17.500Q7 15 7 9.500a5 5 0 0 1 10 0Q17 15 19.500 17.500zM10 20.500a2 2 0 0 0 4 0',
};
export const Traco = ({ nome, t = 24 }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" strokeLinejoin="round"><path d={TRACOS[nome]} /></svg>
);

const ponta = (graus, d) => { const a = graus * Math.PI / 180; return `${(Math.sin(a) * d).toFixed(1)} ${(-Math.cos(a) * d).toFixed(1)}`; };
/** Cada raio tem uma metade clara e uma escura. [quantas, começo, comprimento, base] */
const RAIOS = [[8, 22.5, 62, 20], [4, 45, 78, 19], [4, 0, 98, 20]].flatMap(([n, zero, d, base]) => Array.from({ length: n }, (_, i) => {
  const g = zero + i * 360 / n;
  return [-1, 1].map((l) => [`M0 0L${ponta(g + l * 180 / n, base)}L${ponta(g, d)}z`, l < 0]);
})).flat();
/** Rosa dos ventos de 16 pontas. `cor` e `fundo` aceitam variáveis. Nunca atrás de texto corrido. */
export const Rosa = ({ t = 96, cor = 'var(--latao)', fundo = 'var(--mesa)', className = '' }) => (
  <svg width={t} height={t} viewBox="-100 -100 200 200" aria-hidden="true" className={`rosa ${className}`} stroke={cor} fill="none" strokeLinejoin="round">
    <circle r="70" strokeWidth="1.500" /><circle r="76" strokeWidth="4" strokeDasharray="7.460" /><circle r="82" strokeWidth="1.500" />
    <g className="agulha">{RAIOS.map(([d, claro]) => <path key={d} d={d} fill={claro ? cor : fundo} />)}</g>
  </svg>
);

/** Espera de tela: a agulha acha o norte uma vez e para. */
export const Carregando = ({ children = 'Içando as velas…' }) => <div className="carregando" role="status"><Rosa t={120} /><p>{children}</p></div>;

/** Régua graduada: uma divisão por ponto. O número vai sempre escrito ao lado. */
export const Regua = ({ n, de, cor, rotulo = `${n} de ${de} pontos` }) => (
  <span className="regua" role="img" aria-label={rotulo} style={{ '--n': Math.min(n, de), '--de': de, ...(cor && { '--c': cor }) }} />
);

export const Custo = ({ c }) => (
  <span className="custo">{RECURSOS.filter((r) => c?.[r]).map((r) => (
    <span key={r}><b>{c[r]}</b><Icone nome={r} t={18} /><span className="sr">{NOME_RECURSO[r]}</span></span>
  ))}</span>
);

/** Face do dado. `pele` é um visual de DADOS. */
const Dado = ({ n, pele = 'perola' }) => {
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
          <div key={r}><Icone nome={r} t={30} /><span>{NOME_RECURSO[r]}</span>
            <button type="button" className="mini" disabled={!v} aria-label={`Menos ${NOME_RECURSO[r]}`} onClick={() => mudar({ ...valor, [r]: v - 1 })}>−</button>
            <output>{v}{max ? <small> de {teto}</small> : null}</output>
            <button type="button" className="mini" disabled={v >= teto} aria-label={`Mais ${NOME_RECURSO[r]}`} onClick={() => mudar({ ...valor, [r]: v + 1 })}>+</button>
          </div>
        );
      })}
    </fieldset>
  );
}

/** O X do mapa, para fechar. */
export const Fechar = ({ rotulo = 'Fechar', ...p }) => (
  <button type="button" className="mini fechar" aria-label={rotulo} {...p}><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="4.200" strokeLinecap="round"><path d="M5 5q7 6 14 14M19 5Q12 11 5 19" /></svg></button>
);

/**
 * Janela modal nativa, em folha de papel: foco preso e tecla Esc vêm do navegador. Sem `fechar`, ela exige uma resposta.
 * Se o último filho for `.botoes` ou um botão, ele vira o pé fixo, fora da área que rola.
 */
export function Janela({ titulo, fechar, children, className = '' }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const d = ref.current;
    const abriu = document.activeElement; // o dialog sai da página antes do close(): o navegador não devolve o foco sozinho
    if (!d.open) d.showModal();
    return () => {
      // quem usa a janela só a tira da árvore; esta cópia sem vida faz a saída no lugar dela
      const copia = document.createElement('div');
      copia.className = `${d.className} saindo`;
      copia.inert = true;
      copia.append(...d.cloneNode(true).childNodes);
      const rolado = d.querySelector('.janela-corpo').scrollTop;
      d.close();
      document.body.append(copia);
      copia.querySelector('.janela-corpo').scrollTop = rolado;
      Promise.allSettled(copia.getAnimations().map((a) => a.finished)).then(() => copia.remove());
      if (abriu?.isConnected) abriu.focus();
    };
  }, []);
  const filhos = Children.toArray(children);
  const ultimo = filhos.at(-1);
  const pe = ultimo?.type === 'button' || /\bbotoes\b/.test(ultimo?.props?.className) ? filhos.pop() : null;
  return (
    <dialog ref={ref} className={`janela ${className}`} aria-label={titulo}
      onCancel={(e) => { e.preventDefault(); fechar?.(); }}
      onClick={(e) => { if (e.target === ref.current) fechar?.(); }}>
      <div className="janela-dentro folha graduada">
        <header><h2>{titulo}</h2>{fechar && <Fechar onClick={fechar} />}</header>
        <div className="janela-corpo">{filhos}</div>
        {pe && <footer>{pe}</footer>}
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
export const Rosto = ({ n = 0, cor = '#dca93f', t = 36 }) => (
  <span className="rosto" style={{ '--t': `${t}px`, '--anel': cor }}>
    {/* a demonstração em arquivo único leva a pasta de figuras ao lado dela */}
    <img src={`${globalThis.VIDEOS ? '' : import.meta.env.BASE_URL}personagens/${PERSONAGENS[(n || 0) % QTD_ROSTOS]}.webp`} alt="" loading="lazy" width={t} height={t} />
  </span>
);
