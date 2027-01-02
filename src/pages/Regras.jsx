import { CARTAS_RECURSO, MODOS, TESOUROS } from '../engine/data.js';
import { CAPITAES, EVENTOS, MAPAS, MAX_MISSOES, MISSOES, TAMANHOS } from '../engine/extras.js';
import { FROTAS, MODOS_REGIAO, modoVitoria, PROCURADO, VITORIAS } from '../engine/modos.js';
import { chance, custosDe, ehManual, fraseEmpate, limitesDe, mudancas, OPCOES, porDados, textoCusto } from '../engine/regras.js';
import { useEffect, useRef, useState } from 'react';
import { CartaEvento, CartaMissao, CartaPonto, CartaRecurso, CartaTesouro } from '../game/cartas.jsx';
import { Custo, Dado, Icone, NOME_RECURSO, Regua, Traco } from '../game/pecas.jsx';
import { CartaCapitao, Simbolo } from '../game/visuais.jsx';
import { useConta } from '../core/conta.jsx';
import '../livro.css';

const vidas = (n) => `${n} ${n === 1 ? 'vida' : 'vidas'}`;
/** Tabela de construção com os preços e limites de `s` (a partida, ou as regras que valem agora). */
const linhasDe = (s, c = custosDe(s), l = limitesDe(s)) => [
  ['navio', 'Navio', c.navio, `${l.navios} por frota`, `Entra com ${vidas(l.vidas)} em um porto livre seu ou ao lado de outro navio seu. Vale 1 ponto.`],
  ['mastro', 'Mastro', c.mastro, `${l.mastros} por navio`, '1 casa a mais por turno, só para aquele navio.'],
  ['canhao', 'Canhão', c.canhao, `${l.canhoes} por navio`, !porDados(s) ? 'Soma 1 no dado, no ataque e na defesa.' : s.regras.dados === 'soma' ? 'Dá mais 1 dado, no ataque e na defesa.' : 'O navio rola 1 dado por canhão, no ataque e na defesa. O primeiro não muda nada.'],
  ['vida', 'Vida', c.vida, `${l.vidas} por navio`, 'Recupera 1 vida perdida.'],
  ['saque', 'Enterrar tesouro', c.enterrar, 'sem limite', 'Vira 1 Carta de Ponto de Saque, que ninguém tira de você.'],
];
/** Marca de onde vem a regra: do manual do jogo (com a página) ou criada para esta versão. */
const Manual = ({ p }) => <small className="origem">do manual{p ? `, pág. ${p}` : ''}</small>;
const Nosso = () => <small className="origem nosso">criado para o jogo</small>;
const Caveira = ({ t = 22 }) => <svg width={t} height={t} viewBox="0 0 24 24" aria-hidden="true"><Simbolo visual={{ bandeira: 'caveira' }} cor="currentColor" /></svg>;
/** Cada peça que se vê no mapa e o que ela vale. */
const pecasDe = (s) => [
  ['navio', 'Navio', `Vale 1 ponto no mar. Tem ${vidas(limitesDe(s).vidas)}.`], ['ilha', 'Ilha', 'Vale 1 ponto com a sua bandeira e rende 1 carta por turno.'], ['mastro', 'Mastro', 'Leva o navio 1 casa mais longe.'],
  ['canhao', 'Canhão', porDados(s) ? 'Mais dados para rolar na batalha.' : 'Soma 1 no dado da batalha.'], ['vida', 'Vida', 'Cada batalha perdida tira 1.'], ['caveira', 'Caveira', porDados(s) ? 'Cada uma é 1 dado na defesa da ilha.' : 'Cada uma soma 1 na defesa da ilha.'],
  ['xis', 'X do tesouro', 'Onde se cava uma carta de Tesouro.'], ['saque', 'Ponto de Saque', 'Carta que vale 1 ponto para sempre.'],
];
const CAPITULOS = {
  comeco: ['Começo', 'leme'], turno: ['Seu turno', 'dado'], construcao: ['Construção', 'navio'], combate: ['Combate', 'sabres'], dados: ['Os dados e o que soma neles', 'dado'], cartas: ['As cartas', 'mapa'], negociacao: ['Negociação', 'tripulacao'],
  tesouros: ['Tesouros', 'rota'], tempestade: ['Tempestade', 'bussola'], naufrago: ['Sem navios', 'luneta'], modos: ['Outros modos', 'bandeira'], origem: ['O que vem do manual e o que foi criado', 'pena'], variedades: ['Variedades', 'coroa'], vitorias: ['Outras vitórias, regiões e frotas', 'rota'],
};
const Capitulo = ({ id, children }) => <section id={`regra-${id}`}><h2><Traco nome={CAPITULOS[id][1]} t={30} />{CAPITULOS[id][0]}</h2>{children}</section>;
/** A conta de um lado da batalha em desenho. O texto ao lado já diz o mesmo, por isso o leitor de tela pula. */
const Lado = ({ quem, n, pele, soma, peca, venceu }) => (
  <span className={venceu ? 'venceu' : ''}><small>{quem}</small><Dado n={n} pele={pele} /><b>+</b>{Array.from({ length: soma }, (_, i) => <span key={i}>{peca}</span>)}<b>= {n + soma}</b></span>
);
const Duelo = ({ children }) => <span className="duelo" aria-hidden="true">{children}</span>;

