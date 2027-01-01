/**
 * A mesa de jogo. Recebe a visão do jogador e uma função `agir(acao)`;
 * não sabe se a partida é local ou online.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { CORES, CUSTOS, LIMITES, TESOUROS } from '../engine/data.js';
import {
  alcance, aliados, alvosDe, caminho, cartasDe, cartasDeTravessia, casasParaNavio, chanceDe, coord, emTratado, ilhasDe, jogador, maisAbundantes,
  movimentosDe, naTempestade, naviosDe, podeAmeacar, podeBanco, podeNegociar, podePagar, pontos, pontosDoLado, quemDecide, tesourosDe, totalCartas,
  linhasDe,
} from '../engine/engine.js';
import { Bordo, CartaEvento } from './Variedade.jsx';
import Tabuleiro from './Tabuleiro.jsx';
import Cinema, { useCinema } from './Cinema.jsx';
import { Contador, Custo, Dado3D as Dado, Icone, Janela, NOME_RECURSO, Rosto } from './pecas.jsx';
import { musica, querCalma, tocar, useAjustes, vibrar } from './som.js';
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
  dado: () => tocar('dado'),
  sorte: () => tocar('dado'),
  batalha: (d, eu) => {
    tocar('canhao'); tocar('canhao', 380);
    tocar(d.venceu ? 'explosao' : 'agua', 450); tocar(d.venceu ? 'agua' : 'explosao', 830);
    tocar('dado', 750);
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
function useSons(s, eu) {
  const ouvido = useRef(s.seq);
  useEffect(() => {
    const novos = s.diario.filter((d) => d.seq > ouvido.current);
    ouvido.current = s.seq;
    novos.slice(-4).forEach((d) => SOM_DE[d.tipo]?.(d, eu, s));
  }, [s, eu]);
  useEffect(() => { musica(true); return () => musica(false); }, []);
}

/** Carta que entra na mão sai voando do mapa até o monte dela. */
function useVoo(mao) {
  const antes = useRef(mao);
  useEffect(() => {
    const a = antes.current;
    antes.current = mao;
    if (!a || !mao || querCalma()) return;
    const palco = document.querySelector('.palco')?.getBoundingClientRect();
    let fila = 0;
    Object.keys(ZERO).forEach((r) => {
      const monte = document.querySelector(`.mao .${r}`);
      const veio = mao[r] - a[r];
      if (!veio || !palco || !monte?.animate) return;
      monte.animate([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: 320, delay: veio > 0 ? 480 : 0 });
      if (veio < 0) return;
      const alvo = monte.getBoundingClientRect();
      const de = `translate(${palco.left + palco.width / 2 - 17}px, ${palco.top + palco.height / 2 - 24}px)`;
      for (let i = 0; i < Math.min(veio, 4); i += 1, fila += 1) {
        const c = document.createElement('i');
        c.className = `voa ${r}`;
        document.body.append(c);
        c.animate([
          { transform: `${de} rotate(-25deg) scale(.3)`, opacity: 0 },
          { transform: `${de} translateY(-36px) rotate(8deg) scale(1.15)`, opacity: 1, offset: 0.3 },
          { transform: `translate(${alvo.left + alvo.width / 2 - 17}px, ${alvo.top - 6}px) scale(.7)`, opacity: 0.9 },
        ], { duration: 560, delay: fila * 90, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'backwards' }).onfinish = () => c.remove();
      }
      tocar('carta', 120);
    });
  }, [mao]);
}

