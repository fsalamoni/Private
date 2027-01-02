/** Montar e jogar uma partida no próprio aparelho. */
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { CORES, MODOS } from '../engine/data.js';
import { MAPAS, TAMANHOS } from '../engine/extras.js';
import { jogador } from '../engine/engine.js';
import { comoVence, modoVitoria } from '../engine/modos.js';
import { feitosLocais, guardarVisual, lembrado, meusMapas, rostoLocal, visualLocal } from '../core/aparelho.js';
import { cadaUmSeuNavio, capituloEmJogo, comecar, partidaSalva, revancheLocal, useLocal } from '../game/local.js';
import { JanelaAparencia, Pertences } from '../game/aparencia.jsx';
import { NovasConquistas } from '../game/visuais.jsx';
import Mesa from '../game/Mesa.jsx';
import { CartaMar, Figura, Silhueta } from '../game/capa.jsx';
import { Arte } from '../game/cartas.jsx';
import { Janela, QTD_ROSTOS, Traco } from '../game/pecas.jsx';
import { concluir } from '../game/campanha.js';
import { EscolhaCapitao, resumoVariedade, SorteiaNome } from '../game/Variedade.jsx';
import { nomesPiratas } from '../engine/nomes.js';
import { useConta } from '../core/conta.jsx';

export const NIVEIS = { 1: 'Grumete', 2: 'Contramestre', 3: 'Capitão' };

/** Modo, quantos capitães, pontos e tempo. `rostos` são os retratos de quem já está na mesa. */
function ComoJogar({ v, mudar, turno, rostos = [12, 1, 2, 7, 4, 15] }) {
  const m = MODOS[v.modo];
  const regras = lembrado('regras') || {}; // as que o admin deixou valendo
  const porPontos = modoVitoria({ regras }) === 'pontos';
  const set = (x) => mudar({ ...v, ...x });
  const time = (i) => (m.equipes ? i % m.equipes : i);
  return (
    <section className="escolha">
      <h2>Quem contra quem</h2>
      <div className="modos-jogo" role="radiogroup" aria-label="Modo">
        {Object.entries(MODOS).map(([k, x]) => (
          <button key={k} type="button" role="radio" aria-checked={v.modo === k} onClick={() => set({ modo: k, vagas: x.jogadores.includes(v.vagas) ? v.vagas : x.jogadores[0], meta: x.meta })}>
            <span className="galhardetes" aria-hidden="true">{Array.from({ length: x.equipes || 3 }, (_, i) => (
              <i key={i} style={{ '--cor': CORES[i].hex }}>{Array.from({ length: x.equipes ? x.jogadores[0] / x.equipes : 1 }, (_, n) => <Traco key={n} nome="chapeu" t={20} />)}</i>
            ))}</span>
            {x.nome}
          </button>
        ))}
      </div>
      <b id="rotulo-quantos">{v.vagas} capitães{m.equipes ? `, em ${m.equipes} equipes` : v.vagas === 2 ? ', um duelo' : ''}</b>
      <div className="quantos" role="radiogroup" aria-labelledby="rotulo-quantos">
        {[1, 2, 3, 4, 5, 6].map((n) => {
          const dentro = n <= v.vagas;
          const conteudo = <><Figura n={rostos[n - 1]} /><b>{n}</b></>;
          const estilo = { '--cor': CORES[time(n - 1)].hex };
          return m.jogadores.length > 1 && m.jogadores.includes(n)
            ? <button key={n} type="button" role="radio" aria-checked={v.vagas === n} aria-label={`${n} capitães`} className={dentro ? 'dentro' : ''} style={estilo} onClick={() => set({ vagas: n })}>{conteudo}</button>
            : <span key={n} aria-hidden="true" className={dentro ? 'dentro' : ''} style={estilo}>{conteudo}</span>;
        })}
      </div>
      <div className="campos">
        {porPontos ? <div className="passo-conta" role="group" aria-label="Pontos para vencer"><b>Pontos para vencer</b>
          <button type="button" className="mini" aria-label="Menos 1 ponto" disabled={v.meta <= 5} onClick={() => set({ meta: v.meta - 1 })}>−</button>
          <output>{v.meta}</output>
          <button type="button" className="mini" aria-label="Mais 1 ponto" disabled={v.meta >= 25} onClick={() => set({ meta: v.meta + 1 })}>+</button></div>
          : <p className="passo-conta"><b>Como se vence</b><span>{comoVence(regras.vitoria)}</span></p>}
        <label>Tempo de partida<select value={v.minutos} onChange={(e) => set({ minutos: Number(e.target.value) })}><option value="0">Sem limite</option>{[20, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n} minutos</option>)}</select></label>
        {turno && <label>Tempo por jogada<select value={v.tempoTurno} onChange={(e) => set({ tempoTurno: Number(e.target.value) })}><option value="60">1 minuto</option><option value="120">2 minutos</option><option value="300">5 minutos</option><option value="86400">1 dia (por turnos)</option></select></label>}
      </div>
    </section>
  );
}

