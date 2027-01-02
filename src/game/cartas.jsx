/** Família de cartas do jogo. Só apresentação: os dados vêm de src/engine. O estilo fica em src/cartas.css. */
import { useEffect, useState } from 'react';
import { EVENTOS, MISSOES } from '../engine/extras.js';
import { textoNaRegra } from '../engine/regras.js';
import { NOME_RECURSO } from './pecas.jsx';
import '../cartas.css';

const K = '#2b1a14';
/** Ícones de 48 × 48 dos quatro recursos. `w` é a grossura do contorno; `.b` marca o brilho, que some na vaga vazia. */
export const ICONES = {
  madeira: (w = 2.6) => `<g stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"><path d="M10 15L31 5q9-1 11 8L21 25z" fill="#a65e2c"/><path class="b" d="M15 15l17-8" stroke="#e0a063" stroke-width="2.200"/><ellipse cx="14" cy="21" rx="7.500" ry="7" fill="#f6d193"/><path d="M14 21q3-1 2 2t-5 0q-2-5 4-6" fill="none" stroke-width="${w * .65}"/><path d="M15 32L36 21q9-1 9 8L26 43z" fill="#8e4d22"/><path class="b" d="M21 32l16-8.500" stroke="#cf8848" stroke-width="2.200"/><ellipse cx="19" cy="38" rx="7.500" ry="7" fill="#f6d193"/><path d="M19 38q3-1 2 2t-5 0q-2-5 4-6" fill="none" stroke-width="${w * .65}"/></g>`,
  ferro: (w = 2.6) => `<g stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"><path d="M14 11h20l5 13H9z" fill="#6f8796"/><path d="M14 11h20l-3 5H17z" fill="#e6f0f5"/><path d="M6 27h15l5 14H2z" fill="#8ca3b1"/><path d="M6 27h15l-2 5H8z" fill="#f2f8fb"/><path d="M27 27h15l4 14H24z" fill="#5f7788"/><path d="M27 27h15l-2 5H29z" fill="#cfdde5"/></g><path class="b" d="M15 20l-1 2M7 36l-1 2M29 36l-1 2" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/>`,
  rum: (w = 2.6) => `<g stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"><path d="M19 9h10v8q8 4 8 12v12q0 4-4 4H15q-4 0-4-4V29q0-8 8-12z" fill="#5f8f3c"/><path class="b" d="M30 19q5 4 5 10v12q0 3-3 3h-5q5-11 3-25z" fill="#40682a" stroke="none"/><path d="M18 3h12v7H18z" fill="#dc9a55"/><path d="M11 28h26v11H11z" fill="#f9f1dc"/></g><path class="b" d="M19 31l10 5.500M29 31l-10 5.500" stroke="#c22f35" stroke-width="2.800" stroke-linecap="round"/><path class="b" d="M15.500 25q1-4 4-5" stroke="#d8efb4" stroke-width="2.400" fill="none" stroke-linecap="round"/>`,
  ouro: (w = 2.6) => `<g stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"><path d="M4 33v5c0 8 26 8 26 0v-5z" fill="#c9801a"/><ellipse cx="17" cy="33" rx="13" ry="6" fill="#ffc53d"/><path d="M23 36v4c0 7 22 7 22 0v-4z" fill="#c9801a"/><ellipse cx="34" cy="36" rx="11" ry="5" fill="#ffc53d"/><circle cx="26" cy="16" r="13" fill="#f5a623"/><circle cx="26" cy="16" r="8.500" fill="#ffd868" stroke-width="${w * .65}"/><path d="M26 11.500v9M21.500 16h9" stroke-width="${w * .85}"/></g><path class="b" d="M15.500 13q1.500-5 6-7" stroke="#fff6d2" stroke-width="2.400" fill="none" stroke-linecap="round"/>`,
};

// ------------------------------------------------------------ arte