const GRANDES = ['batalha', 'tesouro', 'tempestade', 'sorte', 'dado', 'evento', 'missao', 'erupcao', 'kraken'];
const DURA = { tesouro: 3600, batalha: 3000, dado: 1100, evento: 2600 };
/** Mostra batalhas, tesouros, Tempestade e dados, um de cada vez. */
function useAcontecimentos(s) {
  const visto = useRef(s.seq);
  const [fila, setFila] = useState([]);
  useEffect(() => {
    const novos = s.diario.filter((d) => d.seq > visto.current && GRANDES.includes(d.tipo));
    if (s.seq < visto.current) setFila([]); // o replay voltou no tempo
    visto.current = s.seq;
    if (novos.length) setFila((f) => [...f, ...novos].slice(-3));
  }, [s]);
  useEffect(() => {
    if (!fila.length) return undefined;
    const t = setTimeout(() => setFila((f) => f.slice(1)), DURA[fila[0].tipo] || 1700);
    return () => clearTimeout(t);
  }, [fila]);
  return [fila[0], () => setFila((f) => f.slice(1))];
}

function Acontecimento({ d, s, dispensar }) {
  const carta = d.tipo === 'tesouro' && TESOUROS.find((t) => t.id === d.carta);
  return (
    <button type="button" className={`acontecimento ${d.tipo}`} onClick={dispensar} key={d.seq}>
      {d.tipo === 'batalha' && (
        <>
          <span className="lados">
            <span><Dado n={d.ataque[0]} cor="#c8322a" atraso={700} /><b>+{d.ataque[1]}</b><small>{jogador(s, d.quem).nome}</small></span>
            <em>{d.ataque[0] + d.ataque[1]} × {d.defesa[0] + d.defesa[1]}</em>
            <span><Dado n={d.defesa[0]} cor="#1c2630" atraso={800} /><b>+{d.defesa[1]}</b><small>{d.ilha != null ? s.ilhas[d.ilha].nome : jogador(s, d.rival).nome}</small></span>
          </span>
          <strong>{d.venceu ? 'O ataque venceu' : 'A defesa venceu'}</strong>
        </>
      )}
      {carta && (
        <span className="vira">
          <span className="verso" aria-hidden="true"><Icone nome="xis" t={72} /></span>
          <span className={`carta-tesouro ${carta.tom}${carta.fx.saque ? ' rara' : ''}`}><Icone nome="xis" t={30} /><strong>{carta.titulo}</strong><i>{carta.historia}</i><span>{carta.efeito}</span><small>{jogador(s, d.quem).nome} cavou</small></span>
        </span>
      )}
      {d.tipo === 'sorte' && <><span className="lados"><Dado n={d.dados[0]} cor="#1b6a86" /><Dado n={d.dados[1]} cor="#1b6a86" atraso={90} /></span><strong>{d.texto}</strong></>}
      {d.tipo === 'dado' && <><Dado n={d.dado} cor="#1b6a86" /><span className="sr">{d.texto}</span></>}
      {d.tipo === 'evento' && <CartaEvento id={d.evento} />}
      {['tempestade', 'missao', 'erupcao', 'kraken'].includes(d.tipo) && <strong>{d.texto}</strong>}
    </button>
  );
}

// ------------------------------------------------------------ janelas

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
            <Rosto n={j.avatar} cor={COR[j.cor]} t={28} />{j.nome}<small>{cartasDe(j)} cartas</small>
          </button>
        ))}
      </div>
      <div className="duplo"><Contador rotulo="Você dá" valor={da} max={eu.mao} mudar={setDa} /><Contador rotulo="Você quer" valor={quer} mudar={setQuer} /></div>
      {podeA && <label className="marcar"><input type="checkbox" checked={ameaca} onChange={(e) => setAmeaca(e.target.checked)} /> Ameaçar: se recusar, você pode atacar</label>}
      <p className="nota">Se a troca for aceita, vocês ficam em tratado de paz até o fim do turno.</p>
      <button type="button" className="forte" disabled={nada || !para} onClick={() => { agir({ tipo: 'propor', para, da, quer, ameaca: ameaca && podeA }); fechar(); }}>
        {ameaca ? 'Enviar ameaça' : 'Enviar proposta'}
      </button>
    </Janela>
  );
}

