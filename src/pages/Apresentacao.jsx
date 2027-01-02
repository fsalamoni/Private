/** Página de entrada de quem chega de fora: o que é o jogo, uma partida de verdade, como se joga e a escolha do capitão. */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { feitosLocais, guardarVisual, rostoLocal, visualLocal } from '../core/aparelho.js';
import { useConta } from '../core/conta.jsx';
import { TESOUROS } from '../engine/data.js';
import { JanelaAparencia, Retrato } from '../game/aparencia.jsx';
import { CartaMar, Figura, Ilha, Logotipo, Praia, Rumos } from '../game/capa.jsx';
import { CartaTesouro } from '../game/cartas.jsx';
import { jogarJa } from '../game/local.js';
import { NAVIOS } from '../game/navios.js';
import { Icone, NOME_ROSTO, Rosa } from '../game/pecas.jsx';
import { useAjustes, querCalma } from '../game/som.js';

const Giro3D = lazy(() => import('../game/Giro3D.jsx'));
const arte = (nome) => `${globalThis.VIDEOS ? '' : '/'}entrada/${nome}`; // a demonstração leva a pasta ao lado dela

/** A capa, com a tripulação na praia. `children` são os botões. */
export function Capa({ titulo, texto, children }) {
  return (
    <>
      <section className="frontispicio">
        <Rumos />
        <div className="tripulacao" aria-hidden="true">
          <Rosa t={600} fundo="#0b2a36" />
          <Figura n={12} /><Figura n={6} /><Figura n={5} /><Figura n={15} /><Figura n={13} />
        </div>
        <Praia />
        <div className="chamada"><Logotipo /><h1>{titulo}</h1><p>{texto}</p>{children}</div>
      </section>
      <div className="friso" aria-hidden="true" />
    </>
  );
}

/** Modos de jogo. Cada destino tem cor e cena próprias; o cartão inteiro é o link. */
const DESTINOS = [
  ['/nova', 'ia', 'Contra a IA', 'De 1 a 5 rivais, em três níveis. Sem conta.', <><Figura n={7} /><Figura n={12} /><Figura n={13} /></>],
  ['/campanha', 'viagem', 'Campanha', 'Oito capítulos, do gelo ao vulcão.', <><Ilha mapa="classico" /><Ilha mapa="gelo" /><Ilha mapa="vulcao" /><svg className="derrota" viewBox="0 0 300 150" preserveAspectRatio="none" aria-hidden="true"><path d="M50 105C90 30 110 40 150 62S210 140 250 70" /></svg></>],
  ['/salas', 'online', 'Online', 'Abra uma sala e mande o código.', <Figura n={5} />],
  ['/nova?turma=1', 'turma', 'Com a turma', 'No mesmo aparelho, um por vez.', <><Figura n={9} /><Figura n={11} /></>],
  ['/imprimir', 'papel', 'Na mesa', 'Imprima o tabuleiro em A4.', <><Icone nome="carta" t={84} /><Icone nome="navio" t={84} /></>],
  ['/editor', 'pena', 'Seu próprio mar', 'Desenhe um mapa, casa por casa.', <CartaMar tema="arquipelago" />],
];
export const Destinos = ({ titulo }) => (
  <section className="pagina">
    <h2>{titulo}</h2>
    <ul className="rumo">{DESTINOS.map(([to, tipo, nome, texto, cena]) => (
      <li key={to} className={tipo}><Link to={to}><span className="quadrinho" aria-hidden="true">{cena}</span><span className="rumo-nome"><b>{nome}</b><small>{texto}</small></span></Link></li>
    ))}</ul>
  </section>
);

/** Quinze segundos de uma partida gravada. Toca sozinho, sem som, quando aparece; quem pediu menos movimento toca se quiser. */
function Filme() {
  const ref = useRef(null);
  const { videos } = useAjustes();
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    if (!videos || querCalma() || !ref.current) return undefined;
    const vigia = new IntersectionObserver(([e]) => { if (e.isIntersecting) { ref.current?.play().catch(() => {}); vigia.disconnect(); } }, { threshold: 0.4 });
    vigia.observe(ref.current);
    return () => vigia.disconnect();
  }, [videos]);
  return (
    <section className="pagina filme-partida">
      <div>
        <h2>Uma partida de verdade</h2>
        <p>Bento navega até a ilha de Rosa, joga o dado, soma os canhões e toma a bandeira. Rosa volta para buscar o que é dela.</p>
        <p>São quatro capitães no mesmo mar, cada um na sua vez. Ninguém sabe o que há debaixo do X até cavar.</p>
      </div>
      {falhou ? <img src={arte('partida.webp')} alt="Mapa da partida, com ilhas, navios e uma batalha de dados" />
        : <video ref={ref} src={arte('partida.mp4')} poster={arte('partida.webp')} width="864" height="654" muted loop playsInline controls preload="none" aria-label="Gravação de uma partida, sem som" onError={() => setFalhou(true)} />}
    </section>
  );
}

