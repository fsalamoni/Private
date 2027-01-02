/** Desenhos pequenos dos visuais: a bandeira do capitão e a amostra da vela. */
import { BANDEIRAS, DADOS, VELAS, VISUAL_PADRAO } from '../engine/premios.js';
import { fotoDado, PAPEIS } from './dados.js';
import { Icone } from './pecas.jsx';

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

export const Bandeira = ({ visual, cor = '#23313f', t = 36 }) => (
  <svg width={t * 1.25} height={t} viewBox="0 0 40 32" aria-hidden="true" className="bandeirinha">
    <path d="M2 2v30" stroke="#8a5a2c" strokeWidth="3" strokeLinecap="round" />
    <path d="M4 3q9-3 18 0t17 0v22q-8 3-17 0t-18 0z" fill={cor} stroke="#0d151b" strokeOpacity=".4" />
    <g transform="translate(12.500 5) scale(.75)"><Simbolo visual={visual} /></g>
  </svg>
);

/** Aviso de conquistas ganhas agora, na janela de fim de partida. */
export const NovasConquistas = ({ lista }) => lista?.length > 0 && (
  <ul className="novas" aria-label="Conquistas novas">{lista.map((c) => (
    <li key={c.id}><Icone nome="ouro" t={30} /><span><b>Conquista nova: {c.nome}</b>{premioDe(c.id) && <small>Liberou {premioDe(c.id)}</small>}</span></li>
  ))}</ul>
);

/** Barquinho com a vela e a bandeira escolhidas. */
export const Amostra = ({ visual, cor = '#e0483e', t = 88 }) => {
  const v = velaDe(visual);
  return (
    <svg width={t} height={t} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 46V6" stroke="#5a3415" strokeWidth="3" strokeLinecap="round" />
      <path d="M34 12q20 8 0 28z" fill={v.cor} stroke="#3c200c" strokeWidth="1.200" /><path d="M30 14q-17 9 0 25z" fill={v.cor} stroke="#3c200c" strokeWidth="1.200" />
      {v.faixa && <path d="M34.500 21q7.500 1.500 8.500 4.500q.2 2-1.500 4.500q-3.500-2.500-7-3zM29.500 22q-7 1.500-8 4.500q0 2 1 4q3.500-2.500 7-3z" fill={v.faixa} />}
      <path d="M32 4h15l-3.500 4.500L47 13H32z" fill={cor} /><g transform="translate(33 4.300) scale(.34)"><Simbolo visual={visual} /></g>
      <path d="M8 44h48q-3 13-14 13H21Q11 57 8 44z" fill="#8a5a2c" stroke="#3c200c" strokeWidth="1.500" /><path d="M10.500 49h43" stroke="#d9a65a" strokeWidth="2" />
    </svg>
  );
};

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
