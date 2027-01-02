/** Tudo o que as variedades mostram na tela: escolha de mapa e capitão, e o painel "A bordo" da mesa. */
import { useState } from 'react';
import { meusMapas } from '../core/aparelho.js';
import { CORES } from '../engine/data.js';
import { MODOS } from '../engine/data.js';
import { CAPITAES, EVENTOS, MAPAS, MAX_MISSOES, MISSOES, TAMANHOS } from '../engine/extras.js';
import { jogador } from '../engine/engine.js';
import { COROAS, marDiferente, modoVitoria } from '../engine/modos.js';
import { faltaPara } from '../engine/vitoria.js';
import { nomePirata } from '../engine/nomes.js';
import { textoNaRegra } from '../engine/regras.js';
import { CartaEvento, CartaMissao } from './cartas.jsx';
import { Janela, Traco } from './pecas.jsx';
import { paleta } from './Tema.jsx';
import { Busto } from './visuais.jsx';
import '../extras.css';

/** Cor de cada capitão e das Coroas, pelo campo `cor` do jogador. */
export const COR = Object.fromEntries([...CORES.map((c) => [c.id, c.hex]), ...Object.entries(COROAS).map(([id, c]) => [id, c.cor])]);

// ------------------------------------------------------------ desenhos

const TRACOS = {
  artilheira: <><circle cx="10.5" cy="14" r="6.5" fill="currentColor" fillOpacity=".25" /><path d="M15 9.5l3-3M18 2.5v2.5M21.5 6H19M21 3l-1.2 1.2" /></>,
  navegador: <><circle cx="12" cy="12" r="9" /><path d="M12 4.5l2.4 7.5-2.4 7.5-2.4-7.5z" fill="currentColor" /><path d="M4.5 12h2M17.5 12h2" /></>,
  abordadora: <path d="M14.5 3v9.5a5 5 0 1 1-10 0V11M11 3h7" strokeWidth="2.4" />,
  mercador: <><ellipse cx="12" cy="6.5" rx="6.5" ry="2.8" fill="currentColor" fillOpacity=".25" /><path d="M5.5 6.500v5c0 1.500 2.900 2.800 6.500 2.800s6.500-1.300 6.500-2.800v-5M5.500 11.500v5c0 1.500 2.900 2.800 6.500 2.800s6.500-1.300 6.500-2.800v-5" /></>,
  cacadora: <><path d="M16.5 3.5l4 4M18.500 5.500L10 14" /><path d="M4 20c-.5-4.500 1.800-7.200 6-6 1.200 4.200-1.500 6.500-6 6z" fill="currentColor" /></>,
  tempestade: <path d="M13.5 2L5 13.500h5.500L9 22l9-12.500h-5.500z" fill="currentColor" />,
  guardia: <path d="M6 21V9H4V3.500h3.200v2h3.100v-2h3.400v2h3.100v-2H20V9h-2v12zM10 21v-4.500a2 2 0 0 1 4 0V21" />,
  carpinteiro: <><path d="M3.500 5.500h10.500l3.500 3.500-2.300 2.300L13 9.500H3.500z" fill="currentColor" /><path d="M8.500 10v11.500" strokeWidth="2.800" /></>,
  ventos: <path d="M3 8h11a3 3 0 1 0-3-3M3 12.500h15a3 3 0 1 1-3 3M3 17h7" />,
  calmaria: <path d="M3 8.500h18M5.500 13h13M8.500 17.500h7" />,
  polvora: <><path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" fill="currentColor" fillOpacity=".25" /><path d="M9.500 14.500A2.500 2.500 0 0 0 12 17" /></>,
  patrulha: <path d="M3 19h18M4.500 19L3 7.500l5 4 4-7.500 4 7.500 5-4L19.500 19" />,
  feira: <><ellipse cx="12" cy="12" rx="6.500" ry="9" fill="currentColor" fillOpacity=".25" /><path d="M6.300 8h11.400M6.300 16h11.400" /></>,
  generosa: <path d="M2 14c3-5 6-5 9 0s6 5 11-2M2 19.500c3-3.500 6-3.500 9 0s6 3.500 11-1M12 3v6M9 6h6" />,
  kraken: <path d="M5 21.500c0-8 1.500-10.500 4-10.500 2 0 2 3 0 3-2.500 0-3-6.500 2-9s9 1 8 6-5 4-5 1M14 21.500c0-3 1-5 3.500-5" />,
  mares: <path d="M5.500 5.500l13 13M18.500 5.500l-13 13" strokeWidth="3" />,
  tormenta: <><path d="M7 14a4 4 0 0 1 .500-8 5 5 0 0 1 9.500 1 3.500 3.500 0 0 1 0 7" /><path d="M12.500 11.500l-2.500 4.500h3.500L11 21.500" /></>,
  objetivo: <><path d="M4 21V3M4 4h14l-3.500 4.500L18 13H4" fill="currentColor" fillOpacity=".25" /></>,
  missao: <><path d="M6 3h10l3 3v15H6z" fill="currentColor" fillOpacity=".25" /><path d="M9 9h7M9 13h7M9 17h4" /></>,
  mapa: <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" />,
};
/** Emblema de capitão, evento, missão ou mapa. */
export const Emblema = ({ id, t = 22 }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" aria-hidden="true" className="emblema" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{TRACOS[id]}</svg>
);

