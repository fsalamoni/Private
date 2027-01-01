import { CUSTOS, MODOS } from '../engine/data.js';
import { CAPITAES, EVENTOS, MAPAS, MAX_MISSOES, MISSOES, TAMANHOS } from '../engine/extras.js';
import { chance } from '../engine/engine.js';
import { Custo } from '../game/pecas.jsx';

const LINHAS = [
  ['Navio', CUSTOS.navio, '3 por frota', 'Entra com 3 vidas em um porto livre seu ou ao lado de outro navio seu. Vale 1 ponto.'],
  ['Mastro', CUSTOS.mastro, '2 por navio', '1 casa a mais por turno, só para aquele navio.'],
  ['Canhão', CUSTOS.canhao, '2 por navio', 'Soma 1 no dado, no ataque e na defesa.'],
  ['Vida', CUSTOS.vida, '3 por navio', 'Recupera 1 vida perdida.'],
  ['Enterrar tesouro', CUSTOS.enterrar, 'sem limite', 'Vira 1 Carta de Ponto de Saque, que ninguém tira de você.'],
];
const CHANCES = [['2 a mais', 2, 0], ['1 a mais', 1, 0], ['Iguais', 0, 0], ['1 a menos', 0, 1], ['2 a menos', 0, 2], ['3 a menos', 0, 3]];

