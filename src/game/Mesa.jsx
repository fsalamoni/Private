/**
 * A mesa de jogo. Recebe a visão do jogador e uma função `agir(acao)`;
 * não sabe se a partida é local ou online.
 */
import { Link } from 'react-router-dom';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CORES, CUSTOS, LIMITES, TESOUROS } from '../engine/data.js';
import {
  alcance, aliados, alvosDe, caminho, cartasDe, cartasDeTravessia, casasParaNavio, chanceDe, coord, emTratado, ilhasDe, interagem, jogador, maisAbundantes,
  forcas, movimentosDe, naTempestade, naviosDe, podeAmeacar, podeBanco, podeNegociar, podePagar, pontos, pontosDoLado, quemDecide, tesourosDe, textoCartas, totalCartas,
  linhasDe,
} from '../engine/engine.js';
import { Bordo, CartaEvento } from './Variedade.jsx';
import Tabuleiro from './Tabuleiro.jsx';
import Cinema, { useCinema } from './Cinema.jsx';
import { peleDe, useDadosNoMapa } from './dados.js';
import { Contador, Custo, Dado as FaceDado, Dado3D, Icone, Janela, NOME_RECURSO, Rosto } from './pecas.jsx';
import { Papel } from './visuais.jsx';
import { ajustar, musica, querCalma, semCartas, tocar, useAjustes, vibrar } from './som.js';
import { Controles } from '../pages/Ajustes.jsx';
import Regras from '../pages/Regras.jsx';

const pct = (x) => `${Math.round(x * 100)}%`;
const COR = Object.fromEntries(CORES.map((c) => [c.id, c.hex]));
const ZERO = { madeira: 0, ferro: 0, rum: 0, ouro: 0 };

/** true quando a tela está mais em pé do que deitada. */
function useEmPe() {
  const q = '(max-width: 760px) and (orientation: portrait)';
  const [v, set] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return v;
}

const relogio = (ms) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
function useAgora(ligado) {
  const [t, set] = useState(Date.now);
  useEffect(() => { if (!ligado) return undefined; const i = setInterval(() => set(Date.now()), 1000); return () => clearInterval(i); }, [ligado]);
  return t;
}

// ------------------------------------------------------------ o que acabou de acontecer

/** Som e vibração de cada linha nova do diário. Os atrasos acompanham os tiros e o baú da Cena3D. */
const SOM_DE = {
  // dado que rola no mapa faz o próprio barulho, batida por batida (dados3d.js)
  dado: (d, eu, noMapa) => { if (!noMapa) tocar('dado'); },
  sorte: (d, eu, noMapa) => { if (!noMapa) tocar('dado'); },
  batalha: (d, eu, noMapa) => {
    tocar('canhao'); tocar('canhao', 380);
    tocar(d.venceu ? 'explosao' : 'agua', 450); tocar(d.venceu ? 'agua' : 'explosao', 830);
    if (!noMapa) tocar('dado', 750);
    if (eu && [d.quem, d.rival].includes(eu)) vibrar([60, 300, 90]); // `eu` pode faltar (plateia)
  },
  afundou: (d, eu) => { tocar('afundou', 1000); if (d.quem === eu) vibrar([200, 80, 200]); },
  tesouro: (d, eu) => {
    tocar('martelo'); tocar('revela', 550);
    tocar(TESOUROS.find((t) => t.id === d.carta)?.tom === 'ruim' ? 'carta' : 'moeda', 1000);
    if (d.quem === eu) vibrar(40);
  },
  conquista: () => tocar('bandeira', 300),
  construiu: () => tocar('martelo'),
  enterrou: () => tocar('moeda'),
  tempestade: () => tocar('trovao'),
  evento: () => tocar('carta'),
  missao: (d, eu) => { if (d.quem === eu) tocar('moeda'); },
  erupcao: () => tocar('explosao'),
  kraken: () => tocar('agua'),
  turno: (d, eu) => { if (d.quem === eu) { tocar('vez'); vibrar(30); } },
  troca: () => tocar('carta'),
  tratado: () => tocar('carta'),
  roubo: () => tocar('carta'),
  fim: (d, eu, s) => tocar(!eu || s.fim?.vencedores.includes(eu) ? 'vitoria' : 'derrota', 400), // plateia ouve a fanfarra
};
function useSons(s, eu, noMapa) {
  const ouvido = useRef(s.seq);
  useEffect(() => {
    const novos = s.diario.filter((d) => d.seq > ouvido.current);
    ouvido.current = s.seq;
    novos.slice(-4).forEach((d) => SOM_DE[d.tipo]?.(d, eu, noMapa));
  }, [s, eu]);
  useEffect(() => { musica(true); return () => musica(false); }, []);
}

/** A mão sem as cartas que ainda estão no ar. */
const menos = (mao, noAr) => Object.fromEntries(Object.keys(ZERO).map((r) => [r, mao[r] - noAr.filter((x) => x === r).length]));
/**
 * Carta que entra na mão sai virada do baralho no meio do mapa, vira mostrando o recurso e voa até o monte dela, uma a uma.
 * Devolve a mão que a tela mostra: o número de cada monte sobe quando a carta pousa. Um toque ou uma tecla pula a animação.
 * Com `pausado` (vídeo passando ou cartão esperando o toque) as cartas esperam, para não voarem escondidas.
 */