/** Ilustrações que existem em public/cartas na hora do build. O Vite troca a chamada pela lista de nomes: nada é baixado nem empacotado aqui. */
const ILUSTRADAS = new Set(Object.keys(import.meta.glob('/public/cartas/*.webp')).map((c) => c.split('/').pop().slice(0, -5)));

let Desenho = null;
/** Baixa os desenhos vetoriais. Chame ao abrir a mesa para a primeira carta já virar com arte. */
export const carregarArtes = () => import('./artes.jsx').then((m) => { Desenho = m.default; });

/** Arte de uma carta: a ilustração de public/cartas quando existe, senão o desenho vetorial. `id` é o nome do arquivo sem extensão. */
export function Arte({ id }) {
  const [falhou, setFalhou] = useState(false);
  const [, setPronta] = useState(!!Desenho);
  const ilustrada = ILUSTRADAS.has(id) && !falhou;
  useEffect(() => { if (!ilustrada && !Desenho) carregarArtes().then(() => setPronta(true), () => {}); }, [ilustrada]);
  return (
    <span className="c-arte">
      {ilustrada
        // a demonstração é um arquivo só, com a pasta cartas ao lado dele
        ? <img src={`${globalThis.VIDEOS ? '' : import.meta.env.BASE_URL}cartas/${id}.webp`} alt="" decoding="async" loading="lazy" onError={() => setFalhou(true)} />
        : Desenho && <Desenho id={id} />}
    </span>
  );
}

// ------------------------------------------------------------ sinais

const Svg = ({ v = '0 0 64 64', c, d }) => <svg className={c} viewBox={v} aria-hidden="true" dangerouslySetInnerHTML={{ __html: d }} />;
const SELOS = {
  bom: `<circle cx="32" cy="32" r="28" fill="#f5b02e" stroke="${K}" stroke-width="4"/><path d="M52 14a28 28 0 0 1-38 38q34 2 38-38z" fill="#c9801a"/><circle cx="32" cy="32" r="28" fill="none" stroke="${K}" stroke-width="4"/><path d="M32 12l6 12 13 2-9.500 9 2.500 13-12-6.500L20 48l2.500-13L13 26l13-2z" fill="#fffbee" stroke="${K}" stroke-width="3.400" stroke-linejoin="round"/>`,
  rival: `<path d="M5 9q14 3 27-6 13 9 27 6 3 37-27 53Q2 46 5 9z" fill="#f4f8fa" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><path d="M34 7q12 7 23 5 2 32-23 47z" fill="#a9c6de"/><g fill="none" stroke-linecap="round"><path d="M18 15q4 14 26 28M46 15q-4 14-26 28" stroke="${K}" stroke-width="9"/><path d="M18 15q4 14 26 28M46 15q-4 14-26 28" stroke="#e4edf2" stroke-width="3.600"/><path d="M36 45l9-10M28 45l-9-10M44 43l4 4M20 43l-4 4" stroke="${K}" stroke-width="5"/></g>`,
  ruim: `<path d="M32 1l7 11 13-6 1 14 11 5-8 9 7 12-14 2-3 14-13-6-9 8-6-12-15 1 4-14L0 31l11-8L8 9l13 3z" fill="#fbf4e4" stroke="${K}" stroke-width="3.600" stroke-linejoin="round"/><path d="M32 13q14 0 14 13 0 6-4.500 9v8h-19v-8Q18 32 18 26q0-13 14-13z" fill="#a1232b" stroke="${K}" stroke-width="3"/><circle cx="26" cy="27" r="4.400" fill="#fbf4e4"/><circle cx="38" cy="27" r="4.400" fill="#fbf4e4"/><path d="M29 43v-5m6 5v-5" stroke="#fbf4e4" stroke-width="2.600"/>`,
};
const PALAVRA = { bom: 'Boa', rival: 'Contra rivais', ruim: 'Ruim' };