const artigo = (c) => c.titulo.replace(/^[ao] /, '');

// ------------------------------------------------------------ montar a partida

/** Miniatura do mapa: o mar, duas ilhas e o que o tema tem de seu. */
function MiniMapa({ tema }) {
  const p = paleta(tema);
  const ilha = (d) => <><path d={d} fill={p.raso} stroke={p.raso} strokeWidth="7" strokeLinejoin="round" /><path d={d} fill={p.areia} stroke={p.areia} strokeWidth="3" strokeLinejoin="round" /><path d={d} fill={p.mata} transform="translate(1.5 1.5) scale(.93)" /></>;
  return (
    <svg viewBox="0 0 96 56" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs><radialGradient id={`mini-${tema}`} cx="35%" cy="30%" r="90%">{p.mar.map((c, i) => <stop key={c} offset={i / 2} stopColor={c} />)}</radialGradient></defs>
      <rect width="96" height="56" fill={`url(#mini-${tema})`} />
      <path d="M6 14q4-3 8 0t8 0M60 48q4-3 8 0t8 0M70 10q4-3 8 0" stroke="#fff" strokeOpacity=".28" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {tema === 'arquipelago'
        ? [[14, 30], [30, 14], [44, 36], [58, 18], [74, 34], [84, 14], [26, 46]].map(([x, y]) => <g key={x}>{ilha(`M${x - 5} ${y - 3}h10v7h-10z`)}</g>)
        : <>{ilha('M14 24h22v16h-12v-6h-10z')}{ilha('M58 14h24v10h-12v12h-12z')}</>}
      {tema === 'gelo' && [[46, 16], [44, 44], [86, 44], [10, 48]].map(([x, y]) => <path key={x} d={`M${x - 6} ${y - 2}l4-5 7 1 3 5-3 6-7 1z`} fill="#eef9fe" stroke="#9fd0e6" />)}
      {tema === 'vulcao' && <><circle cx="70" cy="22" r="15" fill="#ff7a2e" fillOpacity=".35" /><path d="M60 30l7-14h6l7 14z" fill="#4a3a35" /><path d="M67 16h6l-1 5-2-2-2 3z" fill="#ffb13d" /></>}
      {tema === 'nevoa' && <><rect x="40" width="56" height="56" fill="#dfe8e6" fillOpacity=".72" /><path d="M44 16h40M50 30h44M42 44h36" stroke="#fff" strokeOpacity=".8" strokeWidth="3" strokeLinecap="round" /></>}
    </svg>
  );
}

const LIGAS = [
  ['capitaes', 'Capitães com poderes', 'Cada capitão tem um poder só dele.'],
  ['eventos', 'Eventos no mar', 'A cada rodada, uma carta muda as regras para todos.'],
  ['missoes', 'Missões secretas', 'Cada missão cumprida vale 1 Ponto de Saque.'],
];

