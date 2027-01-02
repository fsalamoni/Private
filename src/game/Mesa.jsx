/**
 * A mesa de jogo. Recebe a visão do jogador e uma função `agir(acao)`;
 * não sabe se a partida é local ou online.
 */
import { Link } from 'react-router-dom';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TESOUROS } from '../engine/data.js';
import { COROAS, modoVitoria, VITORIAS } from '../engine/modos.js';
import { faltaPara, naUnidade, objetivoDe, podioDe, progresso } from '../engine/vitoria.js';
import { chanceDaBatalha, custosDe, efeitoCanhao, efeitoCaveira, limitesDe, NOME_PECA, porDados } from '../engine/regras.js';
import {
  alcance, aliados, alvosDe, caminho, cartasDe, cartasDeTravessia, casasParaNavio, chanceDe, coord, emTratado, ilhasDe, interagem, jogador, maisAbundantes,
  empateDoAtaque, forcas, movimentosDe, naTempestade, naviosDe, podeAmeacar, podeBanco, podeNegociar, podePagar, pontos, pontosDoLado, quemDecide, tesourosDe, textoCartas, totalCartas,
  linhasDe,
} from '../engine/engine.js';
import { ComoEstaOMar, legendaDosModos, nomeDoNavio, premioDe, rendeDe } from './Modos.jsx';
import { Bordo, COR, Emblema, Quadro } from './Variedade.jsx';
import { medidas } from './grade.js';
import Tabuleiro, { Ancora, Caveira } from './Tabuleiro.jsx';
import Cinema, { useCinema } from './Cinema.jsx';
import { Arte, CartaEvento, CartaMissao, CartaPonto, CartaRecurso, carregarArtes, CartaTesouro, Lacre, Verso } from './cartas.jsx';
import { Custo, Dado as FaceDado, Dado3D, Icone, Janela, NOME_RECURSO, Regua, Rosto, Traco } from './pecas.jsx';
import { Bandeira, Cartaz, Papel } from './visuais.jsx';
import { peleDe, useDadosNoMapa } from './dados.js';
import { proximo, useLupa } from './lupa.js';
import { prognostico } from './prognostico.js';
import { ajustar, musica, querCalma, semCartas, tocar, useAjustes, vibrar } from './som.js';
import { Controles } from '../pages/Ajustes.jsx';
import Regras from '../pages/Regras.jsx';