function useVoo(mao, pausado) {
  const antes = useRef(mao);
  const pular = useRef(null);
  const [vista, setVista] = useState(mao);
  useLayoutEffect(() => {
    if (pausado) { // o que saiu da mão aparece já; o que entrou espera o voo
      setVista((v) => (v && mao ? Object.fromEntries(Object.keys(ZERO).map((r) => [r, Math.min(v[r], mao[r])])) : mao));
      return;
    }
    const a = antes.current;
    antes.current = mao;
    pular.current?.();
    setVista(mao);
    if (!a || !mao) return;
    const palco = document.querySelector('.palco')?.getBoundingClientRect();
    const monte = (r) => document.querySelector(`.mao .${r}`);
    const pulsar = (r) => !querCalma() && monte(r)?.animate?.([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: 320 });
    const cartas = [];
    Object.keys(ZERO).forEach((r) => { if (mao[r] < a[r]) pulsar(r); for (let i = a[r]; i < mao[r]; i += 1) cartas.push(r); });
    cartas.splice(8); // ponytail: voam no máximo 8; o que passar disso entra direto no número
    if (!cartas.length) return;
    if (semCartas() || !palco || !document.body.animate) { cartas.forEach(pulsar); return; }
    setVista(menos(mao, cartas));
    const de = `translate(${palco.left + palco.width / 2 - 17}px, ${palco.top + palco.height / 2 - 24}px)`;
    const alto = `${de} translateY(-44px)`;
    const nova = (classe) => { const c = document.createElement('i'); c.className = `voa verso ${classe}`; document.body.append(c); return c; };
    const baralho = nova('baralho');
    baralho.style.transform = de;
    const noAr = [...cartas];
    const soltas = [baralho];
    const fim = () => {
      soltas.forEach((c) => { c.getAnimations().forEach((x) => x.cancel()); c.remove(); });
      ['pointerdown', 'keydown'].forEach((e) => document.removeEventListener(e, fim, true));
      pular.current = null;
      setVista(mao);
    };
    pular.current = fim;
    ['pointerdown', 'keydown'].forEach((e) => document.addEventListener(e, fim, true));
    cartas.forEach((r, i) => {
      const c = nova(r);
      const icone = monte(r)?.querySelector('svg');
      if (icone) c.append(icone.cloneNode(true));
      soltas.push(c);
      // Sai virada do baralho e fica de lado; aí mostra o recurso e voa até o monte.
      c.animate([{ transform: `${de} scale(.6)`, opacity: 0 }, { transform: `${alto} scale(1.3)`, opacity: 1, offset: 0.6 }, { transform: `${alto} scale(0, 1.3)`, opacity: 1 }],
        { duration: 340, delay: i * 260, fill: 'both' }).onfinish = () => {
        c.classList.remove('verso');
        tocar('carta');
        if (i === cartas.length - 1) baralho.remove();
        const alvo = monte(r)?.getBoundingClientRect() || palco;
        c.animate([{ transform: `${alto} scale(0, 1.3)` }, { transform: `${alto} scale(1.3)`, offset: 0.22 }, { transform: `${alto} scale(1.3)`, offset: 0.5 },
          { transform: `translate(${alvo.left + alvo.width / 2 - 17}px, ${alvo.top - 6}px) scale(.7)`, opacity: 0.9 }],
        { duration: 640, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' }).onfinish = () => {
          c.remove();
          noAr.splice(noAr.indexOf(r), 1);
          pulsar(r);
          if (noAr.length) setVista(menos(mao, noAr)); else fim();
        };
      };
    });
  }, [mao && Object.keys(ZERO).map((r) => mao[r]).join(), pausado]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => pular.current?.(), []);
  return vista;
}

const GRANDES = ['batalha', 'tesouro', 'tempestade', 'sorte', 'dado', 'evento', 'missao', 'erupcao', 'kraken'];
const DURA = { tesouro: 3600, batalha: 3600, dado: 1500, evento: 2600 };
/**
 * Mostra batalhas, tesouros, Tempestade e dados, um de cada vez. O que é comigo (`espera`) fica até o toque;
 * o resto some sozinho. Com `pausado` (vídeo passando) o relógio não anda, para o vídeo não comer o cartão.
 */
function useAcontecimentos(s, eu, pausado) {
  const visto = useRef(s.seq);
  const [fila, setFila] = useState([]);
  useEffect(() => {
    const comigo = (d) => eu != null && ((['tesouro', 'missao'].includes(d.tipo) && d.quem === eu)
      || (d.tipo === 'batalha' && [d.quem, d.rival].includes(eu)) || (d.tipo === 'evento' && s.turno.jogador === eu));
    const novos = s.diario.filter((d) => d.seq > visto.current && GRANDES.includes(d.tipo)).map((d) => ({ ...d, espera: comigo(d) }));
    if (s.seq < visto.current) setFila([]); // o replay voltou no tempo
    visto.current = s.seq;
    // Quem espera o toque não é derrubado da fila pelos que chegam depois.
    if (novos.length) setFila((f) => (f[0]?.espera ? [f[0], ...[...f.slice(1), ...novos].slice(-2)] : [...f, ...novos].slice(-3)));
  }, [s, eu]);
  // A vez virou minha: o que sobrou dos rivais sai da fila (o resumo já conta) para não cobrir o mapa nem comer o meu toque.
  const vezMinha = s.turno.jogador === eu;
  useEffect(() => { if (vezMinha) setFila((f) => f.filter((d) => d.espera)); }, [vezMinha]);
  useEffect(() => {
    if (!fila.length || pausado || fila[0].espera) return undefined;
    const t = setTimeout(() => setFila((f) => f.slice(1)), DURA[fila[0].tipo] || 1700);
    return () => clearTimeout(t);
  }, [fila, pausado]);
  return [fila[0], () => setFila((f) => f.slice(1))];
}

/** true enquanto um dado rola no mapa: o resultado não aparece escrito antes de ele parar. */
function useRolando(s, noMapa) {
  const visto = useRef(s.seq);
  const [rola, setRola] = useState(false);
  useLayoutEffect(() => {
    if (noMapa && s.diario.some((d) => d.seq > visto.current && ['dado', 'sorte', 'batalha'].includes(d.tipo))) setRola(true);
    visto.current = s.seq;
  }, [s, noMapa]);
  useEffect(() => { if (!rola) return undefined; const t = setTimeout(() => setRola(false), 1250); return () => clearTimeout(t); }, [rola]);
  return rola;
}

/** `noMapa`: os dados estão rolando na cena 3D. O cartão espera eles pararem e mostra só as faces e a conta. */
function Acontecimento({ d, s, eu, dispensar, noMapa }) {
  const Dado = noMapa ? FaceDado : Dado3D;
  if (noMapa && d.tipo === 'dado') return <span className="sr">{d.texto}</span>;
  const carta = d.tipo === 'tesouro' && TESOUROS.find((t) => t.id === d.carta);
  const toque = d.espera && <small className="toque">Toque para continuar.</small>;
  return (
    <button type="button" className={`acontecimento ${d.tipo}${noMapa && ['batalha', 'sorte'].includes(d.tipo) ? ' no-mapa' : ''}`} onClick={dispensar} autoFocus={d.espera}>
      {d.tipo === 'batalha' && (
        <>
          <span className="lados">
            <span><Dado n={d.ataque[0]} pele={peleDe(s, d.quem, 'atacar')} atraso={700} /><b>{d.ataque[0]} + {d.ataque[1]} <small>{d.ataque[1] === 1 ? 'canhão' : 'canhões'}</small> = {d.ataque[0] + d.ataque[1]}</b><small><Papel nome="atacar" /> {jogador(s, d.quem).nome}</small></span>
            <em>{d.ataque[0] + d.ataque[1]} × {d.defesa[0] + d.defesa[1]}</em>
            <span><Dado n={d.defesa[0]} pele={peleDe(s, d.rival, 'defender')} atraso={800} /><b>{d.defesa[0]} + {d.defesa[1]} <small>{d.ilha != null ? (d.defesa[1] === 1 ? 'caveira' : 'caveiras') : d.defesa[1] === 1 ? 'canhão' : 'canhões'}</small> = {d.defesa[0] + d.defesa[1]}</b><small><Papel nome="defender" /> {d.ilha != null ? s.ilhas[d.ilha].nome : jogador(s, d.rival).nome}</small></span>
          </span>
          <strong>{d.venceu ? 'O ataque venceu' : 'A defesa venceu'}</strong>
        </>
      )}
      {carta && (
        <span className="vira">
          <span className="verso" aria-hidden="true"><Icone nome="xis" t={72} /></span>
          <span className={`carta-tesouro ${carta.tom}${carta.fx.saque ? ' rara' : ''}`}><Icone nome="xis" t={30} /><strong>{carta.titulo}</strong><i>{carta.historia}</i><span>{carta.efeito}</span><small>{d.quem === eu ? 'Você cavou. A carta vale na hora e não fica na mão.' : `${jogador(s, d.quem).nome} cavou`}</small>{toque}</span>
        </span>
      )}
      {d.tipo === 'sorte' && <><span className="lados">{d.dados.map((n, i) => <Dado key={i} n={n} pele={peleDe(s, d.quem, 'sorte')} atraso={i * 90} />)}</span><strong>{d.texto}</strong></>}
      {d.tipo === 'dado' && <><Dado n={d.dado} pele={peleDe(s, d.quem, 'navegar')} /><span className="sr">{d.texto}</span></>}
      {d.tipo === 'evento' && <CartaEvento id={d.evento} />}
      {['tempestade', 'missao', 'erupcao', 'kraken'].includes(d.tipo) && <strong>{d.texto}</strong>}
      {!carta && toque}
    </button>
  );
}

// ------------------------------------------------------------ a mesa se explica

/** Diferença da mão por extenso: "+1 Ferro, −2 Rum". Vazio quando nada mudou. Com `ganhos`, só o que entrou. */
const mudou = (a, b, ganhos) => (a && b ? Object.keys(ZERO).filter((r) => (ganhos ? b[r] > a[r] : b[r] !== a[r]))
  .map((r) => `${b[r] > a[r] ? '+' : '−'}${Math.abs(b[r] - a[r])} ${NOME_RECURSO[r]}`).join(', ') : '');

/** Tesouro de rival: o efeito da carta é escrito para quem cavou ("entrega a você"), então fica só o título. */
// Sem conta, o jogador se chama "Você" e o texto do motor sai torto ("um navio de Você").
const seu = (t) => t.replace(/navio de Você/g, 'navio seu').replace(/(cartas?) de Você/g, '$1 suas').replace('1 carta suas', '1 carta sua').replace(/Vez de Você\./g, 'Sua vez.');
const semEfeito = (d) => `${d.texto.slice(0, d.texto.indexOf('": ') + 1)}.`;

/** A consequência de cada linha do diário para mim, escrita depois do texto do motor. `c` = { s, eu, cartas, meu, inicio, lote }. */
const MAIS = {
  conquista: (d, c) => {
    if (!c.inicio || !c.meu) return '';
    // Quem escolhe por último já recebe a primeira coleta no mesmo lote: a diferença da mão passa de 3.
    const coleta = c.cartas && c.lote.some((x) => x.tipo === 'turno' && x.quem === c.eu && !x.texto.includes('Coletou 0'));
    return `Com 1 navio, 1 ilha (2 pontos) e ${coleta ? `estas cartas: ${c.cartas} (3 sorteadas mais a coleta do primeiro turno)` : `3 cartas sorteadas${c.cartas && `: ${c.cartas}`}`}.`;
  },
  batalha: (d, c) => {
    const ilha = d.ilha != null;
    // Meu navio perdeu a última vida: a linha `afundou`, logo depois, diz tudo.
    if ((c.meu ? !d.venceu : d.venceu && !ilha) && c.lote.some((x) => x.tipo === 'afundou' && x.quem === c.eu && x.seq > d.seq)) return '';
    const pts = ilha && d.ilha === c.s.vulcao ? '2 pontos' : '1 ponto'; // a Ilha do Vulcão vale 2
    if (c.meu) return d.venceu ? (ilha ? `A ilha é sua: +${pts} e +1 carta por turno.` : 'O navio rival perdeu 1 vida.') : 'Seu navio perdeu 1 vida. Ele só ataca este alvo de novo no próximo turno.';
    return d.venceu ? (ilha ? `Você perdeu a ilha e ${pts}.` : 'Seu navio perdeu 1 vida.') : 'Você se defendeu: o navio atacante perdeu 1 vida.';
  },
  afundou: (d, c) => c.meu && 'Você perdeu 1 ponto e as peças desse navio.',
  tesouro: (d, c) => c.cartas && `${c.meu || c.cartas.includes('+') ? 'Na sua mão' : 'Você perdeu'}: ${c.cartas}.`,
  roubo: (d, c) => c.cartas && (c.meu ? `Vieram: ${c.cartas}.` : `Você perdeu: ${c.cartas}.`),
  construiu: (d, c) => ({
    canhao: 'Ele soma 1 ao dado deste navio no ataque e na defesa.',
    mastro: c.s.fase === 'livre' ? 'Este navio anda 1 casa a mais a partir do próximo turno.' : 'Este navio anda 1 casa a mais por turno.',
    vida: 'O navio recuperou 1 vida.',
    navio: c.s.fase === 'livre' ? 'Ele vale 1 ponto e só navega no próximo turno.' : 'Ele vale 1 ponto.',
  })[d.item],
  enterrou: () => 'Ninguém tira esse ponto de você.',
  // Na troca o texto do motor já fala do tratado; no suborno, não, e faltava dizer as cartas.
  tratado: (d, c) => !d.texto.includes('Tratado de paz') && `${c.cartas && `Você ${c.meu ? 'recebeu' : 'entregou'}: ${c.cartas}. `}Vocês não podem se atacar até o fim deste turno.`,
};

function fraseDe(d, c) {
  const { s, eu } = c;
  if (d.tipo === 'dado') { // o número já está na dica; só o 1 tem consequência
    const t = d.dado === 1 && c.lote.find((x) => x.tipo === 'tempestade');
    return t ? `Saiu 1: a Tempestade foi para ${coord(s, t.casa)}. ${jogador(s, eu).capitao === 'tempestade' ? 'Ilha coberta não rende.' : 'Entrar ou sair dela custa 2 cartas, e ilha coberta não rende.'}` : '';
  }
  if (d.tipo === 'sorte' && d.dados[0] !== d.dados[1]) return ''; // sem dupla, o texto do náufrago já diz os dados
  let texto = seu(d.tipo === 'tesouro' && d.quem !== eu ? semEfeito(d) : d.texto);
  if (d.tipo === 'afundou' && d.por === eu) texto = texto.replace(`${jogador(s, eu).nome} ganhou`, 'Você ganhou');
  // As duas recusas têm os mesmos campos; só o texto do motor diz se era suborno.
  if (d.tipo === 'recusa' && d.rival === eu && !d.texto.includes('suborno')) texto = `${jogador(s, d.quem).nome} recusou sua proposta.`;
  return [texto, MAIS[d.tipo]?.(d, { ...c, meu: d.quem === eu })].filter(Boolean).join(' ');
}

const NO_RESUMO = ['conquista', 'afundou', 'construiu', 'tempestade', 'erupcao', 'kraken', 'evento', 'missao'];
/**
 * A última coisa que aconteceu comigo, por extenso, até a minha próxima ação. Na volta da minha vez vira o resumo
 * do que os rivais fizeram mais a coleta. Devolve `[noticia, limpar]`; `limpar` é chamado a cada ação minha.
 * ponytail: a diferença da mão é uma só por lote do diário; se um lote trouxer dois ganhos de carta (IA acelerada),
 * ela vai inteira para cada frase. Para separar, o motor teria de gravar as cartas na linha, e a mão é secreta.
 */
function useNoticia(s, eu, mao) {
  // Montada já na minha vez (recarga, ou "Passe o aparelho" na partida local): o resumo sai do que veio depois da minha última ação.
  const [desde] = useState(() => (eu != null && s.turno.jogador === eu && s.fase !== 'escolha'
    ? s.diario.findLast((d) => d.quem === eu && !['turno', 'batalha', 'conquista', 'roubo', 'afundou', 'tratado'].includes(d.tipo))?.seq ?? 0 : s.seq));
  const visto = useRef(desde);
  const montando = useRef(true); // na montagem a mão de antes não é conhecida: nada de frase sobre cartas
  const antes = useRef(mao);
  // De quem é o turno, linha a linha; null antes do primeiro turno (escolha das ilhas).
  const vez = useRef(s.diario.findLast((d) => d.tipo === 'turno' && d.seq <= desde)?.quem ?? null);
  const espera = useRef([]); // o que os rivais fizeram desde a minha última vez
  const [noticia, setNoticia] = useState('');
  useEffect(() => {
    const novos = s.diario.filter((d) => d.seq > visto.current);
    if (s.seq < visto.current) { espera.current = []; setNoticia(''); } // o replay voltou no tempo
    visto.current = s.seq;
    const cartas = mudou(antes.current, mao);
    const ganhos = mudou(antes.current, mao, true);
    antes.current = mao;
    const semMao = montando.current;
    montando.current = false;
    if (eu == null || !novos.length) return;
    const c = { s, eu, cartas, lote: novos };
    const frases = [];
    novos.forEach((d, i) => {
      if (d.tipo === 'turno') {
        const abertura = vez.current == null; // primeiro turno da partida: a mão mudou pela ilha inicial, não pela coleta
        vez.current = d.quem;
        if (d.quem !== eu) return;
        if (!abertura) frases.length = 0;
        const r = [...espera.current.filter((x) => x.meu), ...espera.current.filter((x) => !x.meu)];
        espera.current = [];
        frases.push(
          ...s.jogadores.filter((j) => !aliados(s, j.id, eu)).map((j) => [j.nome, s.meta - pontosDoLado(s, j.id)])
            .filter(([, n]) => n <= 2).map(([nome, n]) => `${nome} está a ${n} ${n === 1 ? 'ponto' : 'pontos'} de vencer.`),
          r.length && `Enquanto você esperava: ${r.slice(0, 3).map((x) => x.texto).join(' ')}${r.length > 3 ? ` E mais ${r.length - 3} no Diário.` : ''}`,
          d.texto.match(/A Tempestade parou.*/)?.[0],
          // Só o que entrou: perda no mesmo lote (roubo na vez de um rival) não é "recebeu". Com perda e sem ganho, nada é afirmado.
          !semMao && !(abertura && frases.length) && (ganhos ? `Você recebeu ${ganhos}. Cada ilha sua rende 1 carta sorteada por turno.` : !cartas && s.ilhas.some((i) => i.dono === eu) && 'Suas ilhas não renderam cartas neste turno.'),
        );
        return;
      }
      const b = novos[i - 1];
      if (d.tipo === 'conquista' && b?.tipo === 'batalha' && [b.quem, b.rival].includes(eu)) return; // a frase da batalha já contou
      const comigo = Boolean(d.quem === eu || d.rival === eu || d.por === eu || (d.tipo === 'tesouro' && cartas));
      if (comigo) frases.push(fraseDe(d, { ...c, inicio: vez.current == null }));
      const entra = NO_RESUMO.includes(d.tipo) ? d.tipo !== 'construiu' || d.item === 'navio' : comigo && ['batalha', 'roubo', 'tesouro'].includes(d.tipo);
      // O evento da rodada é anotado antes do `turno` do primeiro jogador: para quem joga por último, ainda é "minha vez".
      if (!entra || vez.current == null || (vez.current === eu && d.tipo !== 'evento')) return;
      if (d.tipo === 'tempestade') espera.current = espera.current.filter((x) => x.tipo !== 'tempestade'); // só vale onde ela parou
      espera.current.push({ tipo: d.tipo, texto: seu(d.tipo === 'tesouro' ? semEfeito(d) : d.texto), meu: comigo }); // sem a consequência, que já foi dita na hora
    });
    if (frases.some(Boolean)) setNoticia(frases.filter(Boolean).join(' '));
  }, [s, eu, mao]);
  return [noticia, () => setNoticia('')];
}

/** O que cada peça faz: aparece no toque em um botão apagado do estaleiro. */
const EFEITO = {
  navio: 'Navio: vale 1 ponto e nasce com 3 vidas em um porto seu ou ao lado de outro navio seu. Até 3 navios.',
  canhao: 'Canhão: soma 1 ao dado deste navio no ataque e na defesa. Até 2 por navio.',
  mastro: 'Mastro: este navio anda 1 casa a mais por turno. Até 2 por navio.',
  vida: 'Vida: recupera 1 vida perdida. O máximo é 3.',
  enterrar: 'Enterrar: 5 Ouro viram 1 ponto que ninguém tira de você.',
};
/** A legenda do mapa, na Ajuda. */
const NO_MAPA = [
  'Caveiras: a defesa da ilha. Cada caveira soma 1 ao dado dela. Ilha com mais caveiras não rende mais cartas.',
  'Âncora: o porto. Pare nela para atacar a ilha ou negociar com o dono.',
  'Barril e tenda: Ilha Mercante. No porto dela você troca 2 cartas por 1 e negocia com qualquer capitão.',
  'X: tesouro. Pare na casa dele e cave. A carta pode ser boa ou ruim e vale na hora.',
  'Redemoinho tracejado: a Tempestade. Entrar ou sair custa 2 cartas. Ilha coberta não rende.',
  'Traços no mar: barreira. Navio não passa.',
  'Bolinhas sob o navio: as vidas dele.',
];
const NOME_PECA = { navio: 'Navio', canhao: 'Canhão', mastro: 'Mastro', vida: 'Vida' };
const DE_ONDE = 'Ouro vem da coleta, dos tesouros, de trocas e do banco da Ilha Mercante.';
/** "a, b, c" vira "a, b e c". */
const listar = (t) => t.replace(/, ([^,]*)$/, ' e $1');
/** Quanto falta na mão para pagar a peça: "Falta 2 Madeira e 1 Ouro." */
const falta = (mao, item) => {
  const f = Object.fromEntries(Object.keys(ZERO).map((r) => [r, Math.max(0, (CUSTOS[item][r] || 0) - mao[r])]));
  return `Falta ${listar(textoCartas(f))}.${f.ouro ? ` ${DE_ONDE}` : ''}`;
};
/** Para que serve cada recurso, tirado de CUSTOS para não envelhecer. */
const paraQue = (r) => `${NOME_RECURSO[r]}: paga ${listar(Object.keys(NOME_PECA).filter((i) => CUSTOS[i][r]).map((i) => `${NOME_PECA[i]} (${CUSTOS[i][r]})`).join(', '))}. ${
  r === 'ouro' ? 'Com 5 Ouro você enterra 1 ponto. Vem da coleta, dos tesouros, de trocas e do banco.' : 'Vem da coleta, 1 carta sorteada por ilha sua a cada turno.'}`;

// ------------------------------------------------------------ janelas

const nCartas = (n) => `${n} ${n === 1 ? 'carta' : 'cartas'}`;

function JanelaTroca({ s, eu, agir, fechar }) {
  const parceiros = s.jogadores.filter((j) => j.id !== eu.id && podeNegociar(s, eu.id, j.id)
    && !(aliados(s, eu.id, j.id) && s.turno.trocasAliado.includes(j.id)));
  const [para, setPara] = useState(parceiros[0]?.id);
  const [da, setDa] = useState(ZERO);
  const [quer, setQuer] = useState(ZERO);
  const [ameaca, setAmeaca] = useState(false);
  const podeA = para && podeAmeacar(s, eu.id, para) && !emTratado(s, para);
  const nada = !totalCartas(da) && !totalCartas(quer);
  return (
    <Janela titulo="Negociar" fechar={fechar}>
      <div className="escolhas" role="radiogroup" aria-label="Com quem">
        {parceiros.map((j) => (
          <button key={j.id} type="button" role="radio" aria-checked={para === j.id} onClick={() => { setPara(j.id); setAmeaca(false); }}>
            <Rosto n={j.avatar} cor={COR[j.cor]} t={28} />{j.nome}<small>{nCartas(cartasDe(j))}</small>
          </button>
        ))}
      </div>
      <div className="duplo"><Contador rotulo="Você dá" valor={da} max={eu.mao} mudar={setDa} /><Contador rotulo="Você quer" valor={quer} mudar={setQuer} /></div>
      {podeA && <label className="marcar"><input type="checkbox" checked={ameaca} onChange={(e) => setAmeaca(e.target.checked)} /> Ameaçar: ele sabe que você pode atacar se recusar.</label>}
      <p className="nota">Se a troca for aceita, você não pode atacar esse capitão até o fim deste turno.</p>
      {/* .botoes: a barra que fica presa no pé da janela quando ela é mais alta que a tela */}
      <div className="botoes"><button type="button" className="forte" disabled={nada || !para} onClick={() => { agir({ tipo: 'propor', para, da, quer, ameaca: ameaca && podeA }); fechar(); }}>
        {ameaca ? 'Enviar ameaça' : 'Enviar proposta'}
      </button></div>
    </Janela>
  );
}

function JanelaBanco({ s, eu, agir, fechar }) {
  const [da, setDa] = useState(ZERO);
  const [quer, setQuer] = useState(null);
  return (
    <Janela titulo="Trocar no banco" fechar={fechar}>
      <p>2 cartas quaisquer viram 1 à sua escolha. Você pode repetir quantas vezes quiser.</p>
      <Contador rotulo="Entregue 2 cartas" valor={da} max={eu.mao} mudar={setDa} />
      <b id="banco-recebe">Receba 1 carta</b>
      <div className="escolhas" role="radiogroup" aria-labelledby="banco-recebe">
        {Object.keys(ZERO).map((r) => (
          <button key={r} type="button" role="radio" aria-checked={quer === r} disabled={!s.banco[r]} onClick={() => setQuer(r)}><Icone nome={r} />{NOME_RECURSO[r]}</button>
        ))}
      </div>
      <button type="button" className="forte" disabled={totalCartas(da) !== 2 || !quer} onClick={() => { agir({ tipo: 'banco', da, quer }); fechar(); }}>Trocar</button>
    </Janela>
  );
}

function JanelaPedagio({ eu, confirmar, fechar }) {
  const [paga, setPaga] = useState(() => maisAbundantes(eu.mao, 2));
  return (
    <Janela titulo="Cruzar a Tempestade" fechar={fechar}>
      <p>Entrar ou sair custa 2 cartas. Escolha quais entregar.</p>
      <Contador rotulo="Entregue 2 cartas" valor={paga} max={eu.mao} mudar={setPaga} />
      <button type="button" className="forte" disabled={totalCartas(paga) !== 2} onClick={() => confirmar(paga)}>Pagar e navegar</button>
    </Janela>
  );
}

const alvoInfo = (s, navio, alvo) => {
  const n = s.navios.find((x) => x.id === navio);
  const p = (ok) => (n && ok ? chanceDe(s, n, alvo) : 0); // na Névoa, o navio de uma briga distante não chega à minha visão
  if (alvo.navio != null) {
    const o = s.navios.find((x) => x.id === alvo.navio);
    if (!o) return { n, nome: 'um navio na névoa', p: 0 };
    return { n, nome: `navio de ${jogador(s, o.dono).nome}`, p: p(o), casa: o.casa, vidas: o.vidas };
  }
  const i = s.ilhas[alvo.ilha];
  return { n, nome: i.nome, p: p(i), casa: i.casas[0], ilha: i };
};

function JanelaAtaque({ s, navio, alvo, agir, fechar }) {
  const { n, nome, p, vidas, ilha } = alvoInfo(s, navio, alvo);
  const [fa, fd] = forcas(s, n, alvo);
  return (
    <Janela titulo={`Atacar ${nome}?`} fechar={fechar}>
      <p className="chance"><b>{pct(p)}</b> de chance de vencer. Empate é seu.</p>
      <p>Você: dado + {fa}. {nome[0].toUpperCase() + nome.slice(1)}: dado + {fd}. {s.evento?.id === 'polvora' ? 'Pólvora molhada: canhões não somam nesta rodada.' : 'Cada canhão seu soma 1 e melhora a chance.'}</p>
      <ul className="lista">
        <li>Se vencer: {ilha ? `a ilha passa a ser sua, vale ${ilha.id === s.vulcao ? '2 pontos' : '1 ponto'} e rende 1 carta por turno.` : vidas === 1 ? 'o navio afunda e você ganha 1 Ponto de Saque.' : 'ele perde 1 vida.'}</li>
        <li>Se perder: {n.vidas > 1 ? `seu navio perde 1 vida e fica com ${n.vidas - 1}.` : naviosDe(s, n.dono).length === 1 ? 'seu último navio afunda, você perde 1 ponto e o turno acaba.' : 'seu navio perde 1 vida e afunda.'}</li>
      </ul>
      <button type="button" className="forte perigo" onClick={() => { agir({ tipo: 'atacar', navio, alvo }); fechar(); }}>Atacar</button>
    </Janela>
  );
}

/** Tudo o que exige resposta minha. */
function Resposta({ s, eu, agir }) {
  const p = s.pendente;
  const [da, setDa] = useState(ZERO);
  const [quer, setQuer] = useState(ZERO);
  const [contra, setContra] = useState(false);
  const r = (x) => agir({ tipo: 'responder', ...x });
  /** Quanto eu tenho de cada recurso citado: "Você tem 0 Ferro e 2 Rum." */
  const tem = (c) => `Você tem ${listar(Object.keys(ZERO).filter((k) => c[k]).map((k) => `${eu.mao[k]} ${NOME_RECURSO[k]}`).join(', '))}.`;
  if (p.tipo === 'auxilio') {
    return (
      <Janela titulo="Auxílio aos náufragos"><p>Você está sem navios, ilhas e Cartas de Ponto. Escolha 1 recurso.</p>
        <div className="escolhas">{Object.keys(ZERO).map((k) => <button key={k} type="button" disabled={!s.banco[k]} onClick={() => r({ recurso: k })}><Icone nome={k} />{NOME_RECURSO[k]}</button>)}</div></Janela>
    );
  }
  if (p.tipo === 'roubar') {
    return (
      <Janela titulo={`Roubar ${p.n} cartas de quem?`}><div className="escolhas">
        {p.opcoes.map((id) => { const j = jogador(s, id); return <button key={id} type="button" onClick={() => r({ rival: id })}><Rosto n={j.avatar} cor={COR[j.cor]} t={28} />{j.nome}<small>{nCartas(cartasDe(j))}</small></button>; })}
      </div></Janela>
    );
  }
  if (p.tipo === 'tiro') {
    return (
      <Janela titulo="Qual navio leva a bala perdida?"><div className="escolhas">
        {p.opcoes.map((id) => { const n = s.navios.find((x) => x.id === id); const j = jogador(s, n.dono); return <button key={id} type="button" onClick={() => r({ navio: id })}><Rosto n={j.avatar} cor={COR[j.cor]} t={28} />{j.nome}, {coord(s, n.casa)}<small>{n.vidas} {n.vidas === 1 ? 'vida' : 'vidas'}</small></button>; })}
      </div></Janela>
    );
  }
  if (p.tipo === 'doar') {
    return (
      <Janela titulo="Ceder uma ilha?"><p>{jogador(s, p.para).nome} pediu {s.ilhas[p.ilha].nome}. O ponto da ilha vai junto.</p>
        <div className="botoes"><button type="button" onClick={() => r({ aceita: false })}>Manter comigo</button><button type="button" className="forte" onClick={() => r({ aceita: true })}>Ceder a ilha</button></div></Janela>
    );
  }
  if (p.tipo === 'troca') {
    const o = jogador(s, p.de);
    const posso = Object.keys(ZERO).every((k) => eu.mao[k] >= p.quer[k]);
    return (
      <Janela titulo={p.ameaca ? `${o.nome} está ameaçando você` : `Proposta de ${o.nome}`}>
        <div className="duplo proposta">
          <div><h3>Você recebe</h3>{totalCartas(p.da) ? <><Custo c={p.da} /><small>{tem(p.da)}</small></> : <span>Nada, só a paz</span>}</div>
          <div><h3>Você entrega</h3>{totalCartas(p.quer) ? <><Custo c={p.quer} /><small>{tem(p.quer)}</small></> : <span>Nada</span>}</div>
        </div>
        {!posso && <p className="aviso">Você não tem as cartas pedidas.</p>}
        <p className="nota">Aceitar cria um tratado: {jogador(s, s.turno.jogador).id === eu.id ? 'você não poderá atacar' : 'você não poderá ser atacado por'} {o.nome} até o fim deste turno.</p>
        {contra && <div className="duplo"><Contador rotulo="Você dá" valor={da} max={eu.mao} mudar={setDa} /><Contador rotulo="Você quer" valor={quer} mudar={setQuer} /></div>}
        <div className="botoes">
          <button type="button" onClick={() => r({ aceita: false })}>Recusar</button>
          {p.vezes < 4 && (contra
            ? <button type="button" className="forte" disabled={!totalCartas(da) && !totalCartas(quer)} onClick={() => r({ contra: { da, quer } })}>Enviar contraproposta</button>
            : <button type="button" onClick={() => setContra(true)}>Contrapropor</button>)}
          {!contra && <button type="button" className="forte" disabled={!posso} onClick={() => r({ aceita: true })}>Aceitar</button>}
        </div>
      </Janela>
    );
  }
  const a = alvoInfo(s, p.navio, p.alvo);
  if (p.etapa === 'resposta') {
    return (
      <Janela titulo={`${jogador(s, p.defensor).nome} oferece suborno`}><p>Você recebe:</p><Custo c={p.da} />
        <p className="nota">Se aceitar, o ataque é cancelado e há tratado até o fim do turno.</p>
        <div className="botoes"><button type="button" className="perigo" onClick={() => r({ aceita: false })}>Recusar</button><button type="button" className="forte" onClick={() => r({ aceita: true })}>Aceitar suborno</button></div></Janela>
    );
  }
  return (
    <Janela titulo={`${jogador(s, p.atacante).nome} vai atacar ${a.ilha ? a.ilha.nome : 'seu navio'}`}>
      {p.vezes > 0 && <p className="aviso">{jogador(s, p.atacante).nome} recusou a oferta. Ofereça mais ou defenda.</p>}
      <p className="chance"><b>{pct(a.p)}</b> de chance de o ataque vencer. Se vencer, {a.ilha ? `você perde ${a.ilha.nome} e ${a.ilha.id === s.vulcao ? '2 pontos' : '1 ponto'}.` : `seu navio em ${coord(s, a.casa)} ${a.vidas === 1 ? 'afunda.' : `perde 1 vida e fica com ${a.vidas - 1}.`}`}</p>
      <p className="nota">Você pode oferecer cartas para ele desistir. Se ele aceitar, fica com as cartas e não ataca você até o fim do turno. Se recusar, você não perde nada.</p>
      <Contador rotulo="Oferecer suborno" valor={da} max={eu.mao} mudar={setDa} />
      <div className="botoes"><button type="button" className="perigo" onClick={() => r({ da: ZERO })}>Defender sem pagar</button><button type="button" className="forte" disabled={!totalCartas(da)} onClick={() => r({ da })}>Oferecer</button></div>
    </Janela>
  );
}

function Naufrago({ s, eu, agir, apagado, negociaCom, setJanela }) {
  const [confirma, setConfirma] = useState(null); // as duas saídas sem volta pedem um "sim"
  const minhas = ilhasDe(s, eu.id);
  if (!s.turno.tentou) {
    return <><p className="dica"><b>Você está sem navios.</b> Role 2 dados: se der dupla (1 chance em 6), você ganha um navio de graça.</p><button type="button" className="forte" onClick={() => agir({ tipo: 'tentarSorte' })}>Tentar a sorte</button></>;
  }
  const dados = s.diario.findLast((d) => d.tipo === 'sorte' && d.quem === eu.id)?.dados;
  const resgatar = (a) => agir({ tipo: 'resgatar', ...a });
  const ponto = { como: 'ponto', titulo: 'Devolver 1 Ponto de Saque?', texto: 'O navio novo vale 1 ponto, então seu placar não muda.', sim: 'Devolver' };
  return (
    <><p className="dica"><b>{dados ? `Saíram ${dados[0]} e ${dados[1]}: não deu dupla.` : 'Não deu dupla.'}</b> Para voltar ao mar agora com um navio novo, de 3 vidas e sem peças, escolha uma forma de pagar. Ou encerre o turno e tente a dupla na próxima vez.</p>
      <div className="fileira saidas">
        <button type="button" {...apagado(!podePagar(eu.mao, 'navio') && `Pagar o navio: ${falta(eu.mao, 'navio').replace('F', 'f')}`, () => resgatar({ como: 'custo' }))}>Pagar o navio <Custo c={CUSTOS.navio} /></button>
        <button type="button" {...apagado(eu.mao.ouro < 5 && `Pagar em ouro: você tem ${eu.mao.ouro} de 5 Ouro.`, () => resgatar({ como: 'ouro' }))}>Pagar em ouro <Custo c={{ ouro: 5 }} /></button>
        <button type="button" {...apagado(!eu.saque && 'Você não tem Carta de Ponto de Saque.', () => setConfirma(ponto))}>Devolver 1 Ponto de Saque <Icone nome="saque" t={18} /></button>
        {minhas.map((i) => (
          <button key={i.id} type="button" onClick={() => setConfirma({ como: 'ilha', ilha: i.id, titulo: `Abrir mão de ${i.nome}?`, texto: `Você perde ${i.id === s.vulcao ? '2 pontos' : '1 ponto'} e a carta que ela rende. O navio novo vale 1 ponto.`, sim: 'Abrir mão' })}>Abrir mão de {i.nome} <Icone nome="ilha" t={18} /></button>
        ))}
        {!minhas.length && <button type="button" {...apagado('Você não tem ilha para abrir mão.')}>Abrir mão de uma ilha</button>}
        {confirma && (
          <Janela titulo={confirma.titulo} fechar={() => setConfirma(null)}><p>{confirma.texto}</p>
            <div className="botoes"><button type="button" onClick={() => setConfirma(null)}>Voltar</button><button type="button" className="forte" onClick={() => { setConfirma(null); resgatar({ como: confirma.como, ilha: confirma.ilha }); }}>{confirma.sim}</button></div></Janela>
        )}
        {negociaCom && <button type="button" onClick={() => setJanela({ tipo: 'troca' })}>Negociar</button>}
        {podeBanco(s, eu.id) && <button type="button" onClick={() => setJanela({ tipo: 'banco' })}>Trocar 2 por 1</button>}
        {podePagar(eu.mao, 'enterrar') && <button type="button" onClick={() => agir({ tipo: 'enterrar' })}>Enterrar <Custo c={CUSTOS.enterrar} /></button>}
      </div>
      <button type="button" className="forte" onClick={() => agir({ tipo: 'passar' })}>Encerrar turno</button></>
  );
}

// ------------------------------------------------------------ mesa

/** Quem assiste não tem mão nem vez. */
const PLATEIA = { id: null, mao: null, saque: 0 };

/**
 * Sem `eu`, a mesa vira plateia (espectador e replay). `guia` é a casa que o tutorial quer mostrar.
 * `guardada`: a partida fica salva em "Continuar partida" (só a local), então a Ajuda pode oferecer o tutorial.
 */
export default function Mesa({ s, eu: euId = null, agir: enviar, ocupado, prazo, cobrar, conversa, novidades = 0, aoSair, rodape, erroExterno, fimExtra, guia, guardada, aoEsperar }) {
  const emPe = useEmPe();
  const assistindo = euId == null;
  const eu = jogador(s, euId) || PLATEIA;
  const cores = useMemo(() => Object.fromEntries(s.jogadores.map((j) => [j.id, COR[j.cor]])), [s.jogadores]);
  const decide = quemDecide(s);
  const minha = !assistindo && decide === euId && !ocupado;
  const meuTurno = s.turno.jogador === euId && minha && !s.pendente;
  const [sel, setSel] = useState(null);
  const [modo, setModo] = useState(null); // 'navio' = escolhendo onde lançar
  const [janela, setJanela] = useState(null);
  const [aba, setAba] = useState(null); // 'diario' | 'conversa' | 'regras'
  const [zoom, setZoom] = useState(1);
  const [ilhaInicial, setIlhaInicial] = useState(null);
  const [erro, setErro] = useState('');
  const [porque, setPorque] = useState(''); // motivo de um botão apagado; ocupa o lugar da dica até a próxima ação
  const [filme, fimDoFilme] = useCinema(s, euId);
  const [acont, dispensar] = useAcontecimentos(s, euId, Boolean(filme));
  // Enquanto passa um vídeo meu ou um cartão espera o meu toque, a IA local não joga por baixo.
  const parado = Boolean(filme || acont?.espera);
  useEffect(() => { aoEsperar?.(parado); return () => aoEsperar?.(false); }, [parado, aoEsperar]);
  const [noticia, limparNoticia] = useNoticia(s, euId, eu.mao);
  const gosto = useAjustes();
  const noMapa = useDadosNoMapa();
  const rolando = useRolando(s, noMapa);
  useSons(s, euId, noMapa);
  const naMao = useVoo(eu.mao, Boolean(filme || acont?.espera)) || eu.mao; // o número de cada monte só sobe quando a carta pousa
  const agora = useAgora(Boolean(prazo || s.terminaEm) && !s.fim);
  const palco = useRef(null);

  const agir = async (a) => {
    setErro('');
    setPorque('');
    limparNoticia();
    setModo(null);
    try { await enviar(a); } catch (e) { setErro(e.message || 'A jogada não foi aceita.'); }
  };

  const frota = naviosDe(s, euId);
  const navio = frota.find((n) => n.id === sel) || (meuTurno ? frota[0] : null);
  const mov = meuTurno && navio ? movimentosDe(s, navio) : 0;
  const passos = useMemo(() => {
    if (!mov) return null;
    const m = alcance(s, navio.casa, { max: mov, cartas: cartasDeTravessia(eu) });
    m.origem = navio.casa;
    return m;
  }, [s, navio, mov, eu.mao]);
  const passosVisiveis = useMemo(() => { if (!passos) return null; const m = new Map(passos); m.delete(passos.origem); return m; }, [passos]);
  const alvos = meuTurno && navio ? alvosDe(s, navio) : [];
  const xs = meuTurno && navio ? tesourosDe(s, navio) : [];
  const escolhendo = s.fase === 'escolha' && minha;
  const iniciais = escolhendo ? s.ilhas.filter((i) => i.caveiras === 1 && !i.dono) : [];
  const casasAlvo = escolhendo ? iniciais.flatMap((i) => i.casas)
    : alvos.map((a) => (a.navio != null ? s.navios.find((n) => n.id === a.navio).casa : s.ilhas[a.ilha].casas[0]));
  const livres = modo === 'navio' ? casasParaNavio(s, euId) : [];

  const irPara = (casa) => {
    const c = caminho(passos, casa);
    let antes = navio.casa;
    const cruza = c.filter((x) => { const r = naTempestade(s, antes) !== naTempestade(s, x); antes = x; return r; }).length;
    if (cruza === 1 && eu.capitao !== 'tempestade') setJanela({ tipo: 'pedagio', confirmar: (paga) => { setJanela(null); agir({ tipo: 'mover', navio: navio.id, caminho: c, paga }); } });
    else agir({ tipo: 'mover', navio: navio.id, caminho: c });
  };

  const tocar = (casa) => {
    if (escolhendo) { const i = iniciais.find((x) => x.casas.includes(casa) || x.portos.includes(casa)); if (i) setIlhaInicial(i.id); return; }
    if (!meuTurno) return;
    setPorque('');
    if (livres.includes(casa)) { agir({ tipo: 'construir', item: 'navio', casa }); return; }
    setModo(null);
    const k = casasAlvo.indexOf(casa);
    if (k >= 0) { setJanela({ tipo: 'ataque', alvo: alvos[k] }); return; }
    const meu = frota.find((n) => n.casa === casa);
    if (meu) { setSel(meu.id); return; }
    if (passosVisiveis?.has(casa)) irPara(casa);
  };

  // Leva a vista até o navio escolhido, a cada troca de navio ou de zoom e quando a vez vira minha (não entre rivais).
  const foco = (escolhendo && s.ilhas[ilhaInicial]?.portos[0]) || (guia ?? null);
  const vezMinha = s.turno.jogador === euId;
  const eraMinha = useRef(vezMinha);
  useEffect(() => {
    const el = palco.current;
    const acabou = eraMinha.current && !vezMinha;
    eraMinha.current = vezMinha;
    if (!el || !navio || acabou || el.querySelector('.tabuleiro-caixa.livre')) return; // na Vista 3D quem anda é a câmera: rolar a página tiraria a batalha da tela
    el.querySelector(`[data-casa="${navio.casa}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: querCalma() ? 'auto' : 'smooth' });
  }, [zoom, navio?.id, vezMinha]); // eslint-disable-line react-hooks/exhaustive-deps

  const tempoAcabou = !assistindo && s.terminaEm && !s.fim && agora >= s.terminaEm;
  // Repete a cada 3 s enquanto o servidor não encerrar: ele pode recusar (relógio adiantado, mesa mudou).
  const pedirFim = tempoAcabou ? Math.floor((agora - s.terminaEm) / 3000) : -1;
  useEffect(() => { if (pedirFim >= 0 && !ocupado && s.fase !== 'escolha') Promise.resolve(enviar({ tipo: 'tempoEsgotado' })).catch(() => {}); }, [pedirFim]); // eslint-disable-line react-hooks/exhaustive-deps

  // Perdeu a vez com uma janela de ação aberta: ela não vale mais nem deve reabrir no próximo turno.
  useEffect(() => { if (s.turno.jogador !== euId) setJanela(null); }, [s.turno.jogador, euId]);

  // O motivo de um botão apagado não pode ficar no lugar da dica de quem espera a vez: qualquer novidade na mesa o limpa.
  useEffect(() => setPorque(''), [s.seq]);
  // O botão focado sumiu (começou, encerrou, dispensou o cartão) e o foco caiu na página: volta ao botão principal.
  useEffect(() => {
    if (document.activeElement === document.body) document.querySelector('.convés .forte')?.focus({ preventScroll: true });
  }, [meuTurno, acont?.seq]);
  /** Botão que não vale continua focável: o toque (ou Enter) escreve o motivo no lugar da dica. */
  const apagado = (motivo, fazer) => (motivo ? { 'aria-disabled': true, onClick: () => setPorque(motivo) } : { onClick: fazer });
  const peca = (item, campo, rotulo) => {
    const cheio = navio && navio[campo] >= LIMITES[campo];
    const motivo = cheio ? (campo === 'vidas' ? 'Este navio está inteiro.' : 'Este navio já tem os 2.') : !podePagar(eu.mao, item) && falta(eu.mao, item);
    return (
      <button type="button" {...apagado(motivo && `${EFEITO[item]} ${motivo}`, () => agir({ tipo: 'construir', item, navio: navio?.id }))}>
        <Icone nome={item} t={20} /><span>{rotulo}</span>{cheio ? <small>{campo === 'vidas' ? 'inteiro' : '2 de 2'}</small> : <Custo c={CUSTOS[item]} />}
      </button>
    );
  };
  const semNavio = !meuTurno ? '' : frota.length >= LIMITES.navios ? 'Você já tem 3 navios.' : !podePagar(eu.mao, 'navio') ? falta(eu.mao, 'navio')
    : !casasParaNavio(s, euId).length && 'Não há porto seu livre nem casa livre ao lado de um navio seu.';
  /** Por que o navio selecionado não tem o que atacar, com as mesmas condições de `alvosDe` no motor. */
  const semAlvo = () => {
    const ilha = s.ilhas.find((i) => i.tipo === 'recurso' && i.dono !== euId && i.portos.includes(navio.casa));
    const perto = s.navios.filter((o) => o.dono !== euId && interagem(s, navio.casa, o.casa));
    if (navio.atacou.some((k) => k === `i${ilha?.id}` || perto.some((o) => k === `n${o.id}`))) return 'Este navio já atacou este alvo neste turno.';
    const paz = [ilha?.dono, ...perto.map((o) => o.dono)].find((id) => id && !aliados(s, id, euId) && emTratado(s, id));
    if (paz) return `Você está em paz com ${jogador(s, paz).nome} até o fim deste turno, porque vocês fecharam um acordo.`;
    if (ilha && s.evento?.id === 'patrulha') return 'A Patrulha da Coroa proíbe atacar ilhas nesta rodada.';
    return 'Para atacar, pare na âncora de uma ilha que não é sua ou encoste em um navio rival.';
  };
  const negociaCom = meuTurno && (s.fase === 'livre' || (s.fase === 'naufrago' && s.turno.tentou))
    && s.jogadores.some((j) => j.id !== euId && podeNegociar(s, euId, j.id) && !(aliados(s, euId, j.id) && s.turno.trocasAliado.includes(j.id)));
  const ilhaAliada = meuTurno && navio && s.fase === 'livre' && !naTempestade(s, navio.casa)
    && s.ilhas.find((i) => i.dono && i.dono !== euId && aliados(s, i.dono, euId) && i.portos.includes(navio.casa));

  const dica = () => {
    if (s.fim) return assistindo ? <b>{s.diario.at(-1)?.texto}</b> : null;
    const quem = jogador(s, decide);
    if (escolhendo) return <><b>Escolha onde começar.</b> Toque em uma ilha de 1 caveira. Perto de outras ilhas e longe da Tempestade é melhor.</>;
    if (!minha) {
      const ult = s.diario.at(-1);
      if (ult?.tipo === 'turno' && !s.pendente) return ult.texto; // o texto do motor já começa com "Vez de X."
      const p = s.pendente;
      if (p) { // a última linha do diário não tem a ver com a espera: diz o que está pendente
        const de = (id, meu) => (id === euId ? meu : `de ${jogador(s, id).nome}`);
        const ataque = p.tipo === 'suborno' && `${p.atacante === euId ? 'seu ataque' : `ataque ${de(p.atacante)}`} a ${alvoInfo(s, p.navio, p.alvo).nome}`;
        return <b>{quem.nome} {p.tipo === 'troca' ? `avalia a proposta ${de(p.de, 'que você fez')}` : p.tipo === 'doar' ? `decide se cede ${s.ilhas[p.ilha].nome}`
          : !ataque ? 'está fazendo uma escolha' : p.etapa === 'resposta' ? `decide se aceita o suborno ${de(p.defensor, 'que você ofereceu')} para desistir do ataque` : `decide se oferece suborno pelo ${ataque}`}.</b>;
      }
      return <><b>{s.fase === 'escolha' ? `${quem.nome} escolhe uma ilha` : `Vez de ${quem.nome}`}.</b> {ult && !noticia.includes(ult.texto) && ult.texto}</>;
    }
    if (s.pendente) {
      const p = s.pendente;
      const o = jogador(s, p.tipo === 'troca' ? p.de : p.tipo === 'doar' ? p.para : p.etapa === 'resposta' ? p.defensor : p.atacante);
      return o ? <><b>{o.nome} espera sua resposta.</b> Responda na janela.</> : <b>Faça sua escolha na janela.</b>;
    }
    if (modo === 'navio') return <><b>Onde lançar o navio?</b> Toque em uma casa marcada.</>;
    if (s.fase === 'antes') return <><b>Sua vez.</b> Role o dado para navegar.<span className="tambem"> Navio ou mastro comprados antes do dado já andam neste turno; o resto pode ser comprado depois.</span></>;
    const tirou = !noticia.startsWith('Saiu 1') && <b>Você tirou {s.turno.dado}.</b>; // a notícia do 1 já disse o número
    const casas = (n) => `${n} ${n === 1 ? 'casa' : 'casas'}`;
    // O dado é um só para a frota; o mastro é de cada navio.
    if (mov) return <>{tirou} {frota.length < 2 ? `Este navio ainda anda ${casas(mov)}`
      : `${s.turno.pontos ? `O dado ainda dá ${casas(s.turno.pontos)} para a frota toda` : 'Os movimentos do dado acabaram'}. O navio selecionado ainda anda ${casas(mov)}`}: toque em um ponto claro.<span className="tambem acoes"> Você também pode atacar, cavar, negociar, construir ou encerrar.</span></>;
    // Os mesmos motivos que o motor dá em `mover`.
    if (navio?.parado) return s.gelo?.includes(navio.casa) ? 'Este navio encalhou no gelo e só navega no próximo turno.' : !noticia.includes('só navega no próximo turno') && 'Este navio foi lançado depois do dado e só navega no próximo turno.';
    return <>{tirou} Os movimentos do dado acabaram.{sobra > 0 && ' Outro navio seu ainda anda com o mastro.'}</>;
  };
  const sobra = Math.max(0, ...frota.map((n) => movimentosDe(s, n)));
  const antesDoDado = s.fase === 'antes' && 'Role o dado primeiro.';
  const banco = meuTurno && s.fase === 'livre' && podeBanco(s, euId);

  return (
    <div className={`mesa ${emPe ? 'em-pe' : ''}`}>
      <ol className="placar" aria-label="Placar">
        {s.jogadores.map((j) => {
          const t = pontosDoLado(s, j.id);
          return (
            <li key={j.id} className={j.id === decide ? 'vez' : ''} style={{ '--cor': COR[j.cor] }}>
              <Rosto n={j.avatar} cor={COR[j.cor]} t={34} />
              <span className="quem"><b>{gosto.marcas && `${s.jogadores.indexOf(j) + 1}. `}{j.id === euId ? 'Você' : j.nome}</b>
                <small><Icone nome="navio" t={14} />{j.frota ?? naviosDe(s, j.id).length}<span className="sr"> {(j.frota ?? naviosDe(s, j.id).length) === 1 ? 'navio' : 'navios'}, </span><Icone nome="ilha" t={14} />{ilhasDe(s, j.id).length}<span className="sr"> {ilhasDe(s, j.id).length === 1 ? 'ilha' : 'ilhas'}, </span><Icone nome="saque" t={14} />{j.saque}<span className="sr"> {j.saque === 1 ? 'Ponto' : 'Pontos'} de Saque, </span><Icone nome="carta" t={14} />{cartasDe(j)}<span className="sr"> {cartasDe(j) === 1 ? 'carta' : 'cartas'} na mão</span></small></span>
              <strong aria-label={`${t} de ${s.meta} pontos`}>{t}<small>/{s.meta}</small></strong>
              {s.equipes > 0 && <em className="equipe">Equipe {j.equipe + 1}: {pontos(s, j.id)} seus</em>}
              <i style={{ width: `${Math.min(100, (t / s.meta) * 100)}%` }} />
              {emTratado(s, j.id) && j.id !== euId && <span className="selo"><span>em </span>paz</span>}
              <button type="button" className="limpo conta-pontos" aria-label={`De onde vêm os pontos de ${j.id === euId ? 'Você' : j.nome}`} onClick={() => setAba('pontos')} />
            </li>
          );
        })}
      </ol>

      <section className="palco" ref={palco}>
        <div style={{ width: `${zoom * 100}%`, height: zoom > 1 ? 'auto' : '100%' }}>
          <Tabuleiro s={s} cores={cores} eu={euId} deitado={emPe && s.colunas > linhasDe(s)} selecionado={navio?.id} passos={modo || rolando ? null : passosVisiveis}
            alvos={casasAlvo} xs={xs} livres={livres} aoTocar={tocar} foco={foco} />
        </div>
      </section>
      <div className="ferramentas">
        <button type="button" onClick={() => setZoom(zoom === 1 ? 1.7 : zoom === 1.7 ? 2.6 : 1)} aria-label="Mudar o zoom do mapa">{zoom === 1 ? 'Ampliar' : zoom === 1.7 ? 'Ampliar mais' : 'Ver tudo'}</button>
        {gosto.tresD && <button type="button" aria-pressed={Boolean(gosto.vista)} onClick={() => ajustar({ vista: !gosto.vista })} title={gosto.vista ? 'Voltar ao mapa visto de cima' : 'Girar e aproximar o mapa em 3D'}>{gosto.vista ? 'Vista de cima' : 'Vista 3D'}</button>}
        <button type="button" aria-pressed={aba === 'diario'} onClick={() => setAba('diario')}>Diário</button>
        {conversa && <button type="button" onClick={() => setAba('conversa')}>Conversa{novidades > 0 && <b className="conta">{novidades}<span className="sr"> {novidades === 1 ? 'recado novo' : 'recados novos'}</span></b>}</button>}
        <button type="button" onClick={() => setAba('regras')}>Ajuda</button>
        <button type="button" onClick={() => setAba('ajustes')}>Ajustes</button>
        {s.terminaEm && !s.fim && <span className="tempo">Fim em {relogio(s.terminaEm - agora)}</span>}
        {prazo && !s.fim && (agora < prazo ? <span className="tempo">Jogada: {relogio(prazo - agora)}</span>
          : cobrar && decide !== euId && <button type="button" className="forte" onClick={cobrar}>Seguir sem esperar</button>)}
        <button type="button" onClick={aoSair}>Sair</button>
      </div>

      {acont && !filme && <Acontecimento key={acont.seq} d={acont} s={s} eu={euId} dispensar={dispensar} noMapa={noMapa} />}

      <section className="convés" aria-label={assistindo ? 'O que está acontecendo' : 'Suas ações'}>
        {/* Só este miolo rola: o botão principal fica embaixo, fora dele, e não cobre nada. */}
        <div className="rola">
        {!assistindo && <div className="mao" role="group" aria-label={`Suas cartas (${totalCartas(eu.mao)})`}>
          <small aria-hidden="true">Suas cartas ({totalCartas(naMao)})</small>
          {Object.keys(ZERO).map((r) => <button key={r} type="button" className={r} aria-label={`${eu.mao[r]} ${NOME_RECURSO[r]}`} onClick={() => setPorque(paraQue(r))}><Icone nome={r} t={24} /><b>{naMao[r]}</b><small>{NOME_RECURSO[r]}</small></button>)}
        </div>}
        <Bordo s={s} eu={euId} />
        {(erro || erroExterno) && <p className="aviso" role="alert">{erro || erroExterno}</p>}
        {rolando ? <p className="dica"><b>Rolando…</b></p> : s.fase === 'naufrago' && meuTurno
          ? <>{(porque || noticia) && <p className="dica noticia" aria-live="polite">{porque || noticia}</p>}<Naufrago s={s} eu={eu} agir={agir} apagado={apagado} negociaCom={negociaCom} setJanela={setJanela} /></>
          : <p className="dica" aria-live="polite">{noticia && !porque && <span className="noticia">{noticia} </span>}{porque || dica()}</p>}

        {meuTurno && s.fase !== 'naufrago' && s.fase !== 'escolha' && (
          <>
            {frota.length > 1 && (
              <div className="frota" role="radiogroup" aria-label="Navio selecionado">
                {frota.map((n, i) => <button key={n.id} type="button" role="radio" aria-checked={navio?.id === n.id} onClick={() => { setPorque(''); setSel(n.id); }}>Navio {i + 1}<small>{coord(s, n.casa)}, {n.vidas} {n.vidas === 1 ? 'vida' : 'vidas'}</small></button>)}
              </div>
            )}
            {/* As quatro ações ficam sempre à vista: a que não vale fica apagada e o toque diz o motivo. */}
            <div className="fileira agora">
              {alvos.map((a) => { const i = alvoInfo(s, navio.id, a); return <button key={JSON.stringify(a)} type="button" className="perigo" aria-label={`Atacar ${i.nome} (${pct(i.p)})`} onClick={() => setJanela({ tipo: 'ataque', alvo: a })}>Atacar {pct(i.p)}<small>{i.nome}</small></button>; })}
              {!alvos.length && <button type="button" {...apagado(antesDoDado || (navio ? semAlvo() : 'Você está sem navios.'))}>Atacar</button>}
              <button type="button" className={xs.length ? 'ouro' : ''} {...apagado(!xs.length && (antesDoDado || 'Para cavar, leve o navio até a casa de um X. Se o X estiver em terra, pare ao lado dele.'), () => agir({ tipo: 'cavar', navio: navio.id, x: xs[0] }))}>{xs.length ? 'Cavar o tesouro' : 'Cavar'}</button>
              {ilhaAliada && <button type="button" onClick={() => agir({ tipo: 'pedirIlha', ilha: ilhaAliada.id })}>Pedir {ilhaAliada.nome}</button>}
              <button type="button" {...apagado(!negociaCom && (antesDoDado || 'Para negociar, encoste em um navio rival, pare no porto de uma ilha dele ou no porto de uma Ilha Mercante.'), () => setJanela({ tipo: 'troca' }))}>Negociar</button>
              <button type="button" {...apagado(!banco && (antesDoDado || 'O banco troca 2 cartas suas por 1 à sua escolha. Só funciona com o navio no porto de uma Ilha Mercante, a ilha do barril e da tenda.'), () => setJanela({ tipo: 'banco' }))}>{banco ? 'Trocar 2 por 1' : 'Banco 2 por 1'}</button>
            </div>
            {navio && <p className="nota ficha-navio">Navio em {coord(s, navio.casa)}: {navio.vidas} de 3 vidas, {navio.canhoes} de 2 canhões, {navio.mastros} de 2 mastros.</p>}
            <div className="estaleiro">
              <button type="button" aria-pressed={modo === 'navio'} {...apagado(semNavio && `${EFEITO.navio} ${semNavio}`, () => { setPorque(''); setModo(modo ? null : 'navio'); })}>
                <Icone nome="navio" t={20} /><span>Navio</span>{frota.length >= LIMITES.navios ? <small>3 de 3</small> : <Custo c={CUSTOS.navio} />}</button>
              {peca('canhao', 'canhoes', 'Canhão')}{peca('mastro', 'mastros', 'Mastro')}{peca('vida', 'vidas', 'Vida')}
              <button type="button" {...apagado(!podePagar(eu.mao, 'enterrar') && `${EFEITO.enterrar} Você tem ${eu.mao.ouro} de 5 Ouro. ${DE_ONDE}`, () => agir({ tipo: 'enterrar' }))}><Icone nome="saque" t={20} /><span>Enterrar</span><Custo c={CUSTOS.enterrar} /></button>
            </div>
          </>
        )}
        {rodape}
        </div>
        {escolhendo && ilhaInicial != null && s.ilhas[ilhaInicial] && (
          <button type="button" className="forte" onClick={() => agir({ tipo: 'escolherIlha', ilha: ilhaInicial })}>Começar em {s.ilhas[ilhaInicial].nome}</button>
        )}
        {meuTurno && s.fase !== 'naufrago' && s.fase !== 'escolha' && (s.fase === 'antes'
          ? <button type="button" className="forte" onClick={() => agir({ tipo: 'rolar' })}>Rolar o dado</button>
          : <button type="button" className="forte" onClick={() => agir({ tipo: 'passar' })}>Encerrar turno{sobra > 0 && <small>({sobra === 1 ? 'sobra 1 movimento' : `sobram ${sobra} movimentos`})</small>}</button>)}
      </section>

      {minha && s.pendente && !acont && <Resposta key={s.seq} s={s} eu={eu} agir={agir} />}
      {janela?.tipo === 'ataque' && navio && alvos.some((a) => a.navio === janela.alvo.navio && a.ilha === janela.alvo.ilha) && <JanelaAtaque s={s} navio={navio.id} alvo={janela.alvo} agir={agir} fechar={() => setJanela(null)} />}
      {janela?.tipo === 'troca' && <JanelaTroca s={s} eu={eu} agir={agir} fechar={() => setJanela(null)} />}
      {janela?.tipo === 'banco' && <JanelaBanco s={s} eu={eu} agir={agir} fechar={() => setJanela(null)} />}
      {janela?.tipo === 'pedagio' && <JanelaPedagio eu={eu} confirmar={janela.confirmar} fechar={() => setJanela(null)} />}
      {aba === 'diario' && <Janela titulo="Diário de bordo" fechar={() => setAba(null)}><ol className="diario">{[...s.diario].reverse().map((d) => <li key={d.seq} style={{ '--cor': COR[jogador(s, d.quem)?.cor] || '#7d97a5' }}>{seu(d.tipo === 'turno' && d.quem === euId ? d.texto.replace(`Vez de ${eu.nome}.`, 'Sua vez.') : d.texto)}</li>)}</ol></Janela>}
      {aba === 'conversa' && <Janela titulo="Conversa da mesa" fechar={() => setAba(null)}>{conversa}</Janela>}
      {aba === 'pontos' && (
        <Janela titulo="Pontos" fechar={() => setAba(null)}>
          <ul className="lista">
            {s.jogadores.map((j) => {
              const [t, n] = [pontos(s, j.id), j.frota ?? naviosDe(s, j.id).length];
              return (
                <li key={j.id}><b>{j.id === euId ? 'Você' : j.nome}:</b> {t} de {s.meta} pontos = {n} de navios + {t - n - j.saque} de ilhas + {j.saque} de Pontos de Saque.
                  {s.equipes > 0 && ` Com a equipe: ${pontosDoLado(s, j.id)}.`} {j.id === euId ? `Faltam ${Math.max(0, s.meta - pontosDoLado(s, j.id))}.` : `Tem ${nCartas(cartasDe(j))} na mão.`}</li>
              );
            })}
          </ul>
          <p className="nota">Você ganha ponto com cada navio no mar, cada ilha conquistada, cada navio rival afundado e cada 5 Ouro enterrados. Vence quem chegar a {s.meta}.{s.vulcao != null && ' A Ilha do Vulcão vale 2 pontos.'}</p>
        </Janela>
      )}
      {aba === 'regras' && (
        <Janela titulo="Ajuda" className="larga" fechar={() => setAba(null)}>
          <div className="regras">
            <h3>Seu turno em 4 passos</h3>
            <ol><li>Suas ilhas rendem cartas.</li><li>Construa, se quiser.</li><li>Role o dado.</li><li>Navegue, ataque, cave, negocie e construa na ordem que quiser. Depois encerre o turno.</li></ol>
            <h3>O que é cada coisa no mapa</h3>
            <ul>{[...NO_MAPA, s.vulcao != null && 'Vulcão: vale 2 pontos. Quando sai 6 no dado, navio encostado perde 1 vida.'].filter(Boolean).map((x) => <li key={x}><b>{x.split(':')[0]}:</b>{x.slice(x.indexOf(':') + 1)}</li>)}</ul>
            <h3>Peças</h3>
            <ul>{Object.values(EFEITO).map((x) => <li key={x}><b>{x.split(':')[0]}:</b>{x.slice(x.indexOf(':') + 1)}</li>)}</ul>
            {guardada && !s.fim && <p><Link to="/tutorial">Aprender jogando (tutorial)</Link>. Sua partida fica guardada em Continuar partida até você começar outra.</p>}
            <details><summary>Regras completas</summary><Regras embutida /></details>
          </div>
        </Janela>
      )}
      {aba === 'ajustes' && (
        <Janela titulo="Ajustes" fechar={() => setAba(null)}>
          <Controles />
        </Janela>
      )}
      {filme && <Cinema nome={filme} aoFim={fimDoFilme} />}
      {s.fim && !acont && !assistindo && !filme && (
        <Janela titulo={s.fim.vencedores.includes(euId) ? 'Vitória!' : 'Fim de partida'}>
          <p>{s.diario.at(-1).texto}{s.fim.motivo === 'tempo' ? ' O tempo acabou.' : ''}</p>
          <ol className="final">{[...s.fim.placar].sort((a, b) => b.pontos - a.pontos).map((x) => { const j = jogador(s, x.id); return <li key={x.id}><Rosto n={j.avatar} cor={COR[j.cor]} />{j.nome}<b>{x.pontos}</b></li>; })}</ol>
          {fimExtra}
          <div className="botoes"><button type="button" className={fimExtra ? '' : 'forte'} onClick={aoSair}>Voltar ao porto</button></div>
        </Janela>
      )}
    </div>
  );
}