const COMO = [
  ['navegar', 'Navegue', 'O dado diz quantas casas a sua frota anda. Cada navio no mar vale 1 ponto.', 'Dado com o número 4 ao lado de um navio e de ilhas'],
  ['atacar', 'Ataque', 'Cada lado joga um dado. Quem ataca soma seus canhões, e a ilha soma suas caveiras.', 'Placar de uma batalha: ataque 3, defesa 1, o ataque venceu'],
  ['conquistar', 'Conquiste', 'Cada ilha com a sua bandeira vale 1 ponto e rende cartas para comprar mais navios e canhões.', 'Ilha com duas bandeiras amarelas e um forte'],
];
/** Um caminho até os 10: cada casa da régua é um ponto e mostra de onde ele vem. */
const CAMINHO = ['navio', 'navio', 'navio', 'ilha', 'ilha', 'ilha', 'ilha', 'saque', 'saque', 'saque'];
const Como = () => (
  <section className="pagina ganha">
    <h2>Como se joga</h2>
    <ol className="como">{COMO.map(([foto, nome, texto, alt]) => <li key={foto}><img src={arte(`${foto}.webp`)} alt={alt} width="720" height="540" loading="lazy" /><h3>{nome}</h3><p>{texto}</p></li>)}</ol>
    <p>Com 5 de ouro você também enterra um Ponto de Saque, que ninguém tira de você. Este é um caminho até os 10:</p>
    <ol className="dez" aria-label="3 navios, 4 ilhas e 3 Pontos de Saque somam 10 pontos">{CAMINHO.map((x, i) => <li key={i} className={x} aria-hidden="true"><Icone nome={x} t={44} /><b>{i + 1}</b></li>)}</ol>
    <div className="fileira"><Link className="botao" to="/tutorial">Aprender jogando</Link><Link className="botao" to="/regras">Ler as regras</Link></div>
  </section>
);

/** O capitão e o navio de quem chega, em 3D. A escolha fica no aparelho e já vale na primeira partida. */
function Tripulacao({ jogar }) {
  const { tresD } = useAjustes();
  const [eu, setEu] = useState(() => ({ avatar: rostoLocal(), visual: { ...visualLocal(), casco: visualLocal().casco ?? 0 } }));
  const [perto, setPerto] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!tresD) return undefined;
    const vigia = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setPerto(true); vigia.disconnect(); } }, { rootMargin: '200px' });
    vigia.observe(ref.current);
    return () => vigia.disconnect();
  }, [tresD]);
  return (
    <section className="convoca">
      <div className="pagina">
        <div className={`giro${pronto ? ' pronto' : ''}`} ref={ref}>
          <Retrato avatar={eu.avatar} visual={eu.visual} />
          {perto && <Suspense fallback={null}><Giro3D avatar={eu.avatar} casco={eu.visual.casco ?? 0} aoPronto={() => setPronto(true)} /></Suspense>}
        </div>
        <div>
          <h2>Quem vai comandar?</h2>
          <p>São 16 capitães e oito navios, todos de graça. Você está com <b>{NOME_ROSTO[eu.avatar]}</b> no navio <b>{NAVIOS[eu.visual.casco ?? 0].nome}</b>.</p>
          <div className="fileira">
            <button type="button" className="forte" onClick={jogar}>Jogar com este capitão</button>
            <button type="button" onClick={() => setTrocando(true)}>Trocar capitão e navio</button>
          </div>
        </div>
      </div>
      {trocando && <JanelaAparencia {...eu} feitos={feitosLocais()} fechar={() => setTrocando(false)} salvar={(v) => { guardarVisual(v); setEu(v); }} />}
    </section>
  );
}

const sortear = (fora = []) => TESOUROS.filter((t) => !fora.includes(t)).sort(() => Math.random() - 0.5).slice(0, 5);
/** Cinco cartas viradas para baixo: tocar vira a carta de verdade, com a mesma arte da partida. */
function Vitrine() {
  const [mao, setMao] = useState(() => sortear());
  const [viradas, setViradas] = useState(() => [mao[2].id]); // a do meio já vem virada e mostra o que as outras escondem
  return (
    <section className="vitrine">
      <div className="pagina">
        <div className="vitrine-texto">
          <h2>O que há debaixo do X?</h2>
          <p>São 20 tesouros diferentes: uns enchem o porão, outros afundam o humor da tripulação. Toque em uma carta para cavar.</p>
          <button type="button" onClick={() => { setMao(sortear(mao)); setViradas([]); }}>Embaralhar e dar outras cinco</button>
        </div>
        <ul>{mao.map((c, i) => {
          const aberta = viradas.includes(c.id);
          return (
            <li key={c.id}><button type="button" className="limpo" aria-label={aberta ? `${c.titulo}. ${c.efeito}` : `Virar a carta ${i + 1}`} onClick={() => setViradas([...viradas, c.id])}><CartaTesouro carta={c} aberta={aberta} /></button></li>
          );
        })}</ul>
      </div>
    </section>
  );
}

/** Serve ao visitante em "/" e a qualquer pessoa em "/conheca". `rodape` muda conforme a página. */
export default function Apresentacao({ verAbertura }) {
  const ir = useNavigate();
  const { perfil } = useConta();
  const jogar = () => { jogarJa(perfil); ir('/partida'); };
  return (
    <main className="inicio">
      <Capa titulo="O mar é de quem chegar a 10 pontos primeiro" texto="Jogo de estratégia pirata para 2 a 6 capitães. De graça, no navegador e sem cadastro.">
        <div className="botoes">
          <button type="button" className="forte" onClick={jogar}>Jogar agora</button>
          <Link to="/salas?abrir=1" className="botao">Chamar amigos</Link>
        </div>
      </Capa>
      <Filme />
      <Como />
      <Tripulacao jogar={jogar} />
      <Vitrine />
      <Destinos titulo="Escolha seu rumo" />
      <footer className="rodape"><Link to="/regras">Regras</Link><Link to="/ajustes">Ajustes</Link><Link to="/privacidade">Privacidade</Link>{verAbertura ? <button type="button" className="limpo link" onClick={verAbertura}>Ver a abertura</button> : <Link to="/">Início</Link>}</footer>
    </main>
  );
}