const LIGAS = [
  ['capitaes', 'Capitães com poderes', 'Cada um tem um poder só dele.', <Figura n={13} />],
  ['eventos', 'Eventos no mar', 'A cada rodada, uma carta muda as regras para todos.', <Arte id="evento_kraken" />],
  ['missoes', 'Missões secretas', 'Cada missão cumprida vale 1 Ponto de Saque.', <Arte id="missao_cacador" />],
];

/** Mapa, tamanho do mar e variedades. Mesmas propriedades de `OpcoesVariedade`: `fixos` deixa de fora os mapas desenhados; `lugares` é quantos capitães há por mesa. */
export function QualMar({ v, mudar, fixos, lugares = v.vagas }) {
  const meus = fixos ? [] : meusMapas();
  const set = (x) => mudar({ ...v, ...x });
  const meu = v.meu != null && meus[v.meu] ? meus[v.meu] : null;
  const tema = MAPAS[v.mapa] ? v.mapa : 'classico';
  const surpresa = () => { const ks = Object.keys(MAPAS); set({ meu: null, desenho: null, tamanho: undefined, mapa: ks[Math.floor(Math.random() * ks.length)], capitaes: true, eventos: true, missoes: true }); };
  return (
    <section className="escolha">
      <h2>Em que mar</h2>
      <div className="mares" role="radiogroup" aria-label="Mapa">
        {Object.entries(MAPAS).map(([k, m]) => (
          <button key={k} type="button" role="radio" aria-checked={!meu && tema === k} data-mapa={k} onClick={() => set({ meu: null, desenho: null, mapa: k })}><CartaMar tema={k} /><b>{m.nome}</b></button>
        ))}
        {meus.map((m, k) => (
          <button key={`meu${k}`} type="button" role="radio" aria-checked={v.meu === k} onClick={() => set({ meu: k, desenho: m.linhas, mapa: m.clima })}><CartaMar tema={m.clima} desenho={m.linhas} /><b>{m.nome}</b></button>
        ))}
        <button type="button" className="surpresa" onClick={surpresa}><Traco nome="dado" t={44} /><b>Surpresa</b><small>Sorteia o mar e liga tudo</small></button>
      </div>
      <p className="nota">{meu ? `Mapa desenhado por você, com as regras de ${MAPAS[tema].nome}.` : MAPAS[tema].regra || MAPAS[tema].resumo}</p>
      {!meu && (
        <>
          <b id="rotulo-tamanho">Tamanho do mar</b>
          <div className="portes" role="radiogroup" aria-labelledby="rotulo-tamanho">
            {Object.entries(TAMANHOS).map(([k, t]) => {
              const [de, ate] = t.capitaes;
              return (
                <button key={k} type="button" role="radio" data-tamanho={k} aria-checked={(v.tamanho || (lugares === 2 ? 'pequeno' : 'medio')) === k}
                  onClick={() => set({ tamanho: k, meta: (MODOS[v.modo]?.meta ?? 10) + t.metaExtra })}>
                  <Silhueta placas={t.placas} /><b>{t.nome}</b><small>{lugares < de ? 'sobra mar' : lugares > ate ? 'fica apertado' : `${de} a ${ate} capitães`}</small>
                </button>
              );
            })}
          </div>
          <p className="nota">Mar maior tem mais ilhas e tesouros, e pede mais pontos.</p>
        </>
      )}
      <b>Temperos</b>
      <div className="temperos">{LIGAS.map(([k, nome, texto, arte]) => (
        <label key={k} className={k}><span className="quadrinho" aria-hidden="true">{arte}</span><span><b>{nome}</b><small>{texto}</small></span><input type="checkbox" checked={Boolean(v[k])} onChange={(e) => set({ [k]: e.target.checked })} /></label>
      ))}</div>
    </section>
  );
}

