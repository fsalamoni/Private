import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAcao } from '../core/amigos.jsx';
import { lembrado } from '../core/aparelho.js';
import { useAvisos } from '../core/avisos.jsx';
import { useConta } from '../core/conta.jsx';
import { jogarJa, partidaSalva } from '../game/local.js';
import { Traco } from '../game/pecas.jsx';
import { querCalma } from '../game/som.js';
import Apresentacao, { Capa, Destinos } from './Apresentacao.jsx';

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

const MAIS = [
  ['/tutorial', 'Tutorial', 'Uma lição por vez', 'luneta'],
  ['/torneios', 'Torneios', 'De 3 a 32 capitães', 'sabres'],
  ['/ranking', 'Temporada do mês', 'Os três primeiros ganham a Coroa', 'coroa'],
  ['/conquistas', 'Conquistas', 'Velas e bandeiras novas', 'medalha'],
];

export default function Inicio() {
  const ir = useNavigate();
  const { perfil, pessoa } = useConta();
  const salva = partidaSalva();
  const novato = !salva && !lembrado('tutorial') && !lembrado('config') && !perfil?.disputadas;
  const [abertura, setAbertura] = useState(primeiraVez);
  const fechar = () => { try { sessionStorage.setItem(VISTA, '1'); } catch { /* sem armazenamento */ } setAbertura(false); };
  const ja = () => { jogarJa(perfil); ir('/partida'); };
  const filme = abertura && <Suspense fallback={null}><Abertura aoFim={fechar} /></Suspense>;
  // quem nunca jogou aqui nem tem conta vê a apresentação; os outros caem direto no próprio início
  if (novato && !pessoa && !lembrado('dono')) return <>{filme}<Apresentacao verAbertura={() => setAbertura(true)} /></>;
  return (
    <main className="inicio">
      {filme}
      <Porto />
      <Capa titulo="O mar é de quem chegar a 10 pontos primeiro" texto="Estratégia pirata para 2 a 6 capitães. De graça, contra a IA, online ou na mesa.">
        <div className="botoes">
          {salva ? <Link to="/partida" className="botao forte">Continuar partida</Link> : novato ? <Link to="/tutorial" className="botao forte">Aprender jogando</Link> : <button type="button" className="forte" onClick={ja}>Jogar já</button>}
          {novato ? <button type="button" onClick={ja}>Já sei jogar</button> : <Link to="/salas" className="botao">Jogar online</Link>}
        </div>
      </Capa>
      <Destinos titulo="Escolha seu rumo" />
      <nav className="pagina destinos" aria-label="Para continuar navegando">
        <ul>{MAIS.map(([to, nome, texto, icone]) => <li key={to}><Link to={to}><Traco nome={icone} /><span>{nome}</span><small>{texto}</small></Link></li>)}</ul>
      </nav>
      <footer className="rodape"><Link to="/conheca">Conheça o jogo</Link><Link to="/regras">Regras</Link><Link to="/ajustes">Ajustes</Link><Link to="/privacidade">Privacidade</Link><button type="button" className="limpo link" onClick={() => setAbertura(true)}>Ver a abertura</button></footer>
    </main>
  );
}
