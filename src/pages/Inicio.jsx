import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAcao } from '../core/amigos.jsx';
import { lembrado } from '../core/aparelho.js';
import { useAvisos } from '../core/avisos.jsx';
import { useConta } from '../core/conta.jsx';
import { TESOUROS } from '../engine/data.js';
import { jogarJa, partidaSalva } from '../game/local.js';
import { CartaMar, Figura, Ilha, Logotipo, Praia, Rumos } from '../game/capa.jsx';
import { CartaTesouro } from '../game/cartas.jsx';
import { Icone, Rosa, Traco } from '../game/pecas.jsx';
import { querCalma } from '../game/som.js';

const Abertura = lazy(() => import('../game/Abertura.jsx'));
const VISTA = 'mare:abertura';
/** A abertura passa sozinha uma vez por visita; quem pediu menos movimento só vê se tocar em "Ver a abertura". */
const primeiraVez = () => { try { return !sessionStorage.getItem(VISTA) && !querCalma(); } catch { return false; } };

/** Para quem tem conta: o que espera por você e a entrada rápida. Visitante não vê nada disto. */
function Porto() {
  const { fb, perfil, config, convidado } = useConta();
  const { vezes, avisos } = useAvisos();
  const { ocupado, erro, fazer } = useAcao();
  const ir = useNavigate();
  if (!perfil) return null;
  const pendentes = [...vezes, ...avisos].slice(0, 4);
  return (
    <section className="porto pagina">
      <h2>{pendentes.length ? `${perfil.nome}, estão esperando você` : `Bom vento, ${perfil.nome}`}</h2>
      {pendentes.length > 0 && <ul className="salas">{pendentes.map((x) => <li key={x.id}><div>{x.texto}</div><Link className="botao" to={x.url}>{x.id.startsWith('vez-') ? 'Jogar' : 'Abrir'}</Link></li>)}</ul>}
      {erro && <p className="aviso" role="alert">{erro}</p>}
      <div className="fileira">
        {!convidado && <button type="button" disabled={ocupado || config.manutencao} onClick={() => fazer(() => fb.partida({ op: 'rapida' })).then((r) => r && ir(`/sala/${r.id}`))}>Partida rápida online</button>}
        <Link className="botao" to="/salas">Salas e convites</Link>
        <Link className="botao" to="/perfil">Minhas partidas</Link>
      </div>
      {config.manutencao && <p className="nota">As salas online estão em manutenção. Contra a IA está tudo funcionando.</p>}
    </section>
  );
}

/** Um caminho até os 10: cada casa da régua é um ponto e mostra de onde ele vem. */
const CAMINHO = ['navio', 'navio', 'navio', 'ilha', 'ilha', 'ilha', 'ilha', 'saque', 'saque', 'saque'];
const PASSOS = [
  ['navio', 'Navegue', 'O dado diz quantas casas sua frota anda. Cada navio no mar vale 1 ponto.'],
  ['ilha', 'Conquiste ilhas', 'Cada ilha com a sua bandeira vale 1 ponto e rende uma carta por turno.'],
  ['canhao', 'Arme e ataque', 'Gaste as cartas em canhões, mastros e navios. Afundar um rival também pontua.'],
  ['saque', 'Enterre ouro', 'Com 5 de ouro, você ganha um Ponto de Saque que ninguém tira de você.'],
];
const MAIS = [
  ['/tutorial', 'Tutorial', 'Uma lição por vez', 'luneta'],
  ['/torneios', 'Torneios', 'De 3 a 32 capitães', 'sabres'],
  ['/ranking', 'Temporada do mês', 'Os três primeiros ganham a Coroa', 'coroa'],
  ['/conquistas', 'Conquistas', 'Velas e bandeiras novas', 'medalha'],
];