/** Opções comuns às partidas locais e às salas online. */
export const Opcoes = ({ v, mudar, turno }) => <><ComoJogar v={v} mudar={mudar} turno={turno} /><QualMar v={v} mudar={mudar} /></>;

export function Nova() {
  const ir = useNavigate();
  const [q] = useSearchParams();
  const { perfil } = useConta();
  const regras = lembrado('regras') || {};
  const porPontos = modoVitoria({ regras }) === 'pontos';
  const [v, setV] = useState(() => {
    const meu = meusMapas()[q.get('mapa')]; // veio do editor
    return {
      modo: 'livre', vagas: q.get('turma') ? 3 : 4, meta: 10, minutos: 0, capitaes: false, eventos: false, missoes: false,
      ...(meu ? { meu: Number(q.get('mapa')), desenho: meu.linhas, mapa: meu.clima } : { meu: null, desenho: null, mapa: 'classico' }),
    };
  });
  const eu = perfil?.avatar ?? rostoLocal();
  const [lugares, setLugares] = useState(() => cadaUmSeuNavio([
    { nome: perfil?.nome || 'Você', avatar: eu, tipo: 'gente', visual: visualLocal() },
    ...nomesPiratas(5).map((nome, i) => (q.get('turma') && i < 2 ? { nome: `Capitão ${i + 2}`, avatar: (eu + i + 1) % QTD_ROSTOS, tipo: 'gente' } : { nome, avatar: (eu + i + 1) % QTD_ROSTOS, tipo: '2' })),
  ]));
  const [trocando, setTrocando] = useState(null); // lugar que está escolhendo capitão, navio e dado
  const [erro, setErro] = useState('');
  const [salva] = useState(partidaSalva);
  const muda = (i, x) => setLugares(lugares.map((l, k) => (k === i ? { ...l, ...x } : l)));
  const jogar = (e) => {
    e.preventDefault();
    const js = lugares.slice(0, v.vagas).map((l, i) => ({
      id: `j${i}`, visual: l.visual, nome: l.nome.trim().slice(0, 24) || `Capitão ${i + 1}`, avatar: l.avatar, cor: CORES[i].id, ia: l.tipo !== 'gente', nivel: Number(l.tipo) || 2, capitao: l.capitao || undefined,
    }));
    if (js.every((j) => j.ia)) { setErro('Deixe pelo menos um lugar para uma pessoa.'); return; }
    const { mapa, desenho, tamanho, capitaes, eventos, missoes } = v;
    try { comecar({ modo: v.modo, jogadores: js, meta: Math.min(25, Math.max(5, v.meta || 10)), minutos: v.minutos, mapa, desenho, tamanho, capitaes, eventos, missoes }); ir('/partida', { state: { nova: Date.now() } }); } catch (x) { setErro(x.message); }
  };
  return (
    <main className="pagina montar">
      <h1>Montar partida</h1>
      {salva && <p className="destaque-linha">Você tem uma partida pela metade. Começar outra apaga essa. <Link to="/partida">Continuar a partida</Link></p>}
      <form onSubmit={jogar}>
        <div>
          <ComoJogar v={v} mudar={setV} rostos={lugares.map((l) => l.avatar)} />
          <section className="escolha">
            <h2>Tripulação</h2>
            <ol className="convoca">
              {lugares.slice(0, v.vagas).map((l, i) => (
                <li key={i} style={{ '--cor': CORES[i].hex }}>
                  <button type="button" className="limpo retrato" aria-label={`Trocar capitão, navio e dado de ${l.nome}`} onClick={() => setTrocando(i)}><Pertences visual={l.visual} /><Figura n={l.avatar} /><span aria-hidden="true">Trocar</span></button>
                  {MODOS[v.modo].equipes > 0 && <b className="equipe">Equipe {(i % MODOS[v.modo].equipes) + 1}</b>}
                  <span className="com-dado"><input aria-label={`Nome do capitão ${i + 1}`} value={l.nome} maxLength={24} onChange={(e) => muda(i, { nome: e.target.value })} /><SorteiaNome de={`o capitão ${i + 1}`} mudar={(nome) => muda(i, { nome })} /></span>
                  <select aria-label={`Quem controla ${l.nome}`} value={l.tipo} onChange={(e) => muda(i, { tipo: e.target.value })}>
                    <option value="gente">Pessoa</option>{Object.entries(NIVEIS).map(([n, t]) => <option key={n} value={n}>IA {t}</option>)}
                  </select>
                  {v.capitaes && <EscolhaCapitao de={l.nome} valor={l.capitao} mudar={(capitao) => muda(i, { capitao })} />}
                </li>
              ))}
            </ol>
          </section>
        </div>
        <QualMar v={v} mudar={setV} />
        <div className="zarpar">
          <p><b>{v.vagas} capitães, {MODOS[v.modo].nome.toLowerCase()}</b><small>{[MAPAS[v.mapa].nome, resumoVariedade({ ...v, mapa: null, tamanho: v.tamanho || (v.vagas === 2 ? 'pequeno' : 'medio'), regras })].filter(Boolean).join(', ')}. {porPontos ? `Vence quem fizer ${v.meta} pontos.` : `Vitória: ${comoVence(regras.vitoria)}.`}</small></p>
          <button className="forte" type="submit">Zarpar</button>
          {erro && <p className="aviso" role="alert">{erro}</p>}
        </div>
      </form>
      <p className="nota">Quer outro mar? <Link to="/editor">Desenhe seu mapa</Link> ou siga a <Link to="/campanha">campanha</Link>.</p>
      {trocando != null && (
        <JanelaAparencia titulo={lugares[trocando].nome === 'Você' ? 'Seu visual' : lugares[trocando].nome.trim() || `Capitão ${trocando + 1}`} avatar={lugares[trocando].avatar} visual={lugares[trocando].visual} feitos={feitosLocais()} cor={CORES[trocando].hex} lugar={trocando}
          salvar={(x) => { muda(trocando, x); if (trocando === 0 && lugares[0].tipo === 'gente') guardarVisual(x); }} fechar={() => setTrocando(null)} />
      )}
    </main>
  );
}

