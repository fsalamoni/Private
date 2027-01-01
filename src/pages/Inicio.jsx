import { Link } from 'react-router-dom';
import { partidaSalva } from '../game/local.js';

export default function Inicio() {
  const salva = partidaSalva();
  return (
    <main>
      <section className="capa" style={{ '--foto': `url(${import.meta.env.BASE_URL}mapa.jpg)` }}>
        <div>
          <h1>O mar é de quem chegar a 10 pontos primeiro</h1>
          <p>Conquiste ilhas, afunde rivais, enterre ouro e fuja da Tempestade. De 2 a 6 capitães.</p>
          <div className="botoes">
            {salva && <Link to="/partida" className="botao forte">Continuar partida</Link>}
            <Link to="/nova" className={salva ? 'botao' : 'botao forte'}>Jogar contra a IA</Link>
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
        <article><h2>Seu próprio mar</h2><p>Desenhe um mapa casa por casa, jogue nele contra a IA ou online e mande o código para a turma.</p><Link to="/editor">Abrir o editor</Link></article>
      </section>
      <footer className="rodape"><Link to="/regras">Regras</Link><Link to="/privacidade">Privacidade</Link></footer>
    </main>
  );
}
