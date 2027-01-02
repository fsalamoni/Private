/** O que os modos de vitória, as regiões e as frotas mostram na mesa: desenhos do mapa e o que a janela do objetivo explica. */
import { FROTAS, MODOS_REGIAO, PROCURADO } from '../engine/modos.js';
import { jogador } from '../engine/engine.js';
import { quantos } from '../engine/frotas.js';
import { limiteDe, regiaoDoLado } from '../engine/vitoria.js';
import { Icone, NOME_RECURSO } from './pecas.jsx';

/** Uma cor por região, longe das cores dos capitães. O recurso e o nome dizem o mesmo sem depender da cor. */
export const COR_REGIAO = ['#f6a5c0', '#a9e34b', '#ffb37a', '#9aa7ff', '#f4e27a', '#7fe3d0', '#d9a6ff', '#e6d3b3'];

/** Selo redondo com o recurso que a ilha rende. */
export const SeloRecurso = ({ nome, cor = '#ffe7a6' }) => <g><circle r="9.500" fill="#14202a" stroke={cor} strokeWidth="2" /><g transform="translate(-7 -7)"><Icone nome={nome} t={14} /></g></g>;
export const SeloCoroa = () => <path d="M-11 7l-3-13 7 5 7-9 7 9 7-5-3 13z" fill="#ffc53d" stroke="#2b1a14" strokeWidth="2" strokeLinejoin="round" />;
export const SeloCarga = () => <g stroke="#2b1a14" strokeWidth="1.500" strokeLinejoin="round"><path d="M-8-1q0-6 8-6t8 6v7H-8z" fill="#a8701a" /><path d="M-8-1H8" /><circle r="2.400" cy="0" fill="#ffc53d" /></g>;
/** Bandeirinha com a sigla da Coroa, para reconhecer o navio sem depender da cor. */
export const SeloFrota = ({ sigla, cor }) => <g><rect x="-10" y="-7" width="20" height="14" rx="2" fill={cor} stroke="#fff7e2" strokeWidth="1.400" /><text y="3.800" textAnchor="middle" fontSize="10" fontWeight="800" fill="#14202a">{sigla}</text></g>;

/** Linhas a mais na legenda do mapa, só quando a partida tem a peça. */
export const legendaDosModos = (s) => [
  s.ilhas.some((i) => i.recurso) && ['Recurso da ilha: o que ela rende para o dono, sempre o mesmo.', <SeloRecurso key="r" nome="ferro" />],
  s.regioes && ['Mancha colorida em volta das ilhas: a região. Quem tem todas as ilhas dela recebe cartas a mais.', <circle key="m" r="14" fill={COR_REGIAO[0]} fillOpacity=".6" />],
  s.coroa != null && ['Coroa: a Ilha da Coroa. Quem a segurar pelas rodadas combinadas vence.', <SeloCoroa key="c" />],
  quantos(s, 'patrulha') > 0 && [`Navio GB: ${FROTAS.patrulha.nome}. ${FROTAS.patrulha.resumo}`, <SeloFrota key="g" sigla="GB" cor="#e06a6e" />],
  quantos(s, 'galeao') > 0 && [`Navio ES: ${FROTAS.galeao.nome}. ${FROTAS.galeao.resumo}`, <SeloFrota key="e" sigla="ES" cor="#e0a81e" />],
  s.regras?.vitoria?.modo === 'tesouro' && ['Baú sobre um navio: a carga do galeão. Leve-a a um porto seu.', <SeloCarga key="b" />],
].filter(Boolean);

/** Regiões, frotas, recompensas e limite, embaixo do placar do objetivo. */
export function ComoEstaOMar({ s, eu }) {
  const frotas = ['patrulha', 'galeao'].filter((k) => quantos(s, k));
  const premiados = s.regras?.frotas?.procurado ? s.jogadores.filter((j) => j.recompensa) : [];
  const nome = (j) => (j.id === eu ? 'Você' : j.nome);
  return (
    <>
      {limiteDe(s) && <p className="nota">Rodada {Math.max(1, s.rodada)} de {limiteDe(s)}. Se ninguém cumprir o objetivo até lá, vence quem estiver mais perto. No empate, quem tiver mais pontos.</p>}
      {s.regioes && (
        <><h3>Regiões</h3>
          <ul className="regioes">{s.regioes.map((r) => {
            const donos = [...new Set(r.ilhas.map((i) => s.ilhas[i].dono).filter(Boolean))];
            const senhor = s.jogadores.find((j) => donos.includes(j.id) && regiaoDoLado(s, r, j.id));
            return (
              <li key={r.id} style={{ '--regiao': COR_REGIAO[r.id] }}><Icone nome={r.recurso} t={26} /><span><b>{r.nome}</b><small>{NOME_RECURSO[r.recurso]}, {r.ilhas.length} ilhas: {senhor ? <b>dominada por {senhor.id === eu ? 'você' : senhor.nome}</b>
                : s.jogadores.map((j) => [j, r.ilhas.filter((i) => s.ilhas[i].dono === j.id).length]).filter(([, n]) => n).map(([j, n]) => `${nome(j)} ${n}`).join(', ') || 'sem dono'}</small></span></li>
            );
          })}</ul>
          <p className="nota">{MODOS_REGIAO.regioes.resumo}{s.regras.regioes.bonus > 0 && ` Nesta partida: ${s.regras.regioes.bonus} a mais por turno.`}</p></>
      )}
      {!s.regioes && s.ilhas.some((i) => i.recurso) && <p className="nota">{MODOS_REGIAO.ilhas.resumo}</p>}
      {frotas.length > 0 && <><h3>Navios das Coroas</h3><ul>{frotas.map((k) => <li key={k}><b>{FROTAS[k].nome}.</b> {FROTAS[k].resumo}</li>)}</ul></>}
      {s.regras?.frotas?.procurado && (
        <><h3>Procurado</h3><p>{premiados.length ? premiados.map((j) => `${nome(j)}: ${j.recompensa} Ouro`).join('. ') : 'Ninguém tem a cabeça a prêmio ainda'}.</p><p className="nota">{PROCURADO}</p></>
      )}
    </>
  );
}

/** O que a ilha rende por turno: "1 Ferro" ou "1 carta". */
export const rendeDe = (i) => `1 ${i.recurso ? NOME_RECURSO[i.recurso] : 'carta'}`;
/** Nome do navio de outro dono na tela: o da Coroa pela classe. */
export const nomeDoNavio = (s, n) => (n.classe ? FROTAS[n.classe].nome : `navio de ${jogador(s, n.dono).nome}`);
/** O que se ganha ao afundar este navio. */
export const premioDe = (s, n) => [
  n.classe === 'galeao' ? '3 Ouro' : '1 Ponto de Saque',
  !n.classe && jogador(s, n.dono).recompensa > 0 && `${jogador(s, n.dono).recompensa} Ouro de recompensa`,
  n.carga && 'a carga do tesouro',
].filter(Boolean).join(' e ');
