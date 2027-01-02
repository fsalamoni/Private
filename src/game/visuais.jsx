/** Desenhos dos visuais (bandeira, vela, lacre de conquista) e as figuras dos capitães: busto, cartaz "Procura-se" e tela vazia. */
import { CAPITAES } from '../engine/extras.js';
import { BANDEIRAS, DADOS, VELAS, VISUAL_PADRAO } from '../engine/premios.js';
import { textoNaRegra } from '../engine/regras.js';
import { fotoDado, PAPEIS } from './dados.js';
import { NAVIOS } from './navios.js';
import { PERSONAGENS } from './personagens.js';
import { Rosa, Traco } from './pecas.jsx';
import '../cartas.css';

const K = '#2b1a14'; // contorno dos 16 retratos

/** "a vela Listrada", "a bandeira Sabres" ou nada. */
export function premioDe(conquista) {
  const v = Object.values(VELAS).find((x) => x.pede === conquista);
  const b = Object.values(BANDEIRAS).find((x) => x.pede === conquista);
  return v ? `a vela ${v.nome}` : b ? `a bandeira ${b.nome}` : null;
}

export const velaDe = (visual) => VELAS[visual?.vela] || VELAS[VISUAL_PADRAO.vela];
export const bandeiraDe = (visual) => BANDEIRAS[visual?.bandeira] || BANDEIRAS[VISUAL_PADRAO.bandeira];

/** Só o desenho, para usar dentro de outro SVG. Ocupa 24×24 a partir de (0,0). */
export const Simbolo = ({ visual, cor = '#fff7e2' }) => <path d={bandeiraDe(visual).d} fill={cor} fillRule="evenodd" />;

export const Bandeira = ({ visual, cor = '#a1232b', t = 36 }) => (
  <svg width={t * 1.25} height={t} viewBox="0 0 40 32" aria-hidden="true" className="bandeirinha">
    <path d="M3 2v29" stroke={K} strokeWidth="5" strokeLinecap="round" /><path d="M3 2v29" stroke="#b9773a" strokeWidth="2" strokeLinecap="round" />
    <path d="M5 3q9-3 17 0t16 0v22q-8 3-16 0t-17 0z" fill={cor} stroke={K} strokeWidth="2" strokeLinejoin="round" />
    <path d="M7 21.500q8-2 15 1t14 .5v1q-7 2.500-14 0t-15 0z" fill="#000" fillOpacity=".22" />
    <g transform="translate(13 5) scale(.72)"><Simbolo visual={visual} /></g>
  </svg>
);

/** Barquinho com a vela e a bandeira escolhidas. */
export const Amostra = ({ visual, cor = '#e0483e', t = 88 }) => {
  const v = velaDe(visual);
  const pano = { fill: v.cor, stroke: K, strokeWidth: 2, strokeLinejoin: 'round' };
  return (
    <svg width={t} height={t} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 47V5" stroke={K} strokeWidth="5" strokeLinecap="round" /><path d="M32 46V6" stroke="#b9773a" strokeWidth="2" />
      <path d="M35 14q24 8 0 29 7-14 0-29z" {...pano} /><path d="M29 17q-22 9 0 26-6-12 0-26z" {...pano} />
      {v.faixa && <path d="M37.800 23q8 1.500 9 4.500-.8 3-3.800 6-2.500-1.600-4.500-1.600.8-4.500-.7-8.900zM26.800 25q-7.500 1.700-8.800 4.500 1 2.700 3.600 5.400 2.300-1.500 4.700-1.500-.5-4.300.5-8.400z" fill={v.faixa} />}
      <path d="M32 3h17l-4 5 4 5H32z" fill={cor} stroke={K} strokeWidth="1.800" strokeLinejoin="round" /><g transform="translate(33.500 3.600) scale(.36)"><Simbolo visual={visual} /></g>
      <path d="M5 42q4 3 12 3h26q11 0 16-5-2 18-15 18H20Q9 58 5 42z" fill="#a65e2c" stroke={K} strokeWidth="2.400" strokeLinejoin="round" />
      <path d="M9.500 50h46" stroke={K} strokeWidth="1.400" /><path d="M9 46.500q4 1.300 9 1.300h26q7 0 11.500-2.500" stroke="#e0a063" strokeWidth="1.800" fill="none" /><g fill={K}><circle cx="22" cy="53.500" r="1.800" /><circle cx="32" cy="53.500" r="1.800" /><circle cx="42" cy="53.500" r="1.800" /></g>
      <path d="M1 59q5-4 10 0t10 0 10 0 10 0 10 0 12 0" stroke="#7fd0d8" strokeWidth="2.600" fill="none" strokeLinecap="round" />
    </svg>
  );
};

// ------------------------------------------------------------ figuras

const PASTA = globalThis.VIDEOS ? '' : import.meta.env.BASE_URL; // a demonstração em arquivo único leva as pastas de figuras ao lado dela

/** A figura de um dos oito navios, pelo número do casco. */
export const NavioFigura = ({ casco = 0 }) => <img className="navio-figura" src={`${PASTA}navios/${NAVIOS[casco].arquivo}.webp`} alt="" decoding="async" width="300" height="300" />;

/** Cabeça e ombros, sem moldura. O tamanho vem do CSS; quem usa pode deixar o chapéu passar do topo da linha. */
export const Busto = ({ n = 0, className = '' }) => (
  <span className={`busto ${className}`}>
    <img src={`${PASTA}personagens/${PERSONAGENS[(n || 0) % PERSONAGENS.length]}.webp`} alt="" loading="lazy" width="336" height="488" />
  </span>
);

