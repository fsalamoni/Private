import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { lembrado } from '../core/aparelho.js';
import { partidaSalva } from '../game/local.js';

const Abertura = lazy(() => import('../game/Abertura.jsx'));
const VISTA = 'mare:abertura';
/** A abertura passa sozinha uma vez por visita; quem pediu menos movimento só vê se tocar em "Ver a abertura". */
const primeiraVez = () => { try { return !sessionStorage.getItem(VISTA) && !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

export default function Inicio() {
  const salva = partidaSalva();
  const novato = !salva && !lembrado('tutorial');
  const [abertura, setAbertura] = useState(primeiraVez);
  const fechar = () => { try { sessionStorage.setItem(VISTA, '1'); } catch { /* sem armazenamento */ } setAbertura(false); };
  return (
    <main>
      {abertura && <Suspense fallback={null}><Abertura aoFim={fechar} /></Suspense>}
      <section className="capa" style={{ '--foto': `url(${import.meta.env.BASE_URL}mapa.jpg)` }}>
        <div>
          <h1>O mar é de quem chegar a 10 pontos primeiro</h1>
          <p>Conquiste ilhas, afunde rivais, enterre ouro e fuja da Tempestade. De 2 a 6 capitães.</p>
          <div className="botoes">
            {salva && <Link to="/partida" className="botao forte">Continuar partida</Link>}
            {novato && <Link to="/tutorial" className="botao forte">Aprender jogando</Link>}
            <Link to="/nova" className={salva || novato ? 'botao' : 'botao forte'}>Jogar contra a IA</Link>
            <Link to="/salas" className="botao">Jogar online</Link>
          </div>
        </div>
      </section>
      <section className="modos pagina">
        <article><h2>Sozinho contra a IA</h2><p>Escolha de 1 a 5 capitães do computador, em três níveis. Não precisa de conta.</p><Link to="/nova">Montar partida</Link></article>
        <article><h2>Campanha</h2><p>Oito capítulos contra a IA, com mapas de gelo, vulcão e névoa, capitães com poderes e missões secretas.</p><Link to="/campanha">Seguir a rota</Link></article>
        <article><h2>Com a turma, no mesmo aparelho</h2><p>Cada um joga na sua vez e passa o celular. As cartas ficam escondidas na troca.</p><Link to="/nova?turma=1">Reunir a turma</Link></article>
        <article><h2>Online</h2><p>Abra uma sala, mande o código e complete os lugares vazios com IA.</p><Link to="/salas">Ver salas</Link></article>
        <article><h2>No tabuleiro de verdade</h2><p>Imprima placas, cartas, navios e roletas em papel A4 e jogue na mesa.</p><Link to="/imprimir">Imprimir o jogo</Link></article>
        <article><h2>Aprender jogando</h2><p>Uma partida curta, com uma lição por vez: navegar, cavar, atacar e enterrar ouro.</p><Link to="/tutorial">{novato ? 'Começar o tutorial' : 'Refazer o tutorial'}</Link></article>
        <article><h2>Seu próprio mar</h2><p>Desenhe um mapa casa por casa, jogue nele contra a IA ou online e mande o código para a turma.</p><Link to="/editor">Abrir o editor</Link></article>
        <article><h2>Torneios</h2><p>Mata-mata de 3 a 32 capitães, com chave, avisos e vela Dourada para quem vencer.</p><Link to="/torneios">Ver torneios</Link></article>
        <article><h2>Conquistas e visual</h2><p>Cada feito libera velas e bandeiras novas para o seu navio.</p><Link to="/conquistas">Montar meu navio</Link></article>
        <article><h2>Temporada do mês</h2><p>O ranking recomeça todo mês. Os três primeiros ganham a bandeira Coroa.</p><Link to="/ranking">Ver ranking</Link></article>
      </section>
      <footer className="rodape"><Link to="/regras">Regras</Link><Link to="/privacidade">Privacidade</Link><button type="button" className="limpo link" onClick={() => setAbertura(true)}>Ver a abertura</button></footer>
    </main>
  );
}