function JanelaBanco({ s, eu, agir, fechar }) {
  const [da, setDa] = useState(ZERO);
  const [quer, setQuer] = useState(null);
  return (
    <Janela titulo="Trocar no banco" fechar={fechar}>
      <p>2 cartas quaisquer viram 1 à sua escolha.</p>
      <Contador rotulo="Entregue 2 cartas" valor={da} max={eu.mao} mudar={setDa} />
      <div className="escolhas" role="radiogroup" aria-label="Receba 1 carta">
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
  if (alvo.navio != null) {
    const o = s.navios.find((x) => x.id === alvo.navio);
    return { n, nome: `navio de ${jogador(s, o.dono).nome}`, p: chanceDe(s, n, alvo), casa: o.casa, vidas: o.vidas };
  }
  const i = s.ilhas[alvo.ilha];
  return { n, nome: i.nome, p: chanceDe(s, n, alvo), casa: i.casas[0], ilha: i };
};

function JanelaAtaque({ s, navio, alvo, agir, fechar }) {
  const { n, nome, p, vidas, ilha } = alvoInfo(s, navio, alvo);
  return (
    <Janela titulo={`Atacar ${nome}?`} fechar={fechar}>
      <p className="chance"><b>{pct(p)}</b> de chance de vencer. Empate é seu.</p>
      <ul className="lista">
        <li>Se vencer: {ilha ? 'a ilha passa a ser sua e vale 1 ponto.' : vidas === 1 ? 'o navio afunda e você ganha 1 Ponto de Saque.' : 'ele perde 1 vida.'}</li>
        <li>Se perder: seu navio perde 1 vida{n.vidas === 1 ? ' e afunda.' : ` e fica com ${n.vidas - 1}.`}</li>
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
  if (p.tipo === 'auxilio') {
    return (
      <Janela titulo="Auxílio aos náufragos"><p>Você está sem navios, ilhas e Cartas de Ponto. Escolha 1 recurso.</p>
        <div className="escolhas">{Object.keys(ZERO).map((k) => <button key={k} type="button" disabled={!s.banco[k]} onClick={() => r({ recurso: k })}><Icone nome={k} />{NOME_RECURSO[k]}</button>)}</div></Janela>
    );
  }
  if (p.tipo === 'roubar') {
    return (
      <Janela titulo={`Roubar ${p.n} cartas de quem?`}><div className="escolhas">
        {p.opcoes.map((id) => { const j = jogador(s, id); return <button key={id} type="button" onClick={() => r({ rival: id })}><Rosto n={j.avatar} cor={COR[j.cor]} t={28} />{j.nome}<small>{cartasDe(j)} cartas</small></button>; })}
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
          <div><h3>Você recebe</h3>{totalCartas(p.da) ? <Custo c={p.da} /> : <span>Nada, só a paz</span>}</div>
          <div><h3>Você entrega</h3>{totalCartas(p.quer) ? <Custo c={p.quer} /> : <span>Nada</span>}</div>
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
      <p className="chance"><b>{pct(a.p)}</b> de chance de o ataque vencer.</p>
      <Contador rotulo="Oferecer suborno" valor={da} max={eu.mao} mudar={setDa} />
      <div className="botoes"><button type="button" className="perigo" onClick={() => r({ da: ZERO })}>Lutar</button><button type="button" className="forte" disabled={!totalCartas(da)} onClick={() => r({ da })}>Oferecer</button></div>
    </Janela>
  );
}

function Naufrago({ s, eu, agir, negociaCom, setJanela }) {
  const minhas = ilhasDe(s, eu.id);
  if (!s.turno.tentou) {
    return <><p className="dica"><b>Você está sem navios.</b> Tire dupla em dois dados e ganhe um navio de graça.</p><button type="button" className="forte" onClick={() => agir({ tipo: 'tentarSorte' })}>Tentar a sorte</button></>;
  }
  const opcoes = [
    podePagar(eu.mao, 'navio') && ['Pagar o navio', { como: 'custo' }, <Custo key="c" c={CUSTOS.navio} />],
    eu.mao.ouro >= 5 && ['Pagar em ouro', { como: 'ouro' }, <Custo key="o" c={{ ouro: 5 }} />],
    eu.saque > 0 && ['Devolver 1 Ponto de Saque', { como: 'ponto' }, <Icone key="p" nome="saque" t={18} />],
    ...minhas.map((i) => [`Abrir mão de ${i.nome}`, { como: 'ilha', ilha: i.id }, <Icone key="i" nome="ilha" t={18} />]),
  ].filter(Boolean);
  return (
    <><p className="dica"><b>Não deu dupla.</b> {opcoes.length ? 'Escolha como voltar ao mar.' : 'Sem recursos para um navio agora. Tente de novo no próximo turno.'}</p>
      <div className="fileira">{opcoes.map(([t, a, i]) => <button key={t} type="button" onClick={() => agir({ tipo: 'resgatar', ...a })}>{t} {i}</button>)}
        {negociaCom && <button type="button" onClick={() => setJanela({ tipo: 'troca' })}>Negociar</button>}
        {podeBanco(s, eu.id) && <button type="button" onClick={() => setJanela({ tipo: 'banco' })}>Trocar 2 por 1</button>}
        {podePagar(eu.mao, 'enterrar') && <button type="button" onClick={() => agir({ tipo: 'enterrar' })}>Enterrar <Custo c={CUSTOS.enterrar} /></button>}
        <button type="button" onClick={() => agir({ tipo: 'passar' })}>Encerrar turno</button></div></>
  );
}

// ------------------------------------------------------------ mesa

/** Quem assiste não tem mão nem vez. */
const PLATEIA = { id: null, mao: null, saque: 0 };

/** Sem `eu`, a mesa vira plateia (espectador e replay). `guia` é a casa que o tutorial quer mostrar. */
export default function Mesa({ s, eu: euId = null, agir: enviar, ocupado, prazo, cobrar, conversa, novidades = 0, aoSair, rodape, erroExterno, fimExtra, guia }) {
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
  const [acont, dispensar] = useAcontecimentos(s);
  const gosto = useAjustes();
  useSons(s, euId);
  const [filme, fimDoFilme] = useCinema(s, euId);
  useVoo(eu?.mao);
  const agora = useAgora(Boolean(prazo || s.terminaEm) && !s.fim);
  const palco = useRef(null);

  const agir = async (a) => {
    setErro('');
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
    if (livres.includes(casa)) { agir({ tipo: 'construir', item: 'navio', casa }); return; }
    setModo(null);
    const k = casasAlvo.indexOf(casa);
    if (k >= 0) { setJanela({ tipo: 'ataque', alvo: alvos[k] }); return; }
    const meu = frota.find((n) => n.casa === casa);
    if (meu) { setSel(meu.id); return; }
    if (passosVisiveis?.has(casa)) irPara(casa);
  };

  // No celular com zoom, leva a vista até o navio escolhido.
  const foco = (escolhendo && s.ilhas[ilhaInicial]?.portos[0]) || (guia ?? null);
  useEffect(() => {
    const el = palco.current;
    if (!el || zoom === 1 || !navio) return;
    el.querySelector(`[data-casa="${navio.casa}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  }, [zoom, navio?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const tempoAcabou = !assistindo && s.terminaEm && !s.fim && agora >= s.terminaEm;
  // Repete a cada 3 s enquanto o servidor não encerrar: ele pode recusar (relógio adiantado, mesa mudou).
  const pedirFim = tempoAcabou ? Math.floor((agora - s.terminaEm) / 3000) : -1;
  useEffect(() => { if (pedirFim >= 0 && !ocupado && s.fase !== 'escolha') Promise.resolve(enviar({ tipo: 'tempoEsgotado' })).catch(() => {}); }, [pedirFim]); // eslint-disable-line react-hooks/exhaustive-deps

  // Perdeu a vez com uma janela de ação aberta: ela não vale mais nem deve reabrir no próximo turno.
  useEffect(() => { if (s.turno.jogador !== euId) setJanela(null); }, [s.turno.jogador, euId]);

  const podeConstruir = meuTurno && ['antes', 'livre'].includes(s.fase);
  const peca = (item, campo, rotulo) => {
    const cheio = navio && navio[campo] >= LIMITES[campo];
    const da = podePagar(eu.mao, item);
    return (
      <button type="button" disabled={!navio || cheio || !da || !podeConstruir} onClick={() => agir({ tipo: 'construir', item, navio: navio.id })}
        title={cheio ? 'Este navio já está no limite' : da ? '' : 'Faltam recursos'}>
        <Icone nome={item} t={20} /><span>{rotulo}</span>{cheio ? <small>no limite</small> : <Custo c={CUSTOS[item]} />}
      </button>
    );
  };
  const negociaCom = meuTurno && (s.fase === 'livre' || (s.fase === 'naufrago' && s.turno.tentou))
    && s.jogadores.some((j) => j.id !== euId && podeNegociar(s, euId, j.id) && !(aliados(s, euId, j.id) && s.turno.trocasAliado.includes(j.id)));
  const ilhaAliada = meuTurno && navio && s.fase === 'livre' && !naTempestade(s, navio.casa)
    && s.ilhas.find((i) => i.dono && i.dono !== euId && aliados(s, i.dono, euId) && i.portos.includes(navio.casa));

  const dica = () => {
    if (s.fim) return assistindo ? <b>{s.diario.at(-1)?.texto}</b> : null;
    const quem = jogador(s, decide);
    if (escolhendo) return <><b>Escolha onde começar.</b> Toque em uma ilha de 1 caveira. Perto de outras ilhas e longe da Tempestade é melhor.</>;
    if (!minha) return <><b>{s.pendente ? `${quem.nome} está respondendo` : s.fase === 'escolha' ? `${quem.nome} escolhe uma ilha` : `Vez de ${quem.nome}`}.</b> {s.diario.at(-1)?.texto}</>;
    if (s.fase === 'antes') return <><b>Sua vez.</b> Construa agora se quiser usar a peça neste turno. Depois role o dado.</>;
    if (modo === 'navio') return <><b>Onde lançar o navio?</b> Toque em uma casa marcada.</>;
    const pts = s.turno.pontos;
    return <><b>{pts} {pts === 1 ? 'movimento' : 'movimentos'} para a frota.</b> {mov ? 'Toque em um ponto claro para navegar.' : 'Este navio não anda mais neste turno.'}</>;
  };

  return (
    <div className={`mesa ${emPe ? 'em-pe' : ''}`}>
      <ol className="placar" aria-label="Placar">
        {s.jogadores.map((j) => {
          const t = pontosDoLado(s, j.id);
          return (
            <li key={j.id} className={j.id === decide ? 'vez' : ''} style={{ '--cor': COR[j.cor] }}>
              <Rosto n={j.avatar} cor={COR[j.cor]} t={34} />
              <span className="quem"><b>{gosto.marcas && `${s.jogadores.indexOf(j) + 1}. `}{j.id === euId ? 'Você' : j.nome}</b>
                <small><Icone nome="navio" t={14} />{j.frota ?? naviosDe(s, j.id).length}<Icone nome="ilha" t={14} />{ilhasDe(s, j.id).length}<Icone nome="saque" t={14} />{j.saque}<Icone nome="carta" t={14} />{cartasDe(j)}</small></span>
              <strong aria-label={`${t} de ${s.meta} pontos`}>{t}<small>/{s.meta}</small></strong>
              {s.equipes > 0 && <em className="equipe">Equipe {j.equipe + 1}: {pontos(s, j.id)} seus</em>}
              <i style={{ width: `${Math.min(100, (t / s.meta) * 100)}%` }} />
              {emTratado(s, j.id) && j.id !== euId && <span className="selo">em paz</span>}
            </li>
          );
        })}
      </ol>

      <section className="palco" ref={palco}>
        <div style={{ width: `${zoom * 100}%`, height: zoom > 1 ? 'auto' : '100%' }}>
          <Tabuleiro s={s} cores={cores} eu={euId} deitado={emPe && s.colunas > linhasDe(s)} selecionado={navio?.id} passos={modo ? null : passosVisiveis}
            alvos={casasAlvo} xs={xs} livres={livres} aoTocar={tocar} foco={foco} />
        </div>
      </section>
      <div className="ferramentas">
        <button type="button" onClick={() => setZoom(zoom === 1 ? 1.7 : zoom === 1.7 ? 2.6 : 1)} aria-label="Mudar o zoom do mapa">{zoom === 1 ? 'Ampliar' : zoom === 1.7 ? 'Ampliar mais' : 'Ver tudo'}</button>
        <button type="button" aria-pressed={aba === 'diario'} onClick={() => setAba('diario')}>Diário</button>
        {conversa && <button type="button" onClick={() => setAba('conversa')}>Conversa{novidades > 0 && <b className="conta">{novidades}<span className="sr"> {novidades === 1 ? 'recado novo' : 'recados novos'}</span></b>}</button>}
        <button type="button" onClick={() => setAba('regras')}>Regras</button>
        <button type="button" onClick={() => setAba('ajustes')}>Ajustes</button>
        {s.terminaEm && !s.fim && <span className="tempo">Fim em {relogio(s.terminaEm - agora)}</span>}
        {prazo && !s.fim && (agora < prazo ? <span className="tempo">Jogada: {relogio(prazo - agora)}</span>
          : cobrar && decide !== euId && <button type="button" className="forte" onClick={cobrar}>Seguir sem esperar</button>)}
        <button type="button" onClick={aoSair}>Sair</button>
      </div>

      {acont && <Acontecimento d={acont} s={s} dispensar={dispensar} />}

      <section className="convés" aria-label={assistindo ? 'O que está acontecendo' : 'Suas ações'}>
        {!assistindo && <div className="mao" aria-label="Suas cartas">
          {Object.keys(ZERO).map((r) => <span key={r} className={r}><Icone nome={r} t={24} /><b>{eu.mao?.[r] ?? 0}</b><small>{NOME_RECURSO[r]}</small></span>)}
        </div>}
        <Bordo s={s} eu={euId} />
        {(erro || erroExterno) && <p className="aviso" role="alert">{erro || erroExterno}</p>}
        {s.fase === 'naufrago' && meuTurno ? <Naufrago s={s} eu={eu} agir={agir} negociaCom={negociaCom} setJanela={setJanela} /> : <p className="dica" aria-live="polite">{dica()}</p>}

        {escolhendo && ilhaInicial != null && s.ilhas[ilhaInicial] && (
          <button type="button" className="forte" onClick={() => agir({ tipo: 'escolherIlha', ilha: ilhaInicial })}>Começar em {s.ilhas[ilhaInicial].nome}</button>
        )}

        {meuTurno && s.fase !== 'naufrago' && s.fase !== 'escolha' && (
          <>
            {frota.length > 1 && (
              <div className="frota" role="radiogroup" aria-label="Navio selecionado">
                {frota.map((n, i) => <button key={n.id} type="button" role="radio" aria-checked={navio?.id === n.id} onClick={() => setSel(n.id)}>Navio {i + 1}<small>{coord(s, n.casa)}, {n.vidas} {n.vidas === 1 ? 'vida' : 'vidas'}</small></button>)}
              </div>
            )}
            {(alvos.length > 0 || xs.length > 0 || negociaCom || podeBanco(s, euId) || ilhaAliada) && (
              <div className="fileira agora">
                {alvos.map((a) => { const i = alvoInfo(s, navio.id, a); return <button key={JSON.stringify(a)} type="button" className="perigo" onClick={() => setJanela({ tipo: 'ataque', alvo: a })}>Atacar {i.nome} ({pct(i.p)})</button>; })}
                {xs.slice(0, 1).map((x) => <button key={x} type="button" className="ouro" onClick={() => agir({ tipo: 'cavar', navio: navio.id, x })}>Cavar o tesouro</button>)}
                {ilhaAliada && <button type="button" onClick={() => agir({ tipo: 'pedirIlha', ilha: ilhaAliada.id })}>Pedir {ilhaAliada.nome}</button>}
                {negociaCom && <button type="button" onClick={() => setJanela({ tipo: 'troca' })}>Negociar</button>}
                {podeBanco(s, euId) && s.fase === 'livre' && <button type="button" onClick={() => setJanela({ tipo: 'banco' })}>Trocar 2 por 1</button>}
              </div>
            )}
            <div className="estaleiro">
              <button type="button" disabled={frota.length >= 3 || !podePagar(eu.mao, 'navio') || !casasParaNavio(s, euId).length} aria-pressed={modo === 'navio'} onClick={() => setModo(modo ? null : 'navio')}>
                <Icone nome="navio" t={20} /><span>Navio</span>{frota.length >= 3 ? <small>no limite</small> : <Custo c={CUSTOS.navio} />}</button>
              {peca('canhao', 'canhoes', 'Canhão')}{peca('mastro', 'mastros', 'Mastro')}{peca('vida', 'vidas', 'Vida')}
              <button type="button" disabled={!podePagar(eu.mao, 'enterrar')} onClick={() => agir({ tipo: 'enterrar' })}><Icone nome="saque" t={20} /><span>Enterrar</span><Custo c={CUSTOS.enterrar} /></button>
            </div>
            {s.fase === 'antes'
              ? <button type="button" className="forte" onClick={() => agir({ tipo: 'rolar' })}>Rolar o dado</button>
              : <button type="button" className="forte" onClick={() => agir({ tipo: 'passar' })}>Encerrar turno</button>}
          </>
        )}
        {rodape}
      </section>

      {minha && s.pendente && !acont && <Resposta key={s.seq} s={s} eu={eu} agir={agir} />}
      {janela?.tipo === 'ataque' && navio && alvos.some((a) => a.navio === janela.alvo.navio && a.ilha === janela.alvo.ilha) && <JanelaAtaque s={s} navio={navio.id} alvo={janela.alvo} agir={agir} fechar={() => setJanela(null)} />}
      {janela?.tipo === 'troca' && <JanelaTroca s={s} eu={eu} agir={agir} fechar={() => setJanela(null)} />}
      {janela?.tipo === 'banco' && <JanelaBanco s={s} eu={eu} agir={agir} fechar={() => setJanela(null)} />}
      {janela?.tipo === 'pedagio' && <JanelaPedagio eu={eu} confirmar={janela.confirmar} fechar={() => setJanela(null)} />}
      {aba === 'diario' && <Janela titulo="Diário de bordo" fechar={() => setAba(null)}><ol className="diario">{[...s.diario].reverse().map((d) => <li key={d.seq} style={{ '--cor': COR[jogador(s, d.quem)?.cor] || '#7d97a5' }}>{d.texto}</li>)}</ol></Janela>}
      {aba === 'conversa' && <Janela titulo="Conversa da mesa" fechar={() => setAba(null)}>{conversa}</Janela>}
      {aba === 'regras' && <Janela titulo="Regras" className="larga" fechar={() => setAba(null)}><Regras embutida /></Janela>}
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
          <button type="button" className={fimExtra ? '' : 'forte'} onClick={aoSair}>Voltar ao porto</button>
        </Janela>
      )}
    </div>
  );
}
