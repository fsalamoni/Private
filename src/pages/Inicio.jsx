import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAcao } from '../core/amigos.jsx';
import { lembrado } from '../core/aparelho.js';
import { useAvisos } from '../core/avisos.jsx';
import { useConta } from '../core/conta.jsx';
import { jogarJa, partidaSalva } from '../game/local.js';
import { Icone } from '../game/pecas.jsx';
import { querCalma } from '../game/som.js';

const Abertura = lazy(() => import('../game/Abertura.jsx'));
const VISTA = 'mare:abertura';
/** A abertura passa sozinha uma vez por visita; quem pediu menos movimento só vê se tocar em "Ver a abertura". */
const primeiraVez = () => { try { return !sessionStorage.getItem(VISTA) && !querCalma(); } catch { return false; } };

/** Para quem tem conta: o que espera por você e a entrada rápida. Visitante não vê nada disto. */
function Porto() {
  const { fb, perfil, config } = useConta();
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
        <button type="button" className="forte" disabled={ocupado || config.manutencao} onClick={() => fazer(() => fb.partida({ op: 'rapida' })).then((r) => r && ir(`/sala/${r.id}`))}>Partida rápida online</button>
        <Link className="botao" to="/salas">Salas e convites</Link>
        <Link className="botao" to="/perfil">Minhas partidas</Link>
      </div>
      {config.manutencao && <p className="nota">As salas online estão em manutenção. Contra a IA está tudo funcionando.</p>}
    </section>
  );
}

const PASSOS = [
  ['navio', 'Navegue', 'O dado diz quantas casas sua frota anda. Desvie da Tempestade.'],
  ['ilha', 'Conquiste ilhas', 'Cada ilha com a sua bandeira vale 1 ponto e rende uma carta por turno.'],
  ['canhao', 'Arme e ataque', 'Gaste as cartas em canhões, mastros e navios. Afundar um rival também pontua.'],
  ['saque', 'Enterre ouro', 'Com 5 de ouro, você ganha um ponto que ninguém tira de você.'],
];
const MAIS = [
  ['/tutorial', 'Tutorial', 'Uma lição por vez, em uma partida de verdade.'],
  ['/torneios', 'Torneios', 'Mata-mata de 3 a 32 capitães.'],
  ['/ranking', 'Temporada do mês', 'Os três primeiros ganham a bandeira Coroa.'],
  ['/conquistas', 'Conquistas', 'Cada feito libera velas e bandeiras.'],
];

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
      <section className="capa" style={{ '--foto': `url(${import.meta.env.BASE_URL}mapa.jpg)` }}>
        <div>
          <h1>O mar é de quem chegar a 10 pontos primeiro</h1>
          <p>Estratégia pirata para 2 a 6 capitães. Jogue de graça contra a IA, online ou na mesa, com o tabuleiro impresso.</p>
          <div className="botoes">
            {salva ? <Link to="/partida" className="botao forte">Continuar partida</Link> : novato ? <Link to="/tutorial" className="botao forte">Aprender jogando</Link> : <button type="button" className="forte" onClick={ja}>Jogar já</button>}
            {novato && <button type="button" onClick={ja}>Já sei jogar</button>}
            <Link to="/salas" className="botao">Jogar online</Link>
          </div>
        </div>
      </section>
      <section className="modos pagina">
        <article><h2>Contra a IA</h2><p>De 1 a 5 rivais do computador, em três níveis. Não precisa de conta.</p><Link to="/nova">Montar partida</Link></article>
        <article><h2>Campanha</h2><p>Oito capítulos contra a IA, com mares de gelo, vulcão e névoa, capitães com poderes e missões secretas.</p><Link to="/campanha">Seguir a rota</Link></article>
        <article><h2>Com a turma, no mesmo aparelho</h2><p>Cada um joga na sua vez e passa o celular. As cartas ficam escondidas na troca.</p><Link to="/nova?turma=1">Reunir a turma</Link></article>
        <article><h2>Online</h2><p>Abra uma sala, mande o código e complete os lugares vazios com IA.</p><Link to="/salas">Ver salas</Link></article>
        <article><h2>No tabuleiro de verdade</h2><p>Imprima placas, cartas, navios e roletas em papel A4.</p><Link to="/imprimir">Imprimir o jogo</Link></article>
        <article><h2>No seu próprio mar</h2><p>Desenhe um mapa casa por casa e jogue nele contra a IA ou online.</p><Link to="/editor">Abrir o editor</Link></article>
      </section>
      <section className="pagina como">
        <h2>Como se ganha</h2>
        <ol>{PASSOS.map(([icone, nome, texto]) => <li key={nome}><Icone nome={icone} t={44} /><div><h3>{nome}</h3><p>{texto}</p></div></li>)}</ol>
        <Link to="/regras">Ler as regras completas</Link>
      </section>
      <section className="pagina">
        <h2>Para continuar navegando</h2>
        <ul className="salas explorar">{MAIS.map(([to, nome, texto]) => <li key={to}><div><b><Link to={to}>{nome}</Link></b><small>{texto}</small></div></li>)}</ul>
      </section>
      <footer className="rodape"><Link to="/regras">Regras</Link><Link to="/ajustes">Ajustes</Link><Link to="/privacidade">Privacidade</Link><button type="button" className="limpo link" onClick={() => setAbertura(true)}>Ver a abertura</button></footer>
    </main>
  );
}