/** Modos de jogo. Cada destino tem cor e cena próprias; o cartão inteiro é o link. */
const DESTINOS = [
  ['/nova', 'ia', 'Contra a IA', 'De 1 a 5 rivais, em três níveis. Sem conta.', <><Figura n={7} /><Figura n={12} /><Figura n={13} /></>],
  ['/campanha', 'viagem', 'Campanha', 'Oito capítulos, do gelo ao vulcão.', <><Ilha mapa="classico" /><Ilha mapa="gelo" /><Ilha mapa="vulcao" /><svg className="derrota" viewBox="0 0 300 150" preserveAspectRatio="none" aria-hidden="true"><path d="M50 105C90 30 110 40 150 62S210 140 250 70" /></svg></>],
  ['/salas', 'online', 'Online', 'Abra uma sala e mande o código.', <Figura n={5} />],
  ['/nova?turma=1', 'turma', 'Com a turma', 'No mesmo aparelho, um por vez.', <><Figura n={9} /><Figura n={11} /></>],
  ['/imprimir', 'papel', 'Na mesa', 'Imprima o tabuleiro em A4.', <><Icone nome="carta" t={84} /><Icone nome="navio" t={84} /></>],
  ['/editor', 'pena', 'Seu próprio mar', 'Desenhe um mapa, casa por casa.', <CartaMar tema="arquipelago" />],
];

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

export default function Inicio() {
  const ir = useNavigate();
  const { perfil } = useConta();
  const salva = partidaSalva();
  const novato = !salva && !lembrado('tutorial') && !lembrado('config') && !perfil?.disputadas;
  const [abertura, setAbertura] = useState(primeiraVez);
  const fechar = () => { try { sessionStorage.setItem(VISTA, '1'); } catch { /* sem armazenamento */ } setAbertura(false); };
  const ja = () => { jogarJa(perfil); ir('/partida'); };
  return (
    <main className="inicio">
      {abertura && <Suspense fallback={null}><Abertura aoFim={fechar} /></Suspense>}
      <Porto />
      <section className="frontispicio">
        <Rumos />
        <div className="tripulacao" aria-hidden="true">
          <Rosa t={600} fundo="#0b2a36" />
          <Figura n={12} /><Figura n={6} /><Figura n={5} /><Figura n={15} /><Figura n={13} />
        </div>
        <Praia />
        <div className="chamada">
          <Logotipo />
          <h1>O mar é de quem chegar a 10 pontos primeiro</h1>
          <p>Estratégia pirata para 2 a 6 capitães. De graça, contra a IA, online ou na mesa.</p>
          <div className="botoes">
            {salva ? <Link to="/partida" className="botao forte">Continuar partida</Link> : novato ? <Link to="/tutorial" className="botao forte">Aprender jogando</Link> : <button type="button" className="forte" onClick={ja}>Jogar já</button>}
            {novato ? <button type="button" onClick={ja}>Já sei jogar</button> : <Link to="/salas" className="botao">Jogar online</Link>}
          </div>
        </div>
      </section>
      <div className="friso" aria-hidden="true" />
      <section className="pagina">
        <h2>Escolha seu rumo</h2>
        <ul className="rumo">{DESTINOS.map(([to, tipo, nome, texto, cena]) => (
          <li key={to} className={tipo}><Link to={to}><span className="quadrinho" aria-hidden="true">{cena}</span><span className="rumo-nome"><b>{nome}</b><small>{texto}</small></span></Link></li>
        ))}</ul>
      </section>
      <section className="pagina ganha">
        <h2>Como se ganha</h2>
        <p>Cada navio, cada ilha e cada Ponto de Saque vale 1. Este é um caminho até os 10:</p>
        <ol className="dez" aria-label="3 navios, 4 ilhas e 3 Pontos de Saque somam 10 pontos">{CAMINHO.map((x, i) => <li key={i} className={x} aria-hidden="true"><Icone nome={x} t={44} /><b>{i + 1}</b></li>)}</ol>
        <ol className="passos">{PASSOS.map(([icone, nome, texto]) => <li key={nome}><Icone nome={icone} t={64} /><div><h3>{nome}</h3><p>{texto}</p></div></li>)}</ol>
        <Link className="botao" to="/regras">Ler as regras completas</Link>
      </section>
      <Vitrine />
      <nav className="pagina destinos" aria-label="Para continuar navegando">
        <ul>{MAIS.map(([to, nome, texto, icone]) => <li key={to}><Link to={to}><Traco nome={icone} /><span>{nome}</span><small>{texto}</small></Link></li>)}</ul>
      </nav>
      <footer className="rodape"><Link to="/regras">Regras</Link><Link to="/ajustes">Ajustes</Link><Link to="/privacidade">Privacidade</Link><button type="button" className="limpo link" onClick={() => setAbertura(true)}>Ver a abertura</button></footer>
    </main>
  );
}