function Partida({ inicial, outra }) {
  const ir = useNavigate();
  const [ritmo, setRitmo] = useState(1);
  const [pausa, setPausa] = useState(false);
  const [filmes] = useState({}); // os vídeos que cada pessoa já viu nesta partida
  const { s, eu, agir, cortina, abrir, novas } = useLocal(inicial, ritmo, pausa);
  const [capitulo] = useState(capituloEmJogo);
  const venceu = Boolean(s.fim?.vencedores.includes(eu));
  useEffect(() => { if (venceu && capitulo != null) concluir(capitulo); }, [venceu, capitulo]);
  if (cortina) {
    return (
      <Janela titulo={`Passe o aparelho para ${jogador(s, eu).nome}`}><p>As cartas aparecem quando você tocar no botão.</p>
        <button type="button" className="forte" onClick={abrir}>Sou {jogador(s, eu).nome}</button></Janela>
    );
  }
  return (
    <Mesa key={eu} s={s} eu={eu} agir={agir} guardada ritmo={ritmo} aoEsperar={setPausa} filmes={filmes} aoSair={() => ir(capitulo != null ? '/campanha' : '/')}
      fimExtra={<><NovasConquistas lista={novas} /><div className="botoes"><Link className="botao" to="/replay">Ver replay</Link><button type="button" className="forte" onClick={() => outra(revancheLocal())}>Revanche</button></div></>}
      rodape={<label className="marcar pequeno"><input type="checkbox" checked={ritmo < 1} onChange={(e) => setRitmo(e.target.checked ? 0.35 : 1)} /> Acelerar a vez da IA</label>} />
  );
}

export function Local() {
  const [{ inicial, n }, setMesa] = useState(() => ({ inicial: partidaSalva(), n: 0 }));
  if (!inicial) return <Navigate to="/nova" replace />;
  return <Partida key={n} inicial={inicial} outra={(nova) => setMesa({ inicial: nova, n: n + 1 })} />;
}