/** Cartaz de "Procura-se" pregado na madeira: o 1º do ranking, o perfil do capitão e o vencedor da partida. `premio` é a recompensa escrita. */
export const Cartaz = ({ n, nome, premio, chamada = 'Procura-se', como: Nome = 'h2', children }) => (
  <div className="cartaz"><div className="cartaz-papel folha">
    <p className="cartaz-chamada">{chamada}</p>
    <Busto n={n} />
    <Nome className="cartaz-nome">{nome}</Nome>
    {children}
    {premio && <p className="cartaz-premio"><small>Recompensa</small> <b>{premio}</b></p>}
  </div></div>
);

/** A figura de cada capitão com poder, em índice de PERSONAGENS. */
const FIGURA = { artilheira: 8, navegador: 14, abordadora: 1, mercador: 7, cacadora: 5, tempestade: 6, guardia: 13, carpinteiro: 12 };
/** Carta de capitão, da mesma família de cartas.jsx. `id` é a chave em CAPITAES. */
export const CartaCapitao = ({ id, regras }) => (
  <span className="c-carta c-missao c-capitao"><span className="c-folha">
    <em className="c-tom">Capitão</em><span className="c-arte"><Busto n={FIGURA[id]} /></span>
    <strong>{CAPITAES[id].nome}</strong><i>{CAPITAES[id].titulo}</i><span className="c-efeito">{textoNaRegra({ regras }, id, CAPITAES[id].poder)}</span>
  </span></span>
);

/** Tela ou lista vazia: uma figura diante da rosa dos ventos e um convite a agir. */
export const Vazio = ({ figura = 5, titulo, como: Titulo = 'h3', children }) => (
  <div className="vazio"><span className="vazio-arte" aria-hidden="true"><Rosa t={170} /><Busto n={figura} /></span><div><Titulo>{titulo}</Titulo>{children}</div></div>
);

// ------------------------------------------------------------ conquistas

/** O que vem gravado em cada lacre: o símbolo da bandeira que a conquista libera ou um traço da navegação. */
const GRAVURA = { viagem: 'leme', almirante: 'chapeu', caca: 'navio', cartografo: 'mapa', governador: 'chave', cofre: 'rota', diplomata: 'pena', fenix: 'bussola', campeao: 'medalha' };
/** Lacre de cera da conquista. Sem `feito`, é só o lugar dele, tracejado. */
export const Cera = ({ id, feito = true, t = 84 }) => {
  const b = Object.keys(BANDEIRAS).find((k) => BANDEIRAS[k].pede === id);
  return (
    <span className={`cera ${feito ? '' : 'falta'}`} style={{ '--t': `${t}px` }} aria-hidden="true">
      <svg viewBox="-62 -62 124 124">{feito ? <>
        <path d="M-6-57C14-62 26-52 38-44 54-36 50-20 57-4 61 14 48 26 44 38 32 54 14 50 0 57-18 60-30 48-42 42-58 30-52 14-58-2-60-20-48-30-42-42-32-56-18-52-6-57z" fill="#b8272f" stroke={K} strokeWidth="5" />
        <path d="M-46-16Q-37-43-8-48" stroke="#f0888a" strokeWidth="5" fill="none" strokeLinecap="round" /><circle r="38" fill="#931c26" stroke="#4e0c14" strokeWidth="3" />
      </> : <circle r="52" fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray="12 9" />}</svg>
      {b ? <svg viewBox="0 0 24 24"><path d={BANDEIRAS[b].d} fill="currentColor" fillRule="evenodd" /></svg> : <Traco nome={GRAVURA[id]} />}
    </span>
  );
};

/** Aviso de conquistas ganhas agora, na janela de fim de partida. */
export const NovasConquistas = ({ lista }) => lista?.length > 0 && (
  <ul className="novas" aria-label="Conquistas novas">{lista.map((c) => (
    <li key={c.id}><Cera id={c.id} t={46} /><span><b>Conquista nova: {c.nome}</b>{premioDe(c.id) && <small>Liberou {premioDe(c.id)}</small>}</span></li>
  ))}</ul>
);

/** Espadas, escudo, âncora ou estrela: o que o dado está fazendo. */
export const Papel = ({ nome, t = 14 }) => <svg width={t} height={t} viewBox="0 0 24 24" role="img" aria-label={PAPEIS[nome].nome} className="papel-dado"><path d={PAPEIS[nome].d} fill={PAPEIS[nome].cor} fillRule="evenodd" /></svg>;

const LADOS = [ // face, encaixe no desenho, sombra e pintas
  ['matrix(.866 .5 -.866 .5 32 5)', 0, [[8, 8], [22, 8], [15, 15], [8, 22], [22, 22]]],
  ['matrix(.866 .5 0 1 6 20)', 0.18, [[8, 8], [15, 15], [22, 22]]],
  ['matrix(.866 -.5 0 1 32 35)', 0.38, [[8, 8], [22, 8], [8, 15], [22, 15], [8, 22], [22, 22]]],
];
/** Dado no visual `dado`; sem ele, cada face mostra a cor de uma função (ataque, defesa e navegação). */
export const AmostraDado = ({ dado, t = 52 }) => (
  <svg width={t} height={t} viewBox="0 0 64 70" aria-hidden="true">
    {LADOS.map(([m, sombra, pintas], i) => {
      const id = dado || ['sangue', 'obsidiana', 'perola'][i];
      return (
        <g key={m} transform={m}>
          <rect width="30" height="30" fill={DADOS[id].fundo} /><image href={fotoDado(id)} width="30" height="30" /><rect width="30" height="30" fillOpacity={sombra} stroke="#fff" strokeOpacity=".35" strokeWidth=".8" />
          {pintas.map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="2.700" fill={DADOS[id].pinta} />)}
        </g>
      );
    })}
  </svg>
);