/** Mapa e variedades. Usa e devolve `mapa`, `desenho`, `meu`, `capitaes`, `eventos` e `missoes` dentro de `v`. `fixos` deixa de fora os mapas desenhados. `lugares` diz quantos capitães há por mesa quando não é `v.vagas`. */
export function OpcoesVariedade({ v, mudar, fixos, lugares = v.vagas }) {
  const meus = fixos ? [] : meusMapas();
  const set = (x) => mudar({ ...v, ...x });
  const meu = v.meu != null && meus[v.meu] ? meus[v.meu] : null;
  const tema = MAPAS[v.mapa] ? v.mapa : 'classico';
  const escolher = (x) => {
    const k = x.startsWith('meu:') ? Number(x.slice(4)) : null;
    set(k == null ? { meu: null, desenho: null, mapa: x } : { meu: k, desenho: meus[k].linhas, mapa: meus[k].clima });
  };
  return (
    <fieldset className="variedade"><legend>Variedades</legend>
      <div className="mapas" role="radiogroup" aria-label="Mapa">
        {Object.entries(MAPAS).map(([k, m]) => (
          <button key={k} type="button" role="radio" aria-checked={!meu && tema === k} data-mapa={k} onClick={() => escolher(k)}><MiniMapa tema={k} /><b>{m.nome}</b><small>{m.resumo}</small></button>
        ))}
        {meus.map((m, k) => (
          <button key={`meu${k}`} type="button" role="radio" aria-checked={v.meu === k} onClick={() => escolher(`meu:${k}`)}><MiniMapa tema={m.clima} /><b>{m.nome}</b><small>Desenhado por você.</small></button>
        ))}
      </div>
      <p className="nota">{meu ? `Mapa desenhado por você, com as regras de ${MAPAS[tema].nome}.` : MAPAS[tema].regra || MAPAS[tema].resumo}</p>
      {!meu && (
        <>
          <b id="rotulo-tamanho">Tamanho do mar</b>
          <div className="tamanhos" role="radiogroup" aria-labelledby="rotulo-tamanho">
            {Object.entries(TAMANHOS).map(([k, t]) => {
              const [de, ate] = t.capitaes;
              const bom = lugares >= de && lugares <= ate;
              return (
                <button key={k} type="button" role="radio" data-tamanho={k} aria-checked={(v.tamanho || (lugares === 2 ? 'pequeno' : 'medio')) === k}
                  onClick={() => set({ tamanho: k, meta: (MODOS[v.modo]?.meta ?? 10) + t.metaExtra })}>
                  <svg viewBox={`0 0 ${t.placas[0] * 8 + 2} 26`} width={t.placas[0] * 8 + 2} height="26" aria-hidden="true">
                    {Array.from({ length: t.placas[0] * t.placas[1] }, (_, i) => <rect key={i} x={1 + (i % t.placas[0]) * 8} y={13 - t.placas[1] * 4 + Math.floor(i / t.placas[0]) * 8} width="7" height="7" rx="1.5" fill="currentColor" />)}
                  </svg>
                  <b>{t.nome}</b><small>{de} a {ate} capitães{bom ? '' : lugares < de ? ', sobra mar' : ', fica apertado'}</small>
                </button>
              );
            })}
          </div>
          <p className="nota">Mapa maior tem mais ilhas e mais tesouros, e a partida pede mais pontos. No celular, use Ampliar para ver de perto.</p>
        </>
      )}
      {LIGAS.map(([k, nome, texto]) => (
        <label key={k} className="marcar"><input type="checkbox" checked={Boolean(v[k])} onChange={(e) => set({ [k]: e.target.checked })} /><span><b>{nome}</b><small>{texto}</small></span></label>
      ))}
      <button type="button" className="surpresa" onClick={() => { const ks = Object.keys(MAPAS); set({ meu: null, desenho: null, tamanho: undefined, mapa: ks[Math.floor(Math.random() * ks.length)], capitaes: true, eventos: true, missoes: true }); }}>
        <Emblema id="ventos" t={20} /> Sortear o mar e ligar tudo</button>
    </fieldset>
  );
}

/** Botão de dado que troca o nome por um nome pirata sorteado. */
export const SorteiaNome = ({ mudar, de = 'o capitão' }) => (
  <button type="button" aria-label={`Sortear um nome pirata para ${de}`} title="Sortear um nome pirata" onClick={() => mudar(nomePirata())}>
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" strokeWidth="2" />{[[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.7" fill="currentColor" />)}</svg>
  </button>
);

export function EscolhaCapitao({ valor, mudar, de, ...resto }) {
  return (
    <select aria-label={`Capitão de ${de}`} className="capitao" value={valor || ''} onChange={(e) => mudar(e.target.value)} {...resto}>
      <option value="">Capitão sorteado</option>
      {Object.entries(CAPITAES).map(([k, c]) => <option key={k} value={k}>{c.nome}, {c.titulo}</option>)}
    </select>
  );
}

export const FichaCapitao = ({ id, regras }) => {
  const c = CAPITAES[id];
  return c ? <span className="ficha-capitao"><Emblema id={id} t={26} /><span><b>{c.nome}, {c.titulo}</b><small>{textoNaRegra({ regras }, id, c.poder)}</small></span></span> : null;
};