const ganchoLacre = (c) => `<circle cy="-20" r="6.500" fill="none" stroke="${c}" stroke-width="5"/><path d="M0-12V8a11 11 0 1 1-22 0l-3 5M-22 8l6 3" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Lacre de cera com fita. Só na Carta de Ponto de Saque, na vitória e em conquista nova. */
export const Lacre = () => <Svg c="c-lacre" v="-62 -60 124 142" d={`<path d="M-30 20L-40 78-22 66-8 80 4 30zM30 20L40 78 22 66 8 80-4 30z" fill="#274f78" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><path d="M-6-55C14-60 26-50 38-42 54-34 50-18 55-4 60 14 46 24 42 36 32 52 14 48 0 54-18 58-28 46-40 40-56 30-50 14-55-2-58-20-46-28-40-40-30-54-18-50-6-55z" fill="#b8272f" stroke="${K}" stroke-width="4.500"/><path d="M-45-16Q-36-42-8-46" stroke="#f0888a" stroke-width="5" fill="none" stroke-linecap="round"/><circle r="36" fill="#931c26" stroke="#4e0c14" stroke-width="2.500"/><g transform="translate(9 5)">${ganchoLacre('#4e0c14')}</g><g transform="translate(8 2)">${ganchoLacre('#ffc0b4')}</g>`} />;

// ------------------------------------------------------------ cartas

/** Carta da mão. Ponha dentro de um botão quando ela for de tocar. Mostra a pilha conforme `qtd`; zero vira vaga. */
export const CartaRecurso = ({ tipo, qtd = 1, escolhida, baixa }) => (
  <span className={`c-recurso ${tipo}${qtd ? '' : ' zero'}${qtd > 1 ? ' duas' : ''}${qtd > 2 ? ' tres' : ''}${escolhida ? ' escolhida' : ''}${baixa ? ' baixa' : ''}`}>
    <Svg v="0 0 48 48" d={ICONES[tipo]()} /><b>{qtd}</b><small>{NOME_RECURSO[tipo]}</small>
  </span>
);

/** `carta` é um item de TESOUROS. Sem `aberta`, só a frente. Com true ou false, as duas faces: false mostra o verso e true vira a carta. */
export function CartaTesouro({ carta, aberta }) {
  const frente = (
    <span className={`c-carta c-tesouro ${carta.tom}`}>
      <span className="c-folha">
        <Arte id={`tesouro_${carta.id}`} />
        <strong>{carta.titulo}</strong>
        <span className="c-efeito">{carta.efeito}</span>
        <i>{carta.historia}</i>
      </span>
      {/* Sopro de Netuno é "rival" no motor, mas só move a Tempestade */}
      <em className="c-tom">{carta.fx.tempestade ? 'Muda o mar' : PALAVRA[carta.tom]}</em>
      <Svg c="c-selo" d={SELOS[carta.tom]} />
    </span>
  );
  if (aberta == null) return frente;
  return <span className={`c-vira ${aberta ? 'aberta' : ''}`}><span className="c-gira"><span className="c-face" aria-hidden={!aberta}>{frente}</span><span className="c-face tras" aria-hidden="true"><Verso /></span></span></span>;
}

export const CartaPonto = () => (
  <span className="c-carta c-ponto">
    <span className="c-folha">
      <Arte id="ponto_saque" />
      <strong>Ponto de Saque</strong>
      <span className="c-efeito">Vale 1 ponto.<small>É sua até o fim da partida.</small></span>
    </span>
    <b className="c-um" aria-hidden="true">1</b>
    <Lacre />
  </span>
);

/** `missao` é a chave em MISSOES. `meta` sai do alvo da missão quando não vem. Sem `feito`, a carta não mostra progresso (página de regras, impressão). */
export function CartaMissao({ missao, feito, meta = MISSOES[missao].alvo || 1 }) {
  const { titulo, texto } = MISSOES[missao];
  return (
    <span className="c-carta c-missao">
      <span className="c-folha">
        <em className="c-tom">Ordem secreta</em>
        <Arte id={`missao_${missao}`} />
        <strong>{titulo}</strong>
        <span className="c-efeito">{texto}</span>
        {feito != null && (
          <span className="c-marcas" role="img" aria-label={`${Math.min(feito, meta)} de ${meta}`}>
            {Array.from({ length: meta }, (_, i) => <Svg key={i} v="0 0 32 32" d={`<circle cx="16" cy="16" r="13.500" fill="${i < feito ? '#dca93f' : 'none'}" stroke="${K}" stroke-width="2.500"${i < feito ? '' : ' stroke-dasharray="5 4.400"'}/>${i < feito ? `<path d="M10 10l12 12M22 10L10 22" stroke="${K}" stroke-width="7.500" stroke-linecap="round"/><path d="M10 10l12 12M22 10L10 22" stroke="#d0303a" stroke-width="3.800" stroke-linecap="round"/>` : ''}`} />)}
          </span>
        )}
        <i>Vale 1 Carta de Ponto de Saque</i>
      </span>
    </span>
  );
}

/** `evento` é a chave em EVENTOS. */
export const CartaEvento = ({ evento, regras }) => (
  <span className="c-carta c-evento">
    <span className="c-folha">
      <Arte id={`evento_${evento}`} />
      <em className="c-tom">Vale para todos</em>
      <span className="c-placa"><strong>{EVENTOS[evento].titulo}</strong><span className="c-efeito">{textoNaRegra({ regras }, evento, EVENTOS[evento].efeito)}</span></span>
    </span>
  </span>
);

const ponto = (g, d) => { const t = g * Math.PI / 180; return `${(Math.sin(t) * d).toFixed(1)} ${(-Math.cos(t) * d).toFixed(1)}`; };
const pontas = (n, ini, longe, perto) => Array.from({ length: n }, (_, i) => { const g = ini + i * 360 / n; return `<path d="M0 0L${ponto(g - 180 / n, perto)}L${ponto(g, longe)}z" fill="#ffd36a"/><path d="M0 0L${ponto(g + 180 / n, perto)}L${ponto(g, longe)}z" fill="#a8731c"/>`; }).join('');
const rumos = Array.from({ length: 32 }, (_, i) => `M0 0L${ponto(i * 11.25, 260)}`).join('');
const VERSOS = {
  tesouro: `<path d="${rumos}" stroke="#dca93f" stroke-opacity=".4"/><circle r="84" fill="#0b2a36" stroke="#dca93f" stroke-width="2"/><circle r="77" fill="none" stroke="#dca93f" stroke-width="6" stroke-dasharray="7.560"/><circle r="70" fill="#1f5566" stroke="#dca93f" stroke-width="2"/><g stroke="${K}" stroke-width="2.200" stroke-linejoin="round">${pontas(8, 22.5, 62, 24)}${pontas(4, 45, 80, 24)}${pontas(4, 0, 106, 26)}</g><circle r="31" fill="#f4ead0" stroke="${K}" stroke-width="4"/><path d="M-13-14Q-2 0 13 13M14-14Q0-2-13 15" stroke="${K}" stroke-width="15" stroke-linecap="round" fill="none"/><path d="M-13-14Q-2 0 13 13M14-14Q0-2-13 15" stroke="#d0303a" stroke-width="8" stroke-linecap="round" fill="none"/>`,
  recurso: `<path d="${rumos}" stroke="#dca93f" stroke-opacity=".4"/><circle r="66" fill="#1f5566" stroke="#dca93f" stroke-width="5"/><g stroke="${K}" stroke-width="3" stroke-linejoin="round">${pontas(4, 45, 58, 22)}${pontas(4, 0, 100, 26)}</g><circle r="15" fill="#ffd36a" stroke="${K}" stroke-width="4"/>`,
};
export const Verso = ({ tipo = 'tesouro' }) => (
  <span className={`c-carta c-verso ${tipo}`}><span className="c-folha">{tipo === 'tesouro' && ILUSTRADAS.has('verso') ? <Arte id="verso" /> : <Svg v="-120 -172 240 344" d={VERSOS[tipo]} />}</span></span>
);