const pct = (x) => `${Math.round(x * 100)}%`;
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
  posse: () => tocar('bandeira'),
  carga: () => tocar('moeda', 900),
  fora: () => tocar('afundou', 1000),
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
  const origem = useRef(mao); // a mão de antes do voo que está no ar
  const [vista, setVista] = useState(mao);
  useLayoutEffect(() => {
    if (pausado) { // o que saiu da mão aparece já; o que entrou espera o voo
      const volta = pular.current && origem.current; // o cartão abriu com cartas no ar: elas voltam e voam depois dele
      if (volta) { antes.current = volta; pular.current(); }
      setVista((v) => { const de = volta || v; return de && mao ? Object.fromEntries(Object.keys(ZERO).map((r) => [r, Math.min(de[r], mao[r])])) : mao; });
      return;
    }
    const a = antes.current;
    antes.current = mao;
    pular.current?.();
    setVista(mao);
    if (!a || !mao) return;
    const palco = document.querySelector('.palco')?.getBoundingClientRect();
    const monte = (r) => document.querySelector(`[data-monte="${r}"]`);
    const pulsar = (r) => !querCalma() && monte(r)?.animate?.([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: 320 });
    const cartas = [];
    Object.keys(ZERO).forEach((r) => { if (mao[r] < a[r]) pulsar(r); for (let i = a[r]; i < mao[r]; i += 1) cartas.push(r); });
    cartas.splice(8); // ponytail: voam no máximo 8; o que passar disso entra direto no número
    if (!cartas.length) return;
    if (semCartas() || !palco || !document.body.animate) { cartas.forEach(pulsar); return; }
    origem.current = a;
    setVista(menos(mao, cartas));
    const de = `translate(${palco.left + palco.width / 2 - 22}px, ${palco.top + palco.height / 2 - 31}px)`;
    const alto = `${de} translateY(-44px)`;
    const nova = (classe) => { const c = document.createElement('i'); c.className = `voa verso ${classe}`; c.append(document.querySelector('.molde > *').cloneNode(true)); document.body.append(c); return c; };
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
      const frente = monte(r)?.querySelector('.c-recurso')?.cloneNode(true);
      if (frente) { frente.className = `c-recurso ${r}`; c.append(frente); }
      soltas.push(c);
      // Sai virada do baralho e fica de lado; aí mostra o recurso e voa até o monte.
      c.animate([{ transform: `${de} scale(.6)`, opacity: 0 }, { transform: `${alto} scale(1.3)`, opacity: 1, offset: 0.6 }, { transform: `${alto} scale(0, 1.3)`, opacity: 1 }],
        { duration: 340, delay: i * 260, fill: 'both' }).onfinish = () => {
        c.classList.remove('verso');
        tocar('carta');
        if (i === cartas.length - 1) baralho.remove();
        const alvo = monte(r)?.getBoundingClientRect() || palco;
        c.animate([{ transform: `${alto} scale(0, 1.3)` }, { transform: `${alto} scale(1.3)`, offset: 0.22 }, { transform: `${alto} scale(1.3)`, offset: 0.5 },
          { transform: `translate(${alvo.left + alvo.width / 2 - 22}px, ${alvo.top - 6}px) scale(.7)`, opacity: 0.9 }],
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
/** De onde veio um Ponto de Saque meu, para a carta que aparece depois. Vazio quando a linha não me deu ponto. */
const ganhouPonto = (d, eu) => (eu == null ? '' : d.tipo === 'afundou' ? d.por === eu && d.classe !== 'galeao' && `Você afundou ${d.classe ? 'uma patrulha britânica' : 'um navio rival'}.` : d.quem !== eu ? ''
  : d.tipo === 'enterrou' ? 'Você enterrou 5 Ouro.' : d.tipo === 'missao' ? 'Missão cumprida.' : d.carta === 'lendario' && 'Estava no tesouro.');
/** O que espera o meu toque fica sempre; do resto, só os 3 mais novos. */
const enfileirar = (f) => { const sobra = f.filter((d) => !d.espera).slice(-3); return f.filter((d) => d.espera || sobra.includes(d)); };
/**
 * Mostra batalhas, tesouros, Tempestade e dados, um de cada vez. O que é comigo (`espera`) fica até o toque;
 * o resto some sozinho. Com `pausado` (vídeo passando) o relógio não anda, para o vídeo não comer o cartão.
 */
function useAcontecimentos(s, eu, pausado, ritmo, noMapa) {
  const visto = useRef(s.seq);
  const [fila, setFila] = useState([]);
  const [lido, setLido] = useState(s.seq); // até ele alcançar `s.seq` ainda não se sabe se vem cartão: janela nenhuma abre
  useEffect(() => {
    setLido(s.seq);
    const comigo = (d) => eu != null && ((['tesouro', 'missao'].includes(d.tipo) && d.quem === eu)
      || (d.tipo === 'batalha' && [d.quem, d.rival].includes(eu)) || (d.tipo === 'evento' && s.turno.jogador === eu));
    const novos = s.diario.filter((d) => d.seq > visto.current).flatMap((d) => {
      const ponto = ganhouPonto(d, eu);
      return [GRANDES.includes(d.tipo) && { ...d, espera: comigo(d) }, ponto && { seq: d.seq + 0.5, tipo: 'ponto', texto: ponto, espera: true }].filter(Boolean);
    });
    if (s.seq < visto.current) setFila([]); // o replay voltou no tempo
    visto.current = s.seq;
    // Quem espera o toque não é derrubado da fila pelos que chegam depois.
    if (novos.length) setFila((f) => enfileirar([...f, ...novos]));
  }, [s, eu]);
  // A vez virou minha: o que sobrou dos rivais sai da fila (o resumo já conta) para não cobrir o mapa nem comer o meu toque.
  const vezMinha = s.turno.jogador === eu;
  useEffect(() => { if (vezMinha) setFila((f) => f.filter((d) => d.espera)); }, [vezMinha]);
  useEffect(() => {
    if (!fila.length || pausado || fila[0].espera) return undefined;
    const [d] = fila;
    const dura = noMapa && d.tipo === 'batalha' && d.venceu && d.ilha == null ? 4800 : DURA[d.tipo] || 1700; // a abordagem no mapa é mais longa
    const t = setTimeout(() => setFila((f) => f.slice(1)), dura * Math.max(0.6, ritmo));
    return () => clearTimeout(t);
  }, [fila, pausado, ritmo, noMapa]);
  return [fila[0], () => setFila((f) => f.slice(1)), !fila.length && lido === s.seq];
}

/** Um lado da batalha: capitão e bandeira na cor dele, ou a ilha quando ela não tem dono. */
function Lado({ s, id, caiu = '', children }) {
  const j = id && jogador(s, id);
  return (
    <span className={`lado ${caiu && 'caiu'}`}>
      {j ? <><Quadro j={j} />{!j.coroa && <Bandeira visual={j.visual} cor={COR[j.cor]} t={30} />}</> : <span className="porta-retrato deserta"><Icone nome="ilha" t={60} /></span>}
      {children}
    </span>
  );
}

/** O que um lado rolou e a conta dele. Por dados vale o maior, que fica em destaque; senão é 1 dado mais o bônus. */
function Rolou({ Dado, pele, rolagem, conta: [n, bonus], um, varios, atraso }) {
  const maior = rolagem?.indexOf(n);
  return rolagem ? <><span className={`rolou ${rolagem.length > 1 ? 'muitos' : ''}`}>{rolagem.map((x, i) => <span key={i} className={i === maior ? 'vale' : ''}><Dado n={x} pele={pele} atraso={atraso + i * 60} /></span>)}</span><b>{rolagem.length === 1 ? `1 dado: ${n}` : `maior de ${rolagem.length} dados: ${n}`}</b></>
    : <><Dado n={n} pele={pele} atraso={atraso} /><b>{n} + {bonus} {bonus === 1 ? um : varios} = {n + bonus}</b></>;
}

const CENA = { tempestade: 'evento_tormenta', kraken: 'evento_kraken' };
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
  const meuLado = d.tipo === 'batalha' && (eu === d.quem ? d.venceu : eu != null && eu === d.rival ? !d.venceu : null); // null: batalha dos outros
  return (
    <button type="button" className={`acontecimento ${d.tipo} ${d.espera ? 'aguarda' : ''}${noMapa && ['batalha', 'sorte'].includes(d.tipo) ? ' no-mapa' : ''}`} onClick={dispensar} autoFocus={d.espera}>
      {d.tipo === 'batalha' && (
        <>
          <span className="lados">
            <Lado s={s} id={d.quem} caiu={!d.venceu}><small><Papel nome="atacar" /> {jogador(s, d.quem).nome}</small><Rolou Dado={Dado} pele={peleDe(s, d.quem, 'atacar')} rolagem={d.rolagem?.[0]} conta={d.ataque} um="canhão" varios="canhões" atraso={700} /></Lado>
            <em>{d.ataque[0] + d.ataque[1]} × {d.defesa[0] + d.defesa[1]}</em>
            <Lado s={s} id={d.rival} caiu={d.venceu}><small><Papel nome="defender" /> {d.ilha != null ? s.ilhas[d.ilha].nome : jogador(s, d.rival).nome}</small><Rolou Dado={Dado} pele={peleDe(s, d.rival, 'defender')} rolagem={d.rolagem?.[1]} conta={d.defesa} um={d.ilha != null ? 'caveira' : 'canhão'} varios={d.ilha != null ? 'caveiras' : 'canhões'} atraso={800} /></Lado>
          </span>
          <strong className={`veredito ${meuLado == null ? '' : meuLado ? 'ganhou' : 'perdeu'}`}>{meuLado != null && <>{meuLado ? 'Você venceu!' : 'Você perdeu'} </>}<small>{d.venceu ? 'O ataque venceu' : 'A defesa venceu'}{d.ataque[0] + d.ataque[1] === d.defesa[0] + d.defesa[1] && (s.regras?.empate === 'vento' ? (d.venceu ? ' no empate, a favor do vento' : ' no empate, porque o vento não ajudou') : ' no empate')}</small></strong>
          {meuLado != null && (() => { const q = prognostico(chanceDaBatalha(d), { eu, ataca: d.quem, defende: d.rival }); return <small className="toque">Antes dos dados, {q.de} era de {pct(q.p)}.</small>; })()}
        </>
      )}
      {carta && <><CartaTesouro carta={carta} aberta /><small className="legenda">{d.quem === eu ? 'Você cavou. A carta vale na hora e não fica na mão.' : `${jogador(s, d.quem).nome} cavou`}</small></>}
      {d.tipo === 'ponto' && <><CartaPonto /><small className="legenda">{d.texto} +1 ponto.</small></>}
      {d.tipo === 'sorte' && <><span className="lados">{d.dados.map((n, i) => <Dado key={i} n={n} pele={peleDe(s, d.quem, 'sorte')} atraso={i * 90} />)}</span><strong>{d.texto}</strong></>}
      {d.tipo === 'dado' && <><Dado n={d.dado} pele={peleDe(s, d.quem, 'navegar')} /><span className="sr">{d.texto}</span></>}
      {d.tipo === 'evento' && <CartaEvento evento={d.evento} regras={s.regras} />}
      {d.tipo === 'missao' && d.quem === eu && <CartaMissao missao={d.missao} feito={99} />}
      {CENA[d.tipo] && <span className="gravura"><Arte id={CENA[d.tipo]} /></span>}
      {(['tempestade', 'erupcao', 'kraken'].includes(d.tipo) || (d.tipo === 'missao' && d.quem !== eu)) && <strong>{d.texto}</strong>}
      {toque}
    </button>
  );
}

/** Estandarte que passa no alto do mapa a cada troca de vez. Enfeite: a dica e o placar já dizem de quem é a vez. */
const FaixaVez = ({ j, minha }) => (
  <div className={`faixa-vez ${minha ? 'minha' : ''}`} aria-hidden="true"><Quadro j={j} /><b>{minha ? 'Sua vez!' : `Vez de ${j.nome}`}</b></div>
);

/** Vidas, canhões e mastros de um navio, desenhados: o que falta fica em contorno. */
const Ficha = ({ s, n, t = 20, l = limitesDe(s) }) => (
  <span className="aparelho" role="img" aria-label={`${n.vidas} de ${l.vidas} vidas, ${n.canhoes} de ${l.canhoes} canhões, ${n.mastros} de ${l.mastros} mastros`}>
    {[['vida', 'vidas'], ['canhao', 'canhoes'], ['mastro', 'mastros']].map(([icone, campo]) => (
      <span key={icone}>{Array.from({ length: l[campo] }, (_, i) => <span key={i} className={i < n[campo] ? '' : 'vago'}><Icone nome={icone} t={t} /></span>)}</span>
    ))}
  </span>
);

/** Custo de uma peça, com o que falta na mão em destaque. */
const Preco = ({ s, item, mao, c = custosDe(s)[item] }) => (
  <span className="custo">{Object.keys(ZERO).filter((r) => c[r]).map((r) => (
    <span key={r} className={mao[r] < c[r] ? 'falta' : ''}><b>{c[r]}</b><Icone nome={r} t={16} /><span className="sr">{NOME_RECURSO[r]}</span></span>
  ))}</span>
);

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
    if (c.meu) return d.venceu ? (ilha ? `A ilha é sua: +${pts} e +${rendeDe(c.s.ilhas[d.ilha])} por turno.` : 'O navio rival perdeu 1 vida.') : 'Seu navio perdeu 1 vida. Ele só ataca este alvo de novo no próximo turno.';
    return d.venceu ? (ilha ? `Você perdeu a ilha e ${pts}.` : 'Seu navio perdeu 1 vida.') : 'Você se defendeu: o navio atacante perdeu 1 vida.';
  },
  afundou: (d, c) => c.meu && 'Você perdeu 1 ponto e as peças desse navio.',
  tesouro: (d, c) => c.cartas && `${c.meu || c.cartas.includes('+') ? 'Na sua mão' : 'Você perdeu'}: ${c.cartas}.`,
  roubo: (d, c) => c.cartas && (c.meu ? `Vieram: ${c.cartas}.` : `Você perdeu: ${c.cartas}.`),
  construiu: (d, c) => ({
    canhao: `Ele ${efeitoCanhao(c.s)}.`,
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

const NO_RESUMO = ['conquista', 'posse', 'carga', 'fora', 'frota', 'afundou', 'construiu', 'tempestade', 'erupcao', 'kraken', 'evento', 'missao'];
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
          ...s.jogadores.filter((j) => !aliados(s, j.id, eu) && !j.fora).map((j) => [j.nome, progresso(s, j.id)])
            .filter(([, x]) => x.de - x.feito <= 2 && (x.feito || modoVitoria(s) === 'pontos') && modoVitoria(s) !== 'eliminacao').map(([nome, x]) => `${nome} está a ${naUnidade(s, x.de - x.feito)} de vencer.`),
          r.length && `Enquanto você esperava: ${r.slice(0, 3).map((x) => x.texto).join(' ')}${r.length > 3 ? ` E mais ${r.length - 3} no Diário.` : ''}`,
          d.texto.match(/A Tempestade parou.*/)?.[0],
          // Só o que entrou: perda no mesmo lote (roubo na vez de um rival) não é "recebeu". Com perda e sem ganho, nada é afirmado.
          !semMao && !(abertura && frases.length) && (ganhos ? `Você recebeu ${ganhos}. Cada ilha sua rende 1 carta ${s.ilhas.some((i) => i.recurso) ? 'do recurso dela' : 'sorteada'} por turno.` : !cartas && s.ilhas.some((i) => i.dono === eu) && 'Suas ilhas não renderam cartas neste turno.'),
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

const plural = (n, um, varios = `${um}s`) => `${n} ${n === 1 ? um : varios}`;
/** O que cada peça faz, com os limites desta partida: aparece no toque em um botão apagado do estaleiro. */
const efeitos = (s, l = limitesDe(s)) => ({
  navio: `Navio: vale 1 ponto e nasce com ${plural(l.vidas, 'vida')} em um porto seu ou ao lado de outro navio seu. Até ${plural(l.navios, 'navio')}.`,
  canhao: `Canhão: ${efeitoCanhao(s)}. Até ${l.canhoes} por navio.`,
  mastro: `Mastro: este navio anda 1 casa a mais por turno. Até ${l.mastros} por navio.`,
  vida: `Vida: recupera 1 vida perdida. O máximo é ${l.vidas}.`,
  enterrar: 'Enterrar: 5 Ouro viram 1 ponto que ninguém tira de você.',
});
/** A legenda do mapa, na Ajuda: cada frase com o mesmo desenho do tabuleiro. */
const legendasDe = (s) => [
  [`Caveiras: a defesa da ilha. Cada caveira ${efeitoCaveira(s)}. Ilha com mais caveiras não rende mais cartas.`, <><rect x="-14" y="-8" width="28" height="16" rx="8" fill="#7a1f18" stroke="#ffe7a6" strokeWidth="1.500" /><Caveira x={-5} y={0} /><Caveira x={5} y={0} /></>],
  ['Âncora: o porto. Pare nela para atacar a ilha ou negociar com o dono.', <Ancora x={0} y={0} k={1.3} />],
  ['Barril e tenda: Ilha Mercante. No porto dela você troca 2 cartas por 1 e negocia com qualquer capitão.', <><ellipse rx="10" ry="13" fill="#a4622d" stroke="#2b1a14" strokeWidth="1.800" /><path d="M-9-6H9M-9 6H9" stroke="#f0c75e" strokeWidth="2.600" /></>],
  ['X: tesouro. Pare na casa dele e cave. A carta pode ser boa ou ruim e vale na hora.', <><path d="M-9-9L9 9M9-9L-9 9" stroke="#fff3d6" strokeWidth="8" strokeLinecap="round" /><path d="M-9-9L9 9M9-9L-9 9" stroke="#d8281f" strokeWidth="5" strokeLinecap="round" /></>],
  ['Redemoinho tracejado: a Tempestade. Entrar ou sair custa 2 cartas. Ilha coberta não rende.', <><rect x="-16" y="-16" width="32" height="32" rx="5" fill="#101827" stroke="#ff8d7b" strokeWidth="2" strokeDasharray="5 3.500" /><path d="M3-13L-6 2h6l-3 11L8-3H1z" fill="#ffe27a" /></>],
  ['Traços no mar: barreira. Navio não passa.', <><path d="M-15 0h30" stroke="#e2c78a" strokeWidth="9" strokeLinecap="round" /><path d="M-14 0h28" stroke="#7a5a3a" strokeWidth="4" strokeDasharray="5 4" /></>],
  ...(s.regras?.empate === 'vento' ? [['Setas claras no mar: o vento deste turno. Quem ataca a favor dele ganha o empate.', <path d="M-14 0H13M4-9L13 0 4 9" fill="none" stroke="#1f6f8f" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />]] : []),
  ['Bolinhas sob o navio: as vidas dele.', [-10, 0, 10].map((x) => <circle key={x} cx={x} r="4" fill={x < 10 ? '#ff5a4f' : '#1c2b37'} stroke="#fff" strokeWidth="1.400" />)],
];
const VULCAO = ['Vulcão: vale 2 pontos. Quando sai 6 no dado, navio encostado perde 1 vida.', <><path d="M-15 13l9-20H6l9 20z" fill="#6b4a3c" stroke="#2b1a14" strokeWidth="1.800" /><path d="M-6-7H6L4 1 0-3l-3 5z" fill="#ffb13d" /></>];
/** Linha da Ajuda: o desenho à esquerda e "Nome: explicação" à direita. */
const Verbete = ({ texto, children }) => <li>{children}<span><b>{texto.split(':')[0]}:</b>{texto.slice(texto.indexOf(':') + 1)}</span></li>;
const DE_ONDE = 'Ouro vem da coleta, dos tesouros, de trocas e do banco da Ilha Mercante.';
/** "a, b, c" vira "a, b e c". */
const listar = (t) => t.replace(/, ([^,]*)$/, ' e $1');
/** Quanto falta na mão para pagar a peça: "Falta 2 Madeira e 1 Ouro." */
const falta = (s, mao, item) => {
  const f = Object.fromEntries(Object.keys(ZERO).map((r) => [r, Math.max(0, (custosDe(s)[item][r] || 0) - mao[r])]));
  return `Falta ${listar(textoCartas(f))}.${f.ouro ? ` ${DE_ONDE}` : ''}`;
};
/** Para que serve cada recurso, pelos preços desta partida. */
const paraQue = (s, r, c = custosDe(s)) => `${NOME_RECURSO[r]}: paga ${listar(Object.keys(NOME_PECA).filter((i) => c[i][r]).map((i) => `${NOME_PECA[i]} (${c[i][r]})`).join(', ')) || 'nenhuma peça'}. ${
  r === 'ouro' ? `Com 5 Ouro você enterra 1 ponto. Vem ${s.ilhas.some((i) => i.recurso) ? 'de ilhas com o selo de Ouro' : 'da coleta'}, dos tesouros, de trocas e do banco.` : s.ilhas.some((i) => i.recurso) ? `Vem de ilhas com o selo de ${NOME_RECURSO[r]}, de trocas e do banco.` : 'Vem da coleta, 1 carta sorteada por ilha sua a cada turno.'}`;

// ------------------------------------------------------------ janelas

const nCartas = (n) => `${n} ${n === 1 ? 'carta' : 'cartas'}`;

/** Escolher cartas tocando nelas: cada toque põe uma na mesa e o − devolve. `max` é a mão (sem ele, pede-se até 9). */
function Pilhas({ rotulo, valor, max, mudar }) {
  return (
    <fieldset className="pilhas"><legend>{rotulo}</legend>
      {Object.keys(ZERO).map((r) => {
        const teto = max ? max[r] : 9;
        const v = valor[r];
        return (
          <div key={r}>
            <button type="button" className={`limpo ${max ? '' : 'pedida'}`} disabled={v >= teto} aria-label={`Mais ${NOME_RECURSO[r]}`} onClick={() => mudar({ ...valor, [r]: v + 1 })}>
              <CartaRecurso tipo={r} qtd={max ? teto - v : Math.max(1, v)} escolhida={v > 0} /></button>
            <button type="button" className="mini" disabled={!v} aria-label={`Menos ${NOME_RECURSO[r]}`} onClick={() => mudar({ ...valor, [r]: v - 1 })}>−</button>
            <output aria-label={`${v} ${NOME_RECURSO[r]}`}>{v}</output>
          </div>
        );
      })}
    </fieldset>
  );
}
/** As cartas de uma oferta, abertas na mesa. */
const NaMesa = ({ c, vazio }) => <span className="na-mesa">{totalCartas(c) ? Object.keys(ZERO).filter((r) => c[r]).map((r) => <CartaRecurso key={r} tipo={r} qtd={c[r]} />) : <em>{vazio}</em>}</span>;
/** O rival em pessoa, com o que ele quer ao lado. O nome já está no título da janela. */
const Cara = ({ j, children }) => <div className="cara"><Quadro j={j} /><div>{children}</div></div>;
/** Botão de escolher um rival, com o rosto grande. */
const Capitao = ({ j, children, ...resto }) => <button type="button" {...resto}><Quadro j={j} /><b>{j.nome}</b>{children}</button>;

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
      <div className="rivais-mesa" role="radiogroup" aria-label="Com quem">
        {parceiros.map((j) => <Capitao key={j.id} j={j} role="radio" aria-checked={para === j.id} onClick={() => { setPara(j.id); setAmeaca(false); }}><small>{nCartas(cartasDe(j))}</small></Capitao>)}
      </div>
      <div className="duplo"><Pilhas rotulo="Você dá" valor={da} max={eu.mao} mudar={setDa} /><Pilhas rotulo="Você quer" valor={quer} mudar={setQuer} /></div>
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
      <Pilhas rotulo="Entregue 2 cartas" valor={da} max={eu.mao} mudar={setDa} />
      <b id="banco-recebe">Receba 1 carta</b>
      <div className="leque" role="radiogroup" aria-labelledby="banco-recebe">
        {Object.keys(ZERO).map((r) => (
          <button key={r} type="button" role="radio" className="limpo pedida" aria-label={NOME_RECURSO[r]} aria-checked={quer === r} disabled={!s.banco[r]} onClick={() => setQuer(r)}><CartaRecurso tipo={r} qtd={s.banco[r] && 1} escolhida={quer === r} /></button>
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
      <span className="gravura"><Arte id="missao_trovao" /></span>
      <p>Entrar ou sair custa 2 cartas. Escolha quais entregar.</p>
      <Pilhas rotulo="Entregue 2 cartas" valor={paga} max={eu.mao} mudar={setPaga} />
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
    return { n, nome: nomeDoNavio(s, o), p: p(o), casa: o.casa, vidas: o.vidas, dono: o.dono, rival: o };
  }
  const i = s.ilhas[alvo.ilha];
  return { n, nome: i.nome, p: p(i), casa: i.casas[0], ilha: i, dono: i.dono };
};

function JanelaAtaque({ s, navio, alvo, agir, fechar }) {
  const { n, nome, p, vidas, ilha, dono, rival } = alvoInfo(s, navio, alvo);
  const [fa, fd] = forcas(s, n, alvo);
  const rola = (f) => (porDados(s) ? plural(f, 'dado') : `dado + ${f}`);
  const meu = empateDoAtaque(s, n, alvo);
  const vento = s.regras?.empate === 'vento';
  return (
    <Janela titulo={`Atacar ${nome}?`} fechar={fechar}>
      <div className="lados">
        <Lado s={s} id={n.dono}><small>Você</small><b>{rola(fa)}</b></Lado>
        <em><Traco nome="sabres" t={40} /></em>
        <Lado s={s} id={dono}><small>{nome[0].toUpperCase() + nome.slice(1)}</small><b>{rola(fd)}</b></Lado>
      </div>
      <Chance p={p}>é a <b>sua chance de vencer</b>. {meu ? 'Empate é seu' : 'Empate é da defesa'}{vento ? (meu ? ', porque você ataca a favor do vento.' : ', porque o vento não está a seu favor.') : '.'}</Chance>
      <p className="nota">{porDados(s) && 'Vale o maior dado de cada lado. '}{s.evento?.id === 'polvora' ? 'Pólvora molhada: canhões não contam nesta rodada.' : porDados(s) ? 'Mais canhões, mais dados e mais chance.' : 'Cada canhão seu soma 1 e melhora a chance.'}</p>
      <ul className="desfechos">
        <li className="boa"><b>Se vencer:</b> {ilha ? `a ilha passa a ser sua, vale ${ilha.id === s.vulcao ? '2 pontos' : '1 ponto'} e rende ${rendeDe(ilha)} por turno.${ilha.id === s.coroa ? ' É a Ilha da Coroa: a conta das rodadas começa.' : ''}` : vidas === 1 ? `o navio afunda e você ganha ${premioDe(s, rival)}.` : `ele perde 1 vida${rival.carga && !rival.classe ? ' e a carga do tesouro passa para você' : ''}.`}</li>
        <li className="ruim"><b>Se perder:</b> {n.vidas > 1 ? `seu navio perde 1 vida e fica com ${n.vidas - 1}.` : naviosDe(s, n.dono).length === 1 ? 'seu último navio afunda, você perde 1 ponto e o turno acaba.' : 'seu navio perde 1 vida e afunda.'}</li>
      </ul>
      <div className="botoes"><button type="button" onClick={fechar}>Recuar</button>
        <button type="button" className="forte perigo" onClick={() => { agir({ tipo: 'atacar', navio, alvo }); fechar(); }}><Traco nome="sabres" />Atacar</button></div>
    </Janela>
  );
}
/** Chance de quem olha: número grande, frase e régua de 10 divisões. */
const Chance = ({ p, children }) => <div className="medida"><p className="chance"><b>{pct(p)}</b> <span>{children}</span></p><Regua n={p * 10} de={10} rotulo={pct(p)} /></div>;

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
        <div className="leque">{Object.keys(ZERO).map((k) => <button key={k} type="button" className="limpo pedida" aria-label={NOME_RECURSO[k]} disabled={!s.banco[k]} onClick={() => r({ recurso: k })}><CartaRecurso tipo={k} qtd={s.banco[k] && 1} /></button>)}</div></Janela>
    );
  }
  if (p.tipo === 'roubar') {
    return (
      <Janela titulo={`Roubar ${p.n} cartas de quem?`}><div className="rivais-mesa">
        {p.opcoes.map((id) => { const j = jogador(s, id); return <Capitao key={id} j={j} onClick={() => r({ rival: id })}><small>{nCartas(cartasDe(j))}</small></Capitao>; })}
      </div></Janela>
    );
  }
  if (p.tipo === 'tiro') {
    return (
      <Janela titulo="Qual navio leva a bala perdida?"><div className="rivais-mesa">
        {p.opcoes.map((id) => { const n = s.navios.find((x) => x.id === id); return <Capitao key={id} j={jogador(s, n.dono)} onClick={() => r({ navio: id })}><small>Navio em {coord(s, n.casa)}</small><Ficha s={s} n={n} t={17} /></Capitao>; })}
      </div></Janela>
    );
  }
  if (p.tipo === 'doar') {
    return (
      <Janela titulo="Ceder uma ilha?"><Cara j={jogador(s, p.para)}><p>{jogador(s, p.para).nome} pediu {s.ilhas[p.ilha].nome}. O ponto da ilha vai junto.</p></Cara>
        <div className="botoes"><button type="button" onClick={() => r({ aceita: false })}>Manter comigo</button><button type="button" className="forte" onClick={() => r({ aceita: true })}>Ceder a ilha</button></div></Janela>
    );
  }
  if (p.tipo === 'troca') {
    const o = jogador(s, p.de);
    const posso = Object.keys(ZERO).every((k) => eu.mao[k] >= p.quer[k]);
    return (
      <Janela titulo={p.ameaca ? `${o.nome} está ameaçando você` : `Proposta de ${o.nome}`}>
        <Cara j={o}><p>Aceitar cria um tratado: {jogador(s, s.turno.jogador).id === eu.id ? 'você não poderá atacar' : 'você não poderá ser atacado por'} {o.nome} até o fim deste turno.</p></Cara>
        <div className="duplo proposta">
          <div><h3>Você recebe</h3><NaMesa c={p.da} vazio="Nada, só a paz" />{totalCartas(p.da) > 0 && <small>{tem(p.da)}</small>}</div>
          <div><h3>Você entrega</h3><NaMesa c={p.quer} vazio="Nada" />{totalCartas(p.quer) > 0 && <small>{tem(p.quer)}</small>}</div>
        </div>
        {!posso && <p className="aviso">Você não tem as cartas pedidas.</p>}
        {contra && <div className="duplo"><Pilhas rotulo="Você dá" valor={da} max={eu.mao} mudar={setDa} /><Pilhas rotulo="Você quer" valor={quer} mudar={setQuer} /></div>}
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
  const noAlvo = (a.ilha || a.casa != null) && a.n; // na Névoa falta um dos dois navios
  const q = prognostico(a.p, { eu: eu.id, ataca: p.atacante, defende: p.defensor });
  if (p.etapa === 'resposta') {
    return (
      <Janela titulo={`${jogador(s, p.defensor).nome} oferece suborno`}>
        <Cara j={jogador(s, p.defensor)}><p>Se aceitar, o ataque é cancelado e há tratado até o fim do turno.</p></Cara>
        <h3>Você recebe</h3><NaMesa c={p.da} />
        <Chance p={q.p}>é a <b>{q.de}</b> se recusar e atacar.</Chance>
        <div className="botoes"><button type="button" onClick={() => r({ aceita: false })}>Recusar</button><button type="button" className="forte" onClick={() => r({ aceita: true })}>Aceitar suborno</button></div></Janela>
    );
  }
  return (
    <Janela titulo={`${jogador(s, p.atacante).nome} vai atacar ${a.ilha ? a.ilha.nome : 'seu navio'}`}>
      {p.vezes > 0 && <p className="aviso">{jogador(s, p.atacante).nome} recusou a oferta. Ofereça mais ou defenda.</p>}
      <Cara j={jogador(s, p.atacante)}><Chance p={q.p}>é a <b>{q.de}</b>. {!noAlvo || empateDoAtaque(s, noAlvo, p.alvo) ? 'Empate é do atacante' : 'Empate é seu'}{s.regras?.empate === 'vento' && ', por causa do vento'}. Se ele vencer, {a.ilha ? `você perde ${a.ilha.nome} e ${a.ilha.id === s.vulcao ? '2 pontos' : '1 ponto'}.` : `seu navio em ${coord(s, a.casa)} ${a.vidas === 1 ? 'afunda.' : `perde 1 vida e fica com ${a.vidas - 1}.`}`}</Chance></Cara>
      <p className="nota">Você pode oferecer cartas para ele desistir. Se ele aceitar, fica com as cartas e não ataca você até o fim do turno. Se recusar, você não perde nada.</p>
      <Pilhas rotulo="Oferecer suborno" valor={da} max={eu.mao} mudar={setDa} />
      <div className="botoes"><button type="button" className="perigo" onClick={() => r({ da: ZERO })}>Defender sem pagar</button><button type="button" className="forte" disabled={!totalCartas(da)} onClick={() => r({ da })}>Oferecer</button></div>
    </Janela>
  );
}

function Naufrago({ s, eu, agir, apagado, negociaCom, setJanela }) {
  const [confirma, setConfirma] = useState(null); // as duas saídas sem volta pedem um "sim"
  const minhas = ilhasDe(s, eu.id);
  if (!s.turno.tentou) {
    return <div className="deriva"><span className="gravura"><Arte id="tesouro_deriva" /></span><p className="dica"><b>Você está sem navios.</b> Role 2 dados: se der dupla (1 chance em 6), você ganha um navio de graça.</p></div>;
  }
  const dados = s.diario.findLast((d) => d.tipo === 'sorte' && d.quem === eu.id)?.dados;
  const resgatar = (a) => agir({ tipo: 'resgatar', ...a });
  const ponto = { como: 'ponto', titulo: 'Devolver 1 Ponto de Saque?', texto: 'O navio novo vale 1 ponto, então seu placar não muda.', sim: 'Devolver' };
  return (
    <><p className="dica"><b>{dados ? `Saíram ${dados[0]} e ${dados[1]}: não deu dupla.` : 'Não deu dupla.'}</b> Para voltar ao mar agora com um navio novo, de {plural(limitesDe(s).vidas, 'vida')} e sem peças, escolha uma forma de pagar. Ou encerre o turno e tente a dupla na próxima vez.</p>
      <div className="fileira saidas">
        <button type="button" {...apagado(!podePagar(s, eu.mao, 'navio') && `Pagar o navio: ${falta(s, eu.mao, 'navio').replace('F', 'f')}`, () => resgatar({ como: 'custo' }))}>Pagar o navio <Custo c={custosDe(s).navio} /></button>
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
        {podePagar(s, eu.mao, 'enterrar') && <button type="button" onClick={() => agir({ tipo: 'enterrar' })}>Enterrar <Custo c={custosDe(s).enterrar} /></button>}
      </div></>
  );
}

// ------------------------------------------------------------ diário, pontos e fim

/** Desenho de cada tipo de linha do diário: [componente, nome]. */
const SINAL = {
  turno: [Traco, 'leme'], dado: [Traco, 'dado'], sorte: [Traco, 'dado'], inicio: [Traco, 'dado'], batalha: [Traco, 'sabres'], conquista: [Traco, 'bandeira'], tesouro: [Icone, 'xis'], escapou: [Icone, 'xis'],
  afundou: [Icone, 'navio'], fimTurno: [Icone, 'navio'], enterrou: [Icone, 'saque'], missao: [Icone, 'saque'], roubo: [Icone, 'carta'], troca: [Icone, 'carta'], pedagio: [Icone, 'carta'], auxilio: [Icone, 'carta'],
  proposta: [Traco, 'pena'], recusa: [Traco, 'pena'], tratado: [Traco, 'pena'], frota: [Icone, 'navio'], carga: [Icone, 'ouro'], posse: [Traco, 'coroa'], fora: [Traco, 'navio'], suborno: [Icone, 'ouro'], tempestade: [Emblema, 'tempestade'], kraken: [Emblema, 'kraken'], nevoa: [Emblema, 'ventos'], fim: [Traco, 'coroa'],
};
function LinhaDiario({ s, d, children }) {
  const [Sinal, nome] = d.tipo === 'construiu' ? [Icone, d.item] : d.tipo === 'evento' ? [Emblema, d.evento] : SINAL[d.tipo] || [Traco, 'bussola'];
  const j = jogador(s, d.quem);
  return <li className={d.tipo}>{j && !j.coroa ? <Rosto n={j.avatar} cor={COR[j.cor]} t={34} /> : <span />}<Sinal {...{ [Sinal === Emblema ? 'id' : 'nome']: nome }} t={22} /><span>{children}</span></li>;
}

/** De onde vêm os pontos: uma conta com desenhos. */
const Parcela = ({ icone, n, children }) => <span><Icone nome={icone} t={24} /><b>{n}</b><small>{children}</small></span>;

// ------------------------------------------------------------ mesa

/** Botão de tela: ícone com o nome embaixo, para os sete caberem em 360 px. */
const Ferramenta = ({ traco, children, ...resto }) => <button type="button" {...resto}><Traco nome={traco} t={21} /><span>{children}</span></button>;
const SEM_SAQUE = 'Ponto de Saque: carta que vale 1 ponto e ninguém tira de você. Você ganha uma ao afundar um navio rival, ao enterrar 5 Ouro ou no Saque lendário.';

/** Quem assiste não tem mão nem vez. */
const PLATEIA = { id: null, mao: null, saque: 0 };

/**
 * Sem `eu`, a mesa vira plateia (espectador e replay). `guia` é a casa que o tutorial quer mostrar.
 * `guardada`: a partida fica salva em "Continuar partida" (só a local), então a Ajuda pode oferecer o tutorial.
 */
export default function Mesa({ s, eu: euId = null, agir: enviar, ocupado, prazo, cobrar, conversa, novidades = 0, aoSair, rodape, erroExterno, fimExtra, guia, guardada, aoEsperar, filmes, ritmo = 1 }) {
  const emPe = useEmPe();
  const assistindo = euId == null;
  const eu = jogador(s, euId) || PLATEIA;
  const cores = useMemo(() => Object.fromEntries([...s.jogadores.map((j) => [j.id, COR[j.cor]]), ...Object.entries(COROAS).map(([id, c]) => [id, c.cor])]), [s.jogadores]);
  const vitoria = VITORIAS[modoVitoria(s)];
  const porPontos = modoVitoria(s) === 'pontos';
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
  const [porque, setPorque] = useState(null); // { texto, onde }: o balão com o motivo de um botão apagado, colado na fileira dele
  const [filme, fimDoFilme, vemFilme, largarFilme] = useCinema(s, euId, filmes);
  const noMapa = useDadosNoMapa();
  const [acont, dispensar, quieto] = useAcontecimentos(s, euId, Boolean(filme || vemFilme), ritmo, noMapa);
  // Uma coisa de cada vez: com um vídeo ou um cartão na tela, a IA local não joga por baixo. O replay só para no que espera o toque.
  const parado = Boolean(filme || vemFilme || (acont && (!assistindo || acont.espera)));
  useEffect(() => { aoEsperar?.(parado); return () => aoEsperar?.(false); }, [parado, aoEsperar]);
  const [noticia, limparNoticia] = useNoticia(s, euId, eu.mao);
  const gosto = useAjustes();
  const rolando = useRolando(s, noMapa);
  useSons(s, euId, noMapa);
  const naMao = useVoo(eu.mao, Boolean(filme || acont?.espera)) || eu.mao; // o número de cada monte só sobe quando a carta pousa
  const agora = useAgora(Boolean(prazo || s.terminaEm) && !s.fim);
  const palco = useRef(null);
  const daPinca = useRef(false);
  useLupa(palco, zoom, (z) => { daPinca.current = true; setZoom(z); });
  useEffect(() => { carregarArtes().catch(() => {}); }, []); // a primeira carta já vira com a arte

  const agir = async (a) => {
    setErro('');
    setPorque(null);
    limparNoticia();
    setModo(null);
    largarFilme();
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
    setPorque(null);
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
  const eraZoom = useRef(zoom);
  const meuNavio = navio || frota[0];
  useEffect(() => {
    const el = palco.current;
    const acabou = eraMinha.current && !vezMinha;
    const [pinca, mudou] = [daPinca.current, eraZoom.current !== zoom];
    eraMinha.current = vezMinha; eraZoom.current = zoom; daPinca.current = false;
    if (!el || !meuNavio || acabou || pinca) return;
    const livre = el.querySelector('.tabuleiro-caixa.livre .cena3d');
    // na Vista 3D quem anda é a câmera: rolar a página tiraria a batalha da tela
    if (livre) { if (mudou || zoom > 1) livre.dispatchEvent(new CustomEvent('aproximar', { detail: { casa: meuNavio.casa, zoom, mudou } })); return; }
    el.querySelector(`[data-casa="${meuNavio.casa}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: querCalma() ? 'auto' : 'smooth' });
  }, [zoom, meuNavio?.id, zoom > 1 && meuNavio?.casa, vezMinha, gosto.vista]); // eslint-disable-line react-hooks/exhaustive-deps

  const tempoAcabou = !assistindo && s.terminaEm && !s.fim && agora >= s.terminaEm;
  // Repete a cada 3 s enquanto o servidor não encerrar: ele pode recusar (relógio adiantado, mesa mudou).
  const pedirFim = tempoAcabou ? Math.floor((agora - s.terminaEm) / 3000) : -1;
  useEffect(() => { if (pedirFim >= 0 && !ocupado && s.fase !== 'escolha') Promise.resolve(enviar({ tipo: 'tempoEsgotado' })).catch(() => {}); }, [pedirFim]); // eslint-disable-line react-hooks/exhaustive-deps

  // Perdeu a vez com uma janela de ação aberta: ela não vale mais nem deve reabrir no próximo turno.
  useEffect(() => { if (s.turno.jogador !== euId) setJanela(null); }, [s.turno.jogador, euId]);

  // O balão do motivo sai com o próximo toque em qualquer lugar e com qualquer novidade na mesa.
  useEffect(() => setPorque(null), [s.seq]);
  useEffect(() => {
    if (!porque) return undefined;
    const fechar = () => setPorque(null);
    document.addEventListener('pointerdown', fechar);
    return () => document.removeEventListener('pointerdown', fechar);
  }, [porque]);
  /** Escreve `texto` no balão, encostado na fileira do botão tocado: nada sai do lugar. */
  const explicar = (e, texto) => {
    const fila = e.currentTarget.closest('.mao, .fileira, .estaleiro');
    setPorque({ texto, onde: fila.matches('.mao') ? { top: fila.offsetTop + fila.offsetHeight } : { bottom: fila.offsetParent.clientHeight - fila.offsetTop + 5 } });
  };
  // O botão focado sumiu (começou, encerrou, dispensou o cartão) e o foco caiu na página: volta ao botão principal.
  useEffect(() => {
    if (document.activeElement === document.body) document.querySelector('.convés .forte')?.focus({ preventScroll: true });
  }, [meuTurno, acont?.seq]);
  /** Botão que não vale continua focável: o toque (ou Enter) abre o balão com o motivo. */
  const apagado = (motivo, fazer) => (motivo ? { 'aria-disabled': true, onClick: (e) => explicar(e, motivo) } : { onClick: fazer });
  const limites = limitesDe(s);
  const peca = (item, campo, rotulo) => {
    const cheio = navio && navio[campo] >= limites[campo];
    const motivo = cheio ? (campo === 'vidas' ? 'Este navio está inteiro.' : `Este navio já tem ${limites[campo] ? `${limites[campo]} de ${limites[campo]}` : 'tudo: esta partida não usa essa peça'}.`) : !podePagar(s, eu.mao, item) && falta(s, eu.mao, item);
    return (
      <button type="button" {...apagado(motivo && `${efeitos(s)[item]} ${motivo}`, () => agir({ tipo: 'construir', item, navio: navio?.id }))}>
        <Icone nome={item} t={28} /><span>{rotulo}</span>{cheio ? <small>{campo === 'vidas' ? 'inteiro' : `${limites[campo]} de ${limites[campo]}`}</small> : <Preco s={s} item={item} mao={eu.mao} />}
      </button>
    );
  };
  const semNavio = !meuTurno ? '' : frota.length >= limites.navios ? `Você já tem ${plural(limites.navios, 'navio')}.` : !podePagar(s, eu.mao, 'navio') ? falta(s, eu.mao, 'navio')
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
    const ini = s.ilhas[ilhaInicial];
    if (escolhendo && ini) return <><b>{ini.nome}:</b> 1 caveira, vale 1 ponto e rende {rendeDe(ini)} por turno{s.regioes && `, na região ${s.regioes[ini.regiao].nome}`}. Toque em outra ilha para comparar.</>;
    if (escolhendo) return <><b>Escolha onde começar.</b>{!porPontos && ` Nesta partida: ${objetivoDe(s)}`} Toque em uma ilha de 1 caveira. Perto de outras ilhas e longe da Tempestade é melhor.</>;
    if (eu.fora) return <><b>Você ficou sem navio e sem ilha e saiu da partida.</b> Fique para ver quem vence ou volte ao porto em Sair.</>;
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
    if (mov) return <>{tirou} {frota.length < 2 ? `Este navio ainda anda ${casas(mov)}: toque`
      : `${s.turno.pontos ? `O dado ainda dá ${casas(s.turno.pontos)} para a frota` : 'Os movimentos do dado acabaram'}; este navio anda até ${mov}. Toque`} em um ponto claro.<span className="tambem acoes"> Você também pode atacar, cavar, negociar, construir ou encerrar.</span></>;
    // Os mesmos motivos que o motor dá em `mover`.
    if (navio?.parado) return s.gelo?.includes(navio.casa) ? 'Este navio encalhou no gelo e só navega no próximo turno.' : !noticia.includes('só navega no próximo turno') && 'Este navio foi lançado depois do dado e só navega no próximo turno.';
    return <>{tirou} Os movimentos do dado acabaram.{sobra > 0 && ' Outro navio seu ainda anda com o mastro.'}</>;
  };
  const venci = Boolean(s.fim?.vencedores.includes(euId));
  const podio = s.fim ? podioDe(s) : [];
  const sobra = Math.max(0, ...frota.map((n) => movimentosDe(s, n)));
  const deitado = emPe && s.colunas > linhasDe(s);
  const recolhida = emPe && gosto.mapao && !s.fim && !['escolha', 'naufrago'].includes(s.fase);
  const antesDoDado = s.fase === 'antes' && 'Role o dado primeiro.';
  const banco = meuTurno && s.fase === 'livre' && podeBanco(s, euId);

  return (
    <div className={`mesa ${emPe ? 'em-pe' : ''} ${s.fase !== 'escolha' && !vezMinha ? 'vez-alheia' : ''} ${recolhida ? 'recolhida' : ''}`}>
      <ol className="placar" aria-label="Placar">
        {s.jogadores.map((j) => {
          const { feito: t, de: meta } = progresso(s, j.id);
          return (
            <li key={j.id} className={`${j.id === decide ? 'vez' : ''} ${j.fora ? 'saiu' : ''}`} style={{ '--cor': COR[j.cor] }}>
              <Rosto n={j.avatar} cor={COR[j.cor]} t={46} />
              <b className="nome">{gosto.marcas && `${s.jogadores.indexOf(j) + 1}. `}{j.id === euId ? 'Você' : j.nome}</b>
              <strong aria-label={`${t} de ${meta} ${vitoria.unidade[1]}`}>{t}<small>/{meta}</small></strong>
              <small className="tem"><Icone nome="navio" t={20} />{j.frota ?? naviosDe(s, j.id).length}<span className="sr"> {(j.frota ?? naviosDe(s, j.id).length) === 1 ? 'navio' : 'navios'}, </span><Icone nome="ilha" t={20} />{ilhasDe(s, j.id).length}<span className="sr"> {ilhasDe(s, j.id).length === 1 ? 'ilha' : 'ilhas'}, </span><Icone nome="saque" t={20} />{j.saque}<span className="sr"> {j.saque === 1 ? 'Ponto' : 'Pontos'} de Saque, </span><Icone nome="carta" t={20} />{cartasDe(j)}<span className="sr"> {cartasDe(j) === 1 ? 'carta' : 'cartas'} na mão</span></small>
              {s.equipes > 0 && <em className="equipe">Equipe {j.equipe + 1}: {pontos(s, j.id)} seus</em>}
              <span className="meta" aria-hidden="true"><Regua n={t} de={meta} cor={COR[j.cor]} /></span>
              {emTratado(s, j.id) && j.id !== euId && <span className="selo"><span>em </span>paz</span>}
              {j.recompensa > 0 && <span className="premio" title={`Procurado: ${j.recompensa} Ouro por um navio dele`}><Icone nome="ouro" t={16} />{j.recompensa}<span className="sr"> Ouro de recompensa</span></span>}
              {j.fora && <span className="selo fora">saiu</span>}
              <button type="button" className="limpo conta-pontos" aria-label={`${porPontos ? 'De onde vêm os pontos' : 'O objetivo e a situação'} de ${j.id === euId ? 'Você' : j.nome}`} onClick={() => setAba('pontos')} />
            </li>
          );
        })}
      </ol>

      {/* data-pouso: onde a câmera da Vista 3D para depois de um lance na minha vez; na dos outros ela volta a mostrar o mar todo */}
      <section className="palco" ref={palco} data-pouso={vezMinha && !s.fim ? meuNavio?.casa : undefined}>
        <div style={{ '--zoom': zoom, '--feitio': (() => { const [a, b] = medidas(s, deitado); return (a + 36) / (b + 36); })() }}>
          <Tabuleiro s={s} cores={cores} eu={euId} deitado={deitado} selecionado={navio?.id} passos={modo || rolando ? null : passosVisiveis}
            alvos={escolhendo ? [] : casasAlvo} xs={xs} livres={escolhendo ? casasAlvo : livres} aoTocar={tocar} foco={foco} aoCentrar={() => setZoom(1)} />
        </div>
      </section>
      {!s.fim && s.fase !== 'escolha' && <FaixaVez key={`${s.rodada}-${s.turno.jogador}`} j={jogador(s, s.turno.jogador)} minha={vezMinha} />}
      {!s.fim && (s.terminaEm || (prazo && agora < prazo)) && <p className="relogios">
        {s.terminaEm && <span className="tempo">Fim em {relogio(s.terminaEm - agora)}</span>}
        {prazo && agora < prazo && <span className="tempo">Jogada: {relogio(prazo - agora)}</span>}
      </p>}
      <div className="ferramentas" role="group" aria-label="Tela">
        <Ferramenta traco="luneta" onClick={() => setZoom(proximo(zoom))} aria-label="Mudar o zoom do mapa" title={zoom < 2 ? 'Aproximar do meu navio' : zoom < 3.9 ? 'Aproximar mais' : 'Ver tudo'}>{zoom < 2 ? 'Ampliar' : zoom < 3.9 ? 'Mais' : 'Ver tudo'}</Ferramenta>
        {emPe && <Ferramenta traco={gosto.mapao ? 'subir' : 'descer'} aria-pressed={Boolean(gosto.mapao)} onClick={() => ajustar({ mapao: !gosto.mapao })} aria-label={gosto.mapao ? 'Mostrar todas as ações' : 'Recolher as ações e aumentar o mapa'}>{gosto.mapao ? 'Ações' : 'Só mapa'}</Ferramenta>}
        {gosto.tresD && <Ferramenta traco="mapa" aria-pressed={Boolean(gosto.vista)} onClick={() => ajustar({ vista: !gosto.vista })} aria-label="Vista 3D" title={gosto.vista ? 'Voltar ao mapa visto de cima' : 'Girar e aproximar o mapa em 3D'}>3D</Ferramenta>}
        <Ferramenta traco="livro" aria-pressed={aba === 'diario'} onClick={() => setAba('diario')}>Diário</Ferramenta>
        {conversa && <Ferramenta traco="pena" onClick={() => setAba('conversa')}>Conversa{novidades > 0 && <b className="conta">{novidades}<span className="sr"> {novidades === 1 ? 'recado novo' : 'recados novos'}</span></b>}</Ferramenta>}
        <Ferramenta traco="bussola" onClick={() => setAba('regras')}>Ajuda</Ferramenta>
        <Ferramenta traco="leme" onClick={() => setAba('ajustes')}>Ajustes</Ferramenta>
        <Ferramenta traco="bandeira" onClick={aoSair}>Sair</Ferramenta>
      </div>

      {acont && !filme && !vemFilme && <Acontecimento key={acont.seq} d={acont} s={s} eu={euId} dispensar={dispensar} noMapa={noMapa} />}

      <section className="convés" aria-label={assistindo ? 'O que está acontecendo' : 'Suas ações'}>
        {/* Só este miolo rola: o botão principal fica embaixo, fora dele, e não cobre nada. */}
        <div className="rola">
        {!assistindo && <div className="mao" role="group" aria-label={`Suas cartas (${totalCartas(eu.mao)})`}>
          {Object.keys(ZERO).map((r) => <button key={r} type="button" className="limpo" data-monte={r} aria-label={`${eu.mao[r]} ${NOME_RECURSO[r]}`} onClick={(e) => explicar(e, paraQue(s, r))}><CartaRecurso tipo={r} qtd={naMao[r]} /></button>)}
          <button type="button" className="limpo" data-monte="saque" aria-label={`${eu.saque} ${eu.saque === 1 ? 'Carta' : 'Cartas'} de Ponto de Saque`} onClick={(e) => (eu.saque ? setAba('saque') : explicar(e, SEM_SAQUE))}>
            <span className={`c-recurso saque ${eu.saque ? '' : 'zero'} ${eu.saque > 1 ? 'duas' : ''} ${eu.saque > 2 ? 'tres' : ''}`}><Icone nome="saque" t={44} /><b>{eu.saque}</b><small>Ponto</small></span></button>
          <span className="molde" hidden><Verso tipo="recurso" /></span>
        </div>}
        <Bordo s={s} eu={euId} aoObjetivo={() => setAba('pontos')} />
        {(erro || erroExterno) && <p className="aviso" role="alert">{erro || erroExterno}</p>}
        {s.fase === 'naufrago' && meuTurno && !rolando
          ? <>{noticia && <p className="dica noticia" aria-live="polite">{noticia}</p>}<Naufrago s={s} eu={eu} agir={agir} apagado={apagado} negociaCom={negociaCom} setJanela={setJanela} /></>
          : <div className={`fala ${meuTurno ? '' : 'aguarda'}`}>{!meuTurno && !s.fim && <Quadro j={jogador(s, decide)} />}
            <p className="dica" aria-live="polite" onClick={noticia ? () => setAba('diario') : undefined}>{rolando ? <b>Rolando…</b> : <>{dica()}{noticia && <span className="noticia"> {noticia}</span>}</>}</p></div>}
        <p className="motivo" aria-live="polite" style={porque?.onde}>{porque?.texto}</p>

        {meuTurno && s.fase !== 'naufrago' && s.fase !== 'escolha' && (
          <>
            {frota.length > 1 ? (
              <div className="frota" role="radiogroup" aria-label="Navio selecionado">
                {frota.map((n, i) => <button key={n.id} type="button" role="radio" aria-checked={navio?.id === n.id} onClick={() => setSel(n.id)}><span>Navio {i + 1} <small>{coord(s, n.casa)}</small></span><Ficha s={s} n={n} t={frota.length > 2 ? 14 : 18} /></button>)}
              </div>
            ) : navio && <p className="ficha-navio">Navio em {coord(s, navio.casa)} <Ficha s={s} n={navio} t={22} /></p>}
            {/* As quatro ações ficam sempre à vista: a que não vale fica apagada e o toque diz o motivo. */}
            <div className="fileira agora">
              {alvos.map((a) => { const i = alvoInfo(s, navio.id, a); return <button key={JSON.stringify(a)} type="button" className="perigo" aria-label={`Atacar ${i.nome}: ${pct(i.p)} é a sua chance de vencer`} title="Sua chance de vencer" onClick={() => setJanela({ tipo: 'ataque', alvo: a })}><Traco nome="sabres" /><span>Atacar {pct(i.p)}</span><small>{i.nome}</small></button>; })}
              {!alvos.length && <button type="button" {...apagado(antesDoDado || (navio ? semAlvo() : 'Você está sem navios.'))}><Traco nome="sabres" />Atacar</button>}
              <button type="button" className={xs.length ? 'ouro' : ''} {...apagado(!xs.length && (antesDoDado || 'Para cavar, leve o navio até a casa de um X. Se o X estiver em terra, pare ao lado dele.'), () => agir({ tipo: 'cavar', navio: navio.id, x: xs[0] }))}><Icone nome="xis" t={24} />{xs.length ? 'Cavar o tesouro' : 'Cavar'}</button>
              {ilhaAliada && <button type="button" onClick={() => agir({ tipo: 'pedirIlha', ilha: ilhaAliada.id })}><Icone nome="ilha" t={24} />Pedir {ilhaAliada.nome}</button>}
              <button type="button" {...apagado(!negociaCom && (antesDoDado || 'Para negociar, encoste em um navio rival, pare no porto de uma ilha dele ou no porto de uma Ilha Mercante.'), () => setJanela({ tipo: 'troca' }))}><Icone nome="carta" t={24} />Negociar</button>
              <button type="button" {...apagado(!banco && (antesDoDado || 'O banco troca 2 cartas suas por 1 à sua escolha. Só funciona com o navio no porto de uma Ilha Mercante, a ilha do barril e da tenda.'), () => setJanela({ tipo: 'banco' }))}><Icone nome="ouro" t={24} /><span>{banco ? 'Trocar' : 'Banco'} <span className="junto">2 por 1</span></span></button>
            </div>
            <div className="estaleiro">
              <button type="button" aria-pressed={modo === 'navio'} {...apagado(semNavio && `${efeitos(s).navio} ${semNavio}`, () => setModo(modo ? null : 'navio'))}>
                <Icone nome="navio" t={28} /><span>{modo === 'navio' ? 'Cancelar' : 'Navio'}</span>{frota.length >= limites.navios ? <small>{limites.navios} de {limites.navios}</small> : <Preco s={s} item="navio" mao={eu.mao} />}</button>
              {peca('canhao', 'canhoes', 'Canhão')}{peca('mastro', 'mastros', 'Mastro')}{peca('vida', 'vidas', 'Vida')}
              <button type="button" {...apagado(!podePagar(s, eu.mao, 'enterrar') && `${efeitos(s).enterrar} Você tem ${eu.mao.ouro} de 5 Ouro. ${DE_ONDE}`, () => agir({ tipo: 'enterrar' }))}><Icone nome="saque" t={28} /><span>Enterrar</span><Preco s={s} item="enterrar" mao={eu.mao} /></button>
            </div>
          </>
        )}
        {!meuTurno && rodape}
        </div>
        {prazo && !s.fim && agora >= prazo && cobrar && decide !== euId && <button type="button" className="forte" onClick={cobrar}>Seguir sem esperar</button>}
        {meuTurno && s.fase === 'naufrago' && (s.turno.tentou
          ? <button type="button" className="forte" onClick={() => agir({ tipo: 'passar' })}>Encerrar turno</button>
          : <button type="button" className="forte" onClick={() => agir({ tipo: 'tentarSorte' })}><Traco nome="dado" />Tentar a sorte</button>)}
        {escolhendo && ilhaInicial != null && s.ilhas[ilhaInicial] && (
          <button type="button" className="forte" onClick={() => agir({ tipo: 'escolherIlha', ilha: ilhaInicial })}>Começar em {s.ilhas[ilhaInicial].nome}</button>
        )}
        {meuTurno && s.fase !== 'naufrago' && s.fase !== 'escolha' && (s.fase === 'antes'
          ? <button type="button" className="forte" onClick={() => agir({ tipo: 'rolar' })}><Traco nome="dado" />Rolar o dado</button>
          : <button type="button" className="forte" onClick={() => agir({ tipo: 'passar' })}>Encerrar turno{sobra > 0 && <small>({sobra === 1 ? 'sobra 1 movimento' : `sobram ${sobra} movimentos`})</small>}</button>)}
      </section>

      {minha && s.pendente && quieto && <Resposta key={s.seq} s={s} eu={eu} agir={agir} />}
      {janela?.tipo === 'ataque' && navio && alvos.some((a) => a.navio === janela.alvo.navio && a.ilha === janela.alvo.ilha) && <JanelaAtaque s={s} navio={navio.id} alvo={janela.alvo} agir={agir} fechar={() => setJanela(null)} />}
      {janela?.tipo === 'troca' && <JanelaTroca s={s} eu={eu} agir={agir} fechar={() => setJanela(null)} />}
      {janela?.tipo === 'banco' && <JanelaBanco s={s} eu={eu} agir={agir} fechar={() => setJanela(null)} />}
      {janela?.tipo === 'pedagio' && <JanelaPedagio eu={eu} confirmar={janela.confirmar} fechar={() => setJanela(null)} />}
      {aba === 'diario' && <Janela titulo="Diário de bordo" fechar={() => setAba(null)}><ol className="diario">{[...s.diario].reverse().map((d) => <LinhaDiario key={d.seq} s={s} d={d}>{seu(d.tipo === 'turno' && d.quem === euId ? d.texto.replace(`Vez de ${eu.nome}.`, 'Sua vez.') : d.texto)}</LinhaDiario>)}</ol></Janela>}
      {aba === 'saque' && <Janela titulo="Seus Pontos de Saque" fechar={() => setAba(null)}><div className="cofre">{Array.from({ length: eu.saque }, (_, i) => <CartaPonto key={i} />)}</div><p className="nota">{eu.saque === 1 ? 'Esta carta vale 1 ponto.' : `São ${eu.saque} cartas: ${eu.saque} pontos.`} Você ganha outra ao afundar um navio rival, enterrar 5 Ouro{s.opcoes?.missoes ? ', cumprir uma missão' : ''} ou achar o Saque lendário.</p></Janela>}
      {aba === 'conversa' && <Janela titulo="Conversa da mesa" fechar={() => setAba(null)}>{conversa}</Janela>}
      {aba === 'pontos' && (
        <Janela titulo={porPontos ? 'Pontos' : vitoria.nome} fechar={() => setAba(null)}>
          {!porPontos && <p className="objetivo"><b>{objetivoDe(s)}</b> {vitoria.resumo}</p>}
          <ul className="contas">
            {s.jogadores.map((j) => {
              const [t, n] = [pontos(s, j.id), j.frota ?? naviosDe(s, j.id).length];
              const x = porPontos ? { feito: t, de: s.meta } : progresso(s, j.id);
              const terras = s.ilhas.filter((i) => i.dono === j.id).length;
              return (
                <li key={j.id}><Rosto n={j.avatar} cor={COR[j.cor]} t={52} /><b>{j.id === euId ? 'Você' : j.nome}</b><strong>{x.feito}<small> de {porPontos ? s.meta : naUnidade(s, x.de)}</small></strong>
                  <Regua n={x.feito} de={x.de} cor={COR[j.cor]} rotulo={`${x.feito} de ${naUnidade(s, x.de)}`} />
                  <span className="parcelas"><Parcela icone="navio" n={n}>{n === 1 ? 'navio' : 'navios'}</Parcela>{porPontos ? <>+<Parcela icone="ilha" n={t - n - j.saque}>das ilhas</Parcela>+<Parcela icone="saque" n={j.saque}>Saque</Parcela></> : <Parcela icone="ilha" n={terras}>{terras === 1 ? 'ilha' : 'ilhas'}</Parcela>}</span>
                  <small>{s.equipes > 0 && `Com a equipe: ${pontosDoLado(s, j.id)}. `}{j.fora ? 'Saiu da partida.' : j.id === euId ? porPontos ? `Faltam ${Math.max(0, s.meta - pontosDoLado(s, j.id))}.` : faltaPara(s, j.id) : `Tem ${nCartas(cartasDe(j))} na mão.`}</small></li>
              );
            })}
          </ul>
          <ComoEstaOMar s={s} eu={euId} />
          <p className="nota">Você ganha ponto com cada navio no mar, cada ilha conquistada, cada navio rival afundado e cada 5 Ouro enterrados. {porPontos ? `Vence quem chegar a ${s.meta}.` : 'Nesta partida os pontos só desempatam.'}{s.vulcao != null && ' A Ilha do Vulcão vale 2 pontos.'}</p>
        </Janela>
      )}
      {aba === 'regras' && (
        <Janela titulo="Ajuda" className="larga" fechar={() => setAba(null)}>
          <div className="regras">
            {!porPontos && <><h3>Como se vence esta partida</h3><p><b>{objetivoDe(s)}</b> {vitoria.resumo}</p></>}
            <h3>Seu turno em 4 passos</h3>
            <ol className="legendas do-turno"><li><Icone nome="carta" t={40} />Suas ilhas rendem cartas.</li><li><Icone nome="mastro" t={40} />Construa, se quiser.</li><li><Traco nome="dado" t={40} />Role o dado.</li><li><Icone nome="navio" t={40} />Navegue, ataque, cave, negocie e construa na ordem que quiser. Depois encerre o turno.</li></ol>
            <h3>O que é cada coisa no mapa</h3>
            <ul className="legendas mar">{[...legendasDe(s), ...(s.vulcao != null ? [VULCAO] : []), ...legendaDosModos(s)].map(([x, desenho]) => <Verbete key={x} texto={x}><svg viewBox="-20 -20 40 40" aria-hidden="true">{desenho}</svg></Verbete>)}</ul>
            <h3>Peças</h3>
            <ul className="legendas">{Object.entries(efeitos(s)).map(([k, x]) => <Verbete key={k} texto={x}><Icone nome={k === 'enterrar' ? 'saque' : k} t={40} /></Verbete>)}</ul>
            {guardada && !s.fim && <p><Link to="/tutorial">Aprender jogando (tutorial)</Link>. Sua partida fica guardada em Continuar partida até você começar outra.</p>}
            <details><summary>Regras completas</summary><Regras embutida regras={s.regras} /></details>
          </div>
        </Janela>
      )}
      {aba === 'ajustes' && (
        <Janela titulo="Ajustes" fechar={() => setAba(null)}>
          <Controles />
        </Janela>
      )}
      {filme && <Cinema key={filme} nome={filme} aoFim={fimDoFilme} />}
      {s.fim && quieto && !assistindo && !filme && !vemFilme && (
        <Janela titulo={venci ? 'Vitória!' : 'Fim de partida'} className={`larga fim ${venci ? 'venceu' : 'perdeu'}`}>
          <div className="desfecho">
            <Cartaz n={jogador(s, s.fim.vencedores[0]).avatar} nome={s.fim.vencedores.map((id) => jogador(s, id).nome).join(' e ')} premio={porPontos ? `${pontosDoLado(s, s.fim.vencedores[0])} pontos` : vitoria.nome} />
            {venci && <Lacre />}
            <div>
              <p><b>{venci ? 'O mar é seu, capitão.' : `Você ficou em ${podio.findIndex((x) => x.id === euId) + 1}º lugar.`}</b> {s.diario.at(-1).texto}{s.fim.motivo === 'tempo' ? ' O tempo acabou.' : ''}</p>
              <ol className="final">{podio.map((x, i) => { const j = jogador(s, x.id); return <li key={x.id} className={x.id === euId ? 'eu' : ''}><i>{i + 1}</i><Rosto n={j.avatar} cor={COR[j.cor]} t={38} /><span>{j.nome}{j.fora && <small> saiu antes do fim</small>}</span><b>{porPontos ? x.pontos : naUnidade(s, progresso(s, x.id).feito)}</b></li>; })}</ol>
            </div>
          </div>
          {fimExtra}
          <div className="botoes"><button type="button" className={fimExtra ? '' : 'forte'} onClick={aoSair}>Voltar ao porto</button></div>
        </Janela>
      )}
    </div>
  );
}