/** Resumo em uma linha do que a partida tem de diferente. */
export function resumoVariedade(p) {
  const partes = [p.desenho ? 'mapa desenhado' : p.mapa && p.mapa !== 'classico' ? MAPAS[p.mapa]?.nome : null,
    !p.desenho && TAMANHOS[p.tamanho] && `mar ${TAMANHOS[p.tamanho].nome.toLowerCase()}`,
    p.capitaes && 'capitães', p.eventos && 'eventos', p.missoes && 'missões', ...(p.regras ? marDiferente(p.regras) : []).map((x) => x[0].toLowerCase() + x.slice(1))].filter(Boolean);
  return partes.join(', ');
}

// ------------------------------------------------------------ na mesa

/** Capitão de peito para cima, com o chapéu passando do quadro na cor dele. O tamanho vem de --b. */
export const Quadro = ({ j }) => <span className={`porta-retrato ${j.coroa ? 'deserta' : ''}`} style={{ '--cor': COR[j.cor] }}>{j.coroa ? <Traco nome="coroa" t={52} /> : <Busto n={j.avatar} />}</span>;

/** Fileira com o objetivo, o capitão, o evento da rodada e a missão de quem joga. Tocar abre tudo por extenso; o objetivo, regiões e frotas abrem com `aoObjetivo`. */
export function Bordo({ s, eu, aoObjetivo }) {
  const [aberto, setAberto] = useState(false);
  const j = jogador(s, eu);
  const cap = CAPITAES[j?.capitao];
  const ev = EVENTOS[s.evento?.id];
  const mis = MISSOES[j?.missao?.id];
  const tema = s.mapa && s.mapa !== 'classico' ? MAPAS[s.mapa] : null;
  const feitas = j?.missoes?.length || 0;
  const alvo = modoVitoria(s) !== 'pontos';
  const frotas = s.regras?.frotas;
  const mar = [(s.regioes || s.ilhas.some((i) => i.recurso)) && (s.regioes ? 'regiões' : 'recursos'), (frotas?.patrulha || frotas?.galeao) && 'Coroas', frotas?.procurado && 'Procurado'].filter(Boolean).join(', ');
  if (!cap && !ev && !tema && !s.opcoes?.missoes && !alvo && !mar) return null;
  const chip = (id, texto, classe = '', fazer = () => setAberto(true)) => <button key={id + texto} type="button" className={`chip ${classe}`} title={texto} onClick={fazer}><Emblema id={id} t={20} /><span>{texto}</span></button>;
  return (
    <div className="bordo" aria-label="Variedades desta partida">
      {alvo && chip('objetivo', j && !j.fora ? faltaPara(s, eu) : 'Objetivo', 'alvo', aoObjetivo)}
      {mar && chip('patrulha', mar[0].toUpperCase() + mar.slice(1), '', aoObjetivo)}
      {ev && chip(s.evento.id, ev.titulo, ev.dura ? 'quente' : '')}
      {mis && chip('missao', mis.conta ? `${mis.titulo} ${Math.min(j.missao.n, mis.alvo)}/${mis.alvo}` : mis.titulo)}
      {j && s.opcoes?.missoes && !mis && chip('missao', `Missões ${feitas}/${MAX_MISSOES}`)}
      {cap && chip(j.capitao, artigo(cap))}
      {tema && chip('mapa', tema.nome)}
      {aberto && (
        <Janela titulo="A bordo" className="larga" fechar={() => setAberto(false)}>
          <div className="abertas">
            {ev && <div><h3>Evento da rodada</h3><CartaEvento evento={s.evento.id} regras={s.regras} /></div>}
            {j && s.opcoes?.missoes && <div><h3>Sua missão secreta</h3>
              {mis ? <CartaMissao missao={j.missao.id} feito={mis.conta ? j.missao.n : 0} />
                : <p>{feitas >= MAX_MISSOES ? `Você já cumpriu as ${MAX_MISSOES} missões desta partida.` : 'Nenhuma missão disponível agora.'}</p>}</div>}
          </div>
          {tema && <><h3>Mapa: {tema.nome}</h3><p>{tema.regra}</p></>}
          {s.opcoes?.capitaes && (
            <><h3>Capitães na mesa</h3>
              <ul className="capitaes-mesa">{s.jogadores.map((o) => (
                <li key={o.id}><Quadro j={o} /><span><b>{o.id === eu ? 'Você' : o.nome}</b>{s.opcoes.missoes && <small>{o.missoes?.length || 0} de {MAX_MISSOES} missões</small>}</span><FichaCapitao id={o.capitao} regras={s.regras} /></li>
              ))}</ul></>
          )}
        </Janela>
      )}
    </div>
  );
}