/** Atalhos dos capítulos: coluna ao lado da folha no computador e faixa presa no alto no celular. */
function Indice({ embutida }) {
  const nav = useRef(null);
  const [aqui, setAqui] = useState('comeco');
  useEffect(() => {
    if (!embutida && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    const o = new IntersectionObserver((l) => l.forEach((x) => x.isIntersecting && setAqui(x.target.id.slice(6) || 'comeco')), { rootMargin: '-20% 0px -70%' });
    nav.current.parentElement.querySelectorAll('.abre, section[id]').forEach((s) => o.observe(s));
    return () => o.disconnect();
  }, [embutida]);
  useEffect(() => { const a = nav.current.querySelector('[aria-current]'); nav.current.scrollLeft = a.offsetLeft - nav.current.clientWidth / 2 + a.offsetWidth / 2; }, [aqui]);
  // dentro da janela de Ajuda o endereço é o da partida: o atalho só rola
  const pular = (e) => { if (!embutida) return; e.preventDefault(); document.getElementById(e.currentTarget.hash.slice(1)).scrollIntoView(); };
  return <nav ref={nav} className="indice" aria-label="Capítulos">{Object.entries(CAPITULOS).map(([id, [t, icone]]) => <a key={id} href={`#regra-${id}`} aria-current={aqui === id ? 'true' : undefined} onClick={pular}><Traco nome={icone} t={20} />{t}</a>)}</nav>;
}
const DIFERENCAS = [
  ['X novo sob um navio', 'Se o X cai sob um navio seu, você pega outra carta na hora. Se cai sob um navio rival, o dono coleta no início do turno dele (pág. 11).', 'Nada é automático: quem está na casa cava se quiser, com a ação de cavar.'],
  ['Carta que move o navio', 'Se o navio cai em terra ou sobre outro navio, você escolhe uma casa de mar vizinha (pág. 10).', 'O jogo põe o navio na casa de mar livre mais próxima.'],
  ['Conversa sem limite', 'Propostas, contrapropostas e subornos à vontade (págs. 9 e 10).', 'No máximo 6 propostas por turno, 4 contrapropostas por negociação e 3 ofertas de suborno por ataque.'],
  ['Peças da caixa', '56 Cartas de Ponto de Saque e um número fixo de pinos e bandeiras (pág. 3).', 'Não há teto: as cartas e as peças nunca acabam.'],
  ['Quantos X', '3 X, ou 4 com 5 ou 6 jogadores (pág. 4).', 'Igual, se você não escolher o tamanho do mar. Escolhendo, vale o número de X do tamanho.'],
  ['Em qual porto entrar', 'O navio inicial e o navio de quem ficou sem frota entram em um porto da sua ilha (págs. 4 e 12).', 'Quando a ilha tem mais de um porto, o jogo usa o primeiro livre.'],
  ['Navio novo e Tempestade', 'Navio novo não nasce através da borda da Tempestade (págs. 7 e 11).', 'Pode nascer em um porto seu coberto pela Tempestade.'],
  ['Aliados', 'Você negocia com cada aliado uma vez por turno (pág. 13).', 'Só a troca aceita conta. Proposta recusada pode ser refeita.'],
  ['Sem navios', 'Você rola os dois dados e depois escolhe como voltar (pág. 12).', 'Rolar os dois dados é obrigatório antes de comprar o navio ou encerrar.'],
];
const CHANCES = [['2 a mais', 2, 0], ['1 a mais', 1, 0], ['Iguais', 0, 0], ['1 a menos', 0, 1], ['2 a menos', 0, 2], ['3 a menos', 0, 3]];
const CHANCES_DADOS = [[3, 1], [2, 1], [1, 1], [2, 2], [3, 3], [1, 2], [2, 3], [1, 3]].map(([a, d]) => [`${a} contra ${d}`, a, d]);
/** A chance do ataque nesta regra, em barras. Com o vento são duas listas: a favor e sem ele. */
export const Chances = ({ regras }) => {
  const dados = porDados({ regras });
  const empate = regras?.empate || 'ataque';
  return (empate === 'vento' ? [['A favor do vento', true], ['Contra o vento ou de lado', false]] : [['', empate === 'ataque']]).map(([titulo, e]) => (
    <div key={titulo}>{titulo && <h3>{titulo}</h3>}
      <ul className="barras">{(dados ? CHANCES_DADOS : CHANCES).map(([t, a, d]) => { const p = `${(chance(a, d, { dados, empate: e }) * 100).toFixed(1).replace('.', ',')}%`; return <li key={t}><span>{t}</span><Regua n={chance(a, d, { dados, empate: e }) * 10} de={10} rotulo={p} /><b aria-hidden="true">{p}</b></li>; })}</ul></div>
  ));
};
/** Um lado da batalha por dados: quem vale é o maior. */
const LadoDados = ({ quem, rolou, pele, venceu }) => { const maior = Math.max(...rolou); return <span className={venceu ? 'venceu' : ''}><small>{quem}</small>{rolou.map((n, i) => <Dado key={i} n={n} pele={pele} />)}<b>vale {maior}</b></span>; };

/** `regras`: as da partida aberta. Fora dela, as que o admin deixou valendo. */
export default function Regras({ embutida, regras }) {
  const conta = useConta();
  const s = { regras: embutida ? regras : conta?.config.regras };
  const hex = s.regras?.grade === 'hexagonal';
  const dados = porDados(s);
  const empate = s.regras?.empate || 'ataque';
  const trocas = ehManual(s.regras) ? [] : mudancas(s.regras);
  const Fora = embutida ? 'div' : 'main';
  return (
    <Fora className={embutida ? 'regras' : 'pagina regras'}>
      {!embutida && <h1>Regras</h1>}
      <Indice embutida={embutida} />
      <div className={embutida ? 'livro' : 'livro folha graduada'}>
      <p className="abre">{modoVitoria(s) === 'pontos' ? 'Vence' : 'No jogo padrão, vence'} na hora quem somar {MODOS.livre.meta} Pontos de Saque. Cada navio no mar vale 1, cada ilha com sua bandeira vale 1 e cada Carta de Ponto de Saque vale 1. Navios afundam e ilhas trocam de dono, mas as cartas são suas para sempre.</p>
      {trocas.length > 0 && <div className="trocas"><p><b>{embutida ? 'Nesta partida' : 'Nas próximas partidas'}, estas regras são diferentes do manual.</b> <Nosso /></p><ul>{trocas.map((x) => <li key={x}>{x}.</li>)}</ul></div>}

      <Capitulo id="comeco">
      <p>Todos rolam um dado. O maior resultado escolhe primeiro uma ilha de 1 caveira, e a escolha segue no sentido anti-horário. Você começa com a ilha, um navio no porto e 3 cartas. Quem escolheu por último joga primeiro, e a partida segue no sentido horário.</p>
      <h3>As peças</h3>
      <ul className="pecas">{pecasDe(s).map(([i, n, x]) => <li key={i}>{i === 'caveira' ? <Caveira t={44} /> : <Icone nome={i} t={52} />}<b>{n}</b><span>{x}</span></li>)}</ul>
      </Capitulo>

      <Capitulo id="turno">
      <ol>
        <li><b>Coleta.</b> Cada ilha sua rende 1 carta do baralho fechado. É automática.</li>
        <li><b>Construção antes do dado.</b> Navio ou mastro comprado agora já anda neste turno.</li>
        <li><b>Dado de navegação.</b> O número é dividido entre todos os seus navios. Se sair 1, a Tempestade muda de lugar antes de você mover.</li>
        <li><b>Ações livres.</b> Navegue, ataque, cave, negocie e construa na ordem que quiser.</li>
        <li><b>Fim.</b> Você encerra, ou o turno acaba se seu último navio afundar ou uma carta mandar.</li>
      </ol>
      <p>{hex ? <>O mapa é de hexágonos: o navio anda para qualquer uma das 6 casas vizinhas. <Nosso /></> : 'Navios andam para cima, para baixo e para os lados, nunca na diagonal.'} Não passam por ilhas, barreiras nem outros navios.</p>
      </Capitulo>

      <Capitulo id="construcao">
      <div className="rolagem"><table className="dobra obras"><thead><tr><th>Item</th><th>Custo</th><th>Limite</th><th>Efeito</th></tr></thead>
        <tbody>{linhasDe(s).map(([i, n, c, l, t]) => <tr key={n}><th scope="row"><Icone nome={i} t={40} />{n}</th><td data-r="Custo"><Custo c={c} /></td><td data-r="Limite">{l}</td><td>{t}</td></tr>)}</tbody></table></div>
      </Capitulo>

      <Capitulo id="combate">
      <p>{dados ? <>Cada lado rola vários dados e vale só o maior. {OPCOES.dados[s.regras.dados][1].replace(' Vale o maior dado de cada lado.', '')} <Nosso /> </> : 'Cada lado rola um dado e soma os canhões. Ilhas somam as caveiras. '}<b>{fraseEmpate(s)}</b> {empate !== 'ataque' && <Nosso />} Quem perde fica com 1 vida a menos, e quem afunda um navio ganha 1 Carta de Ponto de Saque, mesmo defendendo. Um navio não ataca o mesmo alvo duas vezes no turno, mas outro navio seu pode.</p>
      <p>Para atacar um navio, fique em uma casa vizinha. Para atacar uma ilha, entre no porto dela, marcado com a âncora.</p>
      {empate === 'vento' && <p>O dado de navegação também aponta o vento do turno, de 1 a 6, e setas claras no mar mostram para onde ele sopra. Antes de atacar, procure a casa de onde o vento empurra você para o alvo. <Nosso /></p>}
      <Chances regras={s.regras} />
      <p className="nota">Chance de o atacante vencer, conforme {dados ? 'os dados do ataque contra os da defesa' : 'a diferença entre os bônus'}.</p>
      </Capitulo>

      <Capitulo id="dados">
      {dados ? <><p>Nesta regra, canhões e caveiras não somam números: cada um é um dado a mais para rolar. Vale o maior dado de cada lado, uma ideia emprestada do War. <Nosso /></p>
      <ul>
        <li><b>Canhão.</b> {s.regras.dados === 'soma' ? 'O navio já rola 1 dado, e cada canhão dá mais 1. Com 2 canhões são 3 dados.' : 'O navio rola 1 dado por canhão, e 1 dado mesmo sem canhão. Por isso o primeiro canhão não muda nada, e com 2 canhões são 2 dados.'}</li>
        <li><b>Caveira.</b> A ilha rola 1 dado por caveira. Você ataca com 2 dados uma ilha de 3 caveiras e tira 5 e 2: vale o 5. A ilha tira 4, 3 e 1: vale o 4. Você vence e a ilha é sua.
          <Duelo><LadoDados quem="Você ataca" rolou={[5, 2]} pele="sangue" venceu /><LadoDados quem="Ilha" rolou={[4, 3, 1]} pele="obsidiana" /></Duelo></li>
        <li><b>Mastro: 1 casa a mais por mastro, só para aquele navio.</b> <Manual p="6 e 7" /></li>
        <li><b>{fraseEmpate(s)}</b> {empate === 'ataque' ? <Manual p="8" /> : <Nosso />}</li>
        <li><b>Dado de navegação 1.</b> <Manual p="5" /> A Tempestade muda de lugar e você joga com 1 casa, mais os mastros.</li>
      </ul>
      <p>Com as variedades ligadas, entram outros adicionais. <Nosso /> Capitães: Artilheira rola 1 dado a mais ao atacar navios, as ilhas da Guardiã rolam 1 dado a mais na defesa e Navegador soma 1 no dado de navegação. Eventos: Ventos alísios somam 2 na navegação, Calmaria tira 1 e Pólvora molhada tira os dados dos canhões.</p></> : <>
      <p>Na partida padrão só três coisas somam em um dado, e as três vêm do manual.</p>
      <ul>
        <li><b>Canhão: 1 a mais por canhão, no ataque e na defesa.</b> <Manual p="7 e 8" /> Seu navio tem 2 canhões e você tira 4: <b>4 + 2 canhões = 6</b>. O navio rival tem 1 canhão e tira 5: <b>5 + 1 canhão = 6</b>. Deu empate, e {empate === 'ataque' ? 'empate é do atacante: você vence.' : empate === 'defesa' ? 'empate é da defesa: o rival vence.' : 'você só vence se atacou a favor do vento.'}
          <Duelo><Lado quem="Você ataca" n={4} pele="sangue" soma={2} peca={<Icone nome="canhao" t={30} />} venceu={empate === 'ataque'} /><Lado quem="Rival" n={5} pele="obsidiana" soma={1} peca={<Icone nome="canhao" t={30} />} venceu={empate === 'defesa'} /></Duelo></li>
        <li><b>Caveira: 1 a mais por caveira, na defesa da ilha.</b> <Manual p="8" /> Você ataca uma ilha de 3 caveiras com 1 canhão e tira 5: <b>5 + 1 canhão = 6</b>. A ilha tira 4: <b>4 + 3 caveiras = 7</b>. A ilha vence e seu navio perde 1 vida.
          <Duelo><Lado quem="Você ataca" n={5} pele="sangue" soma={1} peca={<Icone nome="canhao" t={30} />} /><Lado quem="Ilha" n={4} pele="obsidiana" soma={3} peca={<Caveira />} venceu /></Duelo></li>
        <li><b>Mastro: 1 casa a mais por mastro, só para aquele navio.</b> <Manual p="6 e 7" /> Você tira 3 no dado de navegação e tem dois navios, um deles com 2 mastros. As 3 casas do dado são divididas entre os dois como você quiser, e o navio com mastros anda mais 2, que só ele pode usar.</li>
        <li><b>{fraseEmpate(s)}</b> {empate === 'ataque' ? <><Manual p="8" /> Por isso atacar com os mesmos bônus dá 58,3% de chance, e não 50%.</> : empate === 'defesa' ? <><Nosso /> Por isso atacar com os mesmos bônus dá 41,7% de chance, e não 50%.</> : <><Nosso /> Com os mesmos bônus, atacar a favor do vento dá 58,3% de chance. Sem ele, 41,7%.</>}</li>
        <li><b>Dado de navegação 1.</b> <Manual p="5" /> A Tempestade muda de lugar e você joga com 1 casa, mais os mastros.</li>
      </ul>
      <p>Com as variedades ligadas, entram outros adicionais. <Nosso /> Capitães: Artilheira soma 1 ao atacar navios, Guardiã soma 1 na defesa das ilhas dela, Navegador soma 1 no dado de navegação. Eventos: Ventos alísios somam 2 na navegação, Calmaria tira 1 e Pólvora molhada faz os canhões não somarem. Na batalha, a mesa mostra a conta inteira de cada lado, como em “4 + 2 canhões = 6”.</p></>}
      </Capitulo>

      <Capitulo id="cartas">
      <h3>Cartas de recurso</h3>
      <p>São {Object.values(CARTAS_RECURSO).reduce((a, b) => a + b, 0)} cartas de quatro tipos. <Manual p="2" /> Ficam escondidas na sua mão e servem para construir, pagar a Tempestade, negociar e subornar. A divisão por tipo é {Object.entries(CARTAS_RECURSO).map(([r, n]) => `${n} de ${NOME_RECURSO[r]}`).join(', ')}. <Nosso /> O manual dá só o total.</p>
      <p><b>Quando você recebe:</b> 3 no começo; 1 por ilha sua no início de cada turno seu; em trocas, ameaças e subornos; e em cartas de Tesouro. <b>Como usa:</b> toque em Construir, ou ofereça em uma negociação. Exemplo: um canhão custa {textoCusto(custosDe(s).canhao).replace(/, ([^,]*)$/, ' e $1')}.</p>
      <ul className="grade recursos">{Object.entries(CARTAS_RECURSO).map(([r, n]) => <li key={r}><CartaRecurso tipo={r} qtd={n} /></li>)}</ul>
      <h3>Cartas de Ponto de Saque</h3>
      <div className="com-carta"><CartaPonto /><div>
      <p>Cada uma vale 1 ponto, fica à vista e ninguém tira de você. <Manual p="2" /> Você ganha uma ao afundar um navio em batalha, mesmo defendendo; ao enterrar 5 Ouro; ou quando uma carta de Tesouro dá. Com Missões secretas ligadas, cada missão cumprida também dá uma. <Nosso /></p></div></div>
      <h3>Cartas de Tesouro</h3>
      <p>São {TESOUROS.reduce((a, t) => a + t.n, 0)} cartas, e cada uma vale na hora em que você cava o X. <Manual p="2 e 10" /> O manual diz quantas são e como funcionam, mas não traz a lista. Os {TESOUROS.length} títulos abaixo, o que cada um faz e quantas cópias existem foram criados para o jogo. <Nosso /></p>
      <ul className="grade">{TESOUROS.map((x) => <li key={x.id}><CartaTesouro carta={x} /><small>{x.n} cópias</small></li>)}</ul>
      <p className="nota">Afundar um navio com uma carta não dá Carta de Ponto de Saque. Roubo é sempre às cegas. Se você não tem tudo o que a carta manda pagar, paga o que tiver. <Manual p="10 e 11" /></p>
      </Capitulo>

      <Capitulo id="negociacao">
      <p>Você negocia no seu turno, com quem estiver ao alcance: navios vizinhos, você no porto dele, ele no seu porto, ou um dos dois em uma Ilha Mercante. Na Ilha Mercante você também troca 2 cartas quaisquer por 1 à sua escolha.</p>
      <p>Aceitar uma troca, ceder a uma ameaça ou aceitar um suborno cria um tratado: até o fim do turno, o jogador da vez não pode prejudicar o outro.</p>
      </Capitulo>

      <Capitulo id="tesouros">
      <p>Entre na casa do X e cave. Se o X estiver em terra, basta parar ao lado. A carta vale na hora e pode ser boa ou ruim. Depois o X muda de lugar. Cavar é opcional.</p>
      </Capitulo>

      <Capitulo id="tempestade">
      <p>Cobre {hex ? <>7 casas, a do centro e as 6 em volta <Nosso /></> : '9 casas'}. Entrar ou sair custa 2 cartas quaisquer; andar dentro dela é de graça. Nada acontece através da borda: nem ataque, nem troca, nem coleta de X. Porto coberto não comercia, e ilha com todos os portos cobertos não rende carta.</p>
      </Capitulo>

      <Capitulo id="naufrago">
      <p>Ninguém é eliminado. No seu turno, role dois dados: se der dupla, ganha um navio de graça. Se não der, compre um pagando o custo normal, 5 Ouro, 1 Carta de Ponto de Saque ou abrindo mão de uma ilha. Sem ilha e sem Carta de Ponto, você ainda recebe 1 recurso à escolha.</p>
      </Capitulo>

      <Capitulo id="modos">
      <ul>
        <li><b>Duelo (2 jogadores).</b> Mapa de 4 placas, sem Ilhas Mercantes, com 2 X.</li>
        <li><b>Equipes.</b> Os pontos dos aliados se somam: {MODOS['2x2'].meta} em 2 contra 2 e 3 contra 3, {MODOS['2x2x2'].meta} em três duplas. Aliados trocam uma vez por turno, com ganho de no máximo 1 carta, e podem ceder ilhas. O tratado vale para a equipe inteira.</li>
        <li><b>Por tempo.</b> Quando o relógio zera, vence quem tem mais pontos.</li>
      </ul>
      </Capitulo>

      <Capitulo id="origem">
      <p><b>Do manual:</b> o objetivo e os pontos, o tabuleiro, o turno, a navegação, os custos e limites de construção, o combate com canhões e caveiras, o empate do atacante, o comércio, as ameaças, os subornos e tratados, a caça ao X, a Tempestade, o capitão sem navio, o duelo, as equipes, a meta ajustável e a partida por tempo.</p>
      <p><b>Criado para o jogo e presente em toda partida:</b> a lista das cartas de Tesouro, a divisão das cartas de recurso por tipo, o desenho das placas do mapa, os nomes das ilhas e o desempate quando o tempo acaba (mais pontos, depois mais Cartas de Ponto de Saque, depois mais navios).</p>
      <p><b>Criado para o jogo e opcional:</b> tudo o que está em Variedades e em Outras vitórias, regiões e frotas, além da campanha, dos torneios, da IA, das conquistas e do ranking.</p>
      <h3>Onde o jogo faz diferente do manual</h3>
      <div className="rolagem"><table className="dobra"><thead><tr><th>Assunto</th><th>No manual</th><th>No jogo</th></tr></thead>
        <tbody>{DIFERENCAS.map(([a, m, j]) => <tr key={a}><th scope="row">{a}</th><td data-r="No manual">{m}</td><td data-r="No jogo">{j}</td></tr>)}</tbody></table></div>
      </Capitulo>

      <Capitulo id="variedades">
      <p>São opcionais e você liga ao montar a partida ou a sala. Sem elas, vale só o que está acima. <Nosso /></p>
      <h3>Mapas</h3>
      <ul>{Object.values(MAPAS).filter((m) => m.regra).map((m) => <li key={m.nome}><b>{m.nome}.</b> {m.regra}</li>)}</ul>
      <p>No tabuleiro impresso, marque as casas de gelo com moedas. A Névoa só existe no jogo digital. No editor você desenha o próprio mapa e escolhe qual dessas regras ele usa.</p>
      <h3>Tamanho do mar</h3>
      <p>Ao montar a partida você escolhe o tamanho do mapa. Sem escolher, vale o do manual: pequeno no duelo e médio nos demais. Mapa maior tem mais ilhas e mais X de tesouro, então a tela sugere mais pontos para vencer.</p>
      <ul>{Object.values(TAMANHOS).map((t) => <li key={t.nome}><b>{t.nome}.</b> {t.placas[0] * 6} × {t.placas[1] * 6} casas, para {t.capitaes[0]} a {t.capitaes[1]} capitães, com {t.xs} X de tesouro.</li>)}</ul>
      <h3>Capitães</h3>
      <p>Cada jogador escolhe um capitão ou recebe um sorteado. O poder vale a partida inteira.</p>
      <ul className="grade">{Object.keys(CAPITAES).map((c) => <li key={c}><CartaCapitao id={c} regras={s.regras} /></li>)}</ul>
      <h3>Eventos no mar</h3>
      <p>A partir da segunda rodada, cada rodada começa com um evento sorteado, que vale para todos.</p>
      <ul className="grade deitada">{Object.keys(EVENTOS).map((e) => <li key={e}><CartaEvento evento={e} regras={s.regras} /></li>)}</ul>
      <h3>Missões secretas</h3>
      <p>Cada capitão recebe uma missão que só ele vê. Quem cumpre ganha 1 Carta de Ponto de Saque e recebe outra missão, até {MAX_MISSOES} por partida. Feitos contam a partir do momento em que a missão chega.</p>
      <ul className="grade">{Object.keys(MISSOES).map((m) => <li key={m}><CartaMissao missao={m} /></li>)}</ul>
      </Capitulo>

      <Capitulo id="vitorias">
      <p>Ficam desligados. Só quem administra o jogo liga, para todos. Quando valem, a mesa mostra o objetivo e quanto falta. <Nosso /></p>
      <h3>Como se vence</h3>
      <ul>{Object.entries(VITORIAS).filter(([k]) => k !== 'pontos').map(([k, x]) => <li key={k}><b>{x.nome}.</b> {x.resumo}</li>)}</ul>
      <p>Esses modos têm um limite de rodadas. Se ninguém cumprir o objetivo até lá, vence quem estiver mais perto; no empate, quem tiver mais pontos. Quem sai da partida entrega as cartas a quem o derrubou.</p>
      <h3>O que as ilhas rendem</h3>
      <ul>{Object.entries(MODOS_REGIAO).filter(([k]) => k !== 'nao').map(([k, x]) => <li key={k}><b>{x.nome}.</b> {x.resumo}</li>)}</ul>
      <h3>Navios das Coroas</h3>
      <p>Navegam sozinhos no começo de cada rodada, a partir da segunda. Não têm pontos, não negociam e não conquistam ilhas. Qualquer capitão pode atacá-los.</p>
      <ul>{Object.values(FROTAS).map((x) => <li key={x.nome}><b>{x.nome}.</b> {x.resumo} Tem {x.vidas} vidas e {x.canhoes} {x.canhoes === 1 ? 'canhão' : 'canhões'}.</li>)}<li><b>Procurado.</b> {PROCURADO}</li></ul>
      </Capitulo>
      </div>
    </Fora>
  );
}