export default function Regras({ embutida }) {
  const Fora = embutida ? 'div' : 'main';
  return (
    <Fora className={embutida ? 'regras' : 'pagina regras'}>
      {!embutida && <h1>Regras</h1>}
      <p className="abre">Vence na hora quem somar {MODOS.livre.meta} Pontos de Saque. Cada navio no mar vale 1, cada ilha com sua bandeira vale 1 e cada Carta de Ponto de Saque vale 1. Navios afundam e ilhas trocam de dono, mas as cartas são suas para sempre.</p>

      <h2>Começo</h2>
      <p>Todos rolam um dado. O maior resultado escolhe primeiro uma ilha de 1 caveira, e a escolha segue no sentido anti-horário. Você começa com a ilha, um navio no porto e 3 cartas. Quem escolheu por último joga primeiro, e a partida segue no sentido horário.</p>

      <h2>Seu turno</h2>
      <ol>
        <li><b>Coleta.</b> Cada ilha sua rende 1 carta do baralho fechado. É automática.</li>
        <li><b>Construção antes do dado.</b> Navio ou mastro comprado agora já anda neste turno.</li>
        <li><b>Dado de navegação.</b> O número é dividido entre todos os seus navios. Se sair 1, a Tempestade muda de lugar antes de você mover.</li>
        <li><b>Ações livres.</b> Navegue, ataque, cave, negocie e construa na ordem que quiser.</li>
        <li><b>Fim.</b> Você encerra, ou o turno acaba se seu último navio afundar ou uma carta mandar.</li>
      </ol>
      <p>Navios andam para cima, para baixo e para os lados, nunca na diagonal. Não passam por ilhas, barreiras nem outros navios.</p>

      <h2>Construção</h2>
      <div className="rolagem"><table><thead><tr><th>Item</th><th>Custo</th><th>Limite</th><th>Efeito</th></tr></thead>
        <tbody>{LINHAS.map(([n, c, l, t]) => <tr key={n}><th scope="row">{n}</th><td><Custo c={c} /></td><td>{l}</td><td>{t}</td></tr>)}</tbody></table></div>

      <h2>Combate</h2>
      <p>Cada lado rola um dado e soma os canhões. Ilhas somam as caveiras. <b>Empate é do atacante.</b> Quem perde fica com 1 vida a menos, e quem afunda um navio ganha 1 Carta de Ponto de Saque, mesmo defendendo. Um navio não ataca o mesmo alvo duas vezes no turno, mas outro navio seu pode.</p>
      <p>Para atacar um navio, fique em uma casa vizinha. Para atacar uma ilha, entre no porto dela, marcado com a âncora.</p>
      <ul className="barras">{CHANCES.map(([t, a, d]) => { const p = chance(a, d) * 100; return <li key={t}><span>{t}</span><i style={{ width: `${p * 0.6}%` }} /><b>{p.toFixed(1).replace('.', ',')}%</b></li>; })}</ul>
      <p className="nota">Chance de o atacante vencer, conforme a diferença entre os bônus.</p>

      <h2>Negociação</h2>
      <p>Você negocia no seu turno, com quem estiver ao alcance: navios vizinhos, você no porto dele, ele no seu porto, ou um dos dois em uma Ilha Mercante. Na Ilha Mercante você também troca 2 cartas quaisquer por 1 à sua escolha.</p>
      <p>Aceitar uma troca, ceder a uma ameaça ou aceitar um suborno cria um tratado: até o fim do turno, o jogador da vez não pode prejudicar o outro.</p>

      <h2>Tesouros</h2>
      <p>Entre na casa do X e cave. Se o X estiver em terra, basta parar ao lado. A carta vale na hora e pode ser boa ou ruim. Depois o X muda de lugar. Cavar é opcional.</p>

      <h2>Tempestade</h2>
      <p>Cobre 9 casas. Entrar ou sair custa 2 cartas quaisquer; andar dentro dela é de graça. Nada acontece através da borda: nem ataque, nem troca, nem coleta de X. Porto coberto não comercia, e ilha com todos os portos cobertos não rende carta.</p>

      <h2>Sem navios</h2>
      <p>Ninguém é eliminado. No seu turno, role dois dados: se der dupla, ganha um navio de graça. Se não der, compre um pagando o custo normal, 5 Ouro, 1 Carta de Ponto de Saque ou abrindo mão de uma ilha. Sem ilha e sem Carta de Ponto, você ainda recebe 1 recurso à escolha.</p>

      <h2>Outros modos</h2>
      <ul>
        <li><b>Duelo (2 jogadores).</b> Mapa de 4 placas, sem Ilhas Mercantes, com 2 X.</li>
        <li><b>Equipes.</b> Os pontos dos aliados se somam: {MODOS['2x2'].meta} em 2 contra 2 e 3 contra 3, {MODOS['2x2x2'].meta} em três duplas. Aliados trocam uma vez por turno, com ganho de no máximo 1 carta, e podem ceder ilhas. O tratado vale para a equipe inteira.</li>
        <li><b>Por tempo.</b> Quando o relógio zera, vence quem tem mais pontos.</li>
      </ul>

      <h2>Variedades</h2>
      <p>São opcionais e você liga ao montar a partida ou a sala. Sem elas, vale só o que está acima.</p>
      <h3>Mapas</h3>
      <ul>{Object.values(MAPAS).filter((m) => m.regra).map((m) => <li key={m.nome}><b>{m.nome}.</b> {m.regra}</li>)}</ul>
      <p>No tabuleiro impresso, marque as casas de gelo com moedas. A Névoa só existe no jogo digital. No editor você desenha o próprio mapa e escolhe qual dessas regras ele usa.</p>
      <h3>Tamanho do mar</h3>
      <p>Ao montar a partida você escolhe o tamanho do mapa. Sem escolher, vale o do manual: pequeno no duelo e médio nos demais. Mapa maior tem mais ilhas e mais X de tesouro, então a tela sugere mais pontos para vencer.</p>
      <ul>{Object.values(TAMANHOS).map((t) => <li key={t.nome}><b>{t.nome}.</b> {t.placas[0] * 6} × {t.placas[1] * 6} casas, para {t.capitaes[0]} a {t.capitaes[1]} capitães, com {t.xs} X de tesouro.</li>)}</ul>
      <h3>Capitães</h3>
      <p>Cada jogador escolhe um capitão ou recebe um sorteado. O poder vale a partida inteira.</p>
      <ul>{Object.values(CAPITAES).map((c) => <li key={c.nome}><b>{c.nome}, {c.titulo}.</b> {c.poder}</li>)}</ul>
      <h3>Eventos no mar</h3>
      <p>A partir da segunda rodada, cada rodada começa com um evento sorteado, que vale para todos.</p>
      <ul>{Object.values(EVENTOS).map((e) => <li key={e.titulo}><b>{e.titulo}.</b> {e.efeito}</li>)}</ul>
      <h3>Missões secretas</h3>
      <p>Cada capitão recebe uma missão que só ele vê. Quem cumpre ganha 1 Carta de Ponto de Saque e recebe outra missão, até {MAX_MISSOES} por partida. Feitos contam a partir do momento em que a missão chega.</p>
      <ul>{Object.values(MISSOES).map((m) => <li key={m.titulo}><b>{m.titulo}.</b> {m.texto}</li>)}</ul>
    </Fora>
  );
}
