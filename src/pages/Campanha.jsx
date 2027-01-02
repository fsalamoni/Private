/** Campanha contra a IA: a rota dos oito capítulos, desenhada numa carta náutica. */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { rostoLocal, visualLocal } from '../core/aparelho.js';
import { useConta } from '../core/conta.jsx';
import { useGuardado } from '../core/guardado.js';
import { CORES, MODOS } from '../engine/data.js';
import { CAPITAES, MAPAS } from '../engine/extras.js';
import { CAPITULOS, capitulosVencidos, configDe } from '../game/campanha.js';
import { CartaMar, Figura, Ilha } from '../game/capa.jsx';
import { Lacre } from '../game/cartas.jsx';
import { cadaUmSeuNavio, comecar } from '../game/local.js';
import { Icone, Rosa, Rosto } from '../game/pecas.jsx';
import { querCalma } from '../game/som.js';
import { EscolhaCapitao } from '../game/Variedade.jsx';
import { NIVEIS } from './Local.jsx';

/** Onde cada capítulo fica na carta, em % da largura e da altura. */
const PONTOS = [[17, 84], [50, 87], [83, 80], [82, 53], [50, 57], [17, 49], [22, 17], [64, 21]];
const TRECHOS = PONTOS.slice(1).map(([x, y], i) => { const [a, b] = PONTOS[i]; return `M${a} ${b}Q${(a + x) / 2 + (y - b) / 4} ${(b + y) / 2 + (i % 2 ? 7 : -7)} ${x} ${y}`; });

export default function Campanha() {
  const ir = useNavigate();
  const { perfil } = useConta();
  const avatar = perfil?.avatar ?? rostoLocal();
  const chegou = useGuardado();
  const vencidos = capitulosVencidos();
  const proximo = Math.min(vencidos, CAPITULOS.length - 1);
  const [k, setK] = useState(proximo);
  useEffect(() => { if (chegou) setK(proximo); }, [chegou]); // o progresso da conta chegou depois de a tela abrir
  const [capitao, setCapitao] = useState('');
  const [erro, setErro] = useState('');
  const ficha = useRef(null);
  const abrir = (n) => {
    setK(n); setErro('');
    // no celular a ficha fica embaixo da carta: a tela vai até ela
    if (matchMedia('(max-width: 900px)').matches) ficha.current.scrollIntoView({ behavior: querCalma() ? 'auto' : 'smooth', block: 'start' });
  };
  const zarpar = () => {
    try {
      const c = configDe(k, { nome: perfil?.nome, avatar, capitao });
      comecar({ ...c, jogadores: cadaUmSeuNavio(c.jogadores.map((j) => (j.ia ? j : { ...j, visual: visualLocal() }))) }, k); ir('/partida');
    } catch (e) { setErro(e.message); }
  };
  const c = CAPITULOS[k];
  const estado = (n) => (n < vencidos ? 'vencido' : n === vencidos ? 'aberto' : 'trancado');
  const extras = [c.capitaes && 'capitães', c.eventos && 'eventos', c.missoes && 'missões'].filter(Boolean);
  return (
    <main className="pagina campanha">
      <h1>Campanha</h1>
      <p>{vencidos} de {CAPITULOS.length} ilhas vencidas. Vença uma para abrir a seguinte.</p>
      {vencidos >= CAPITULOS.length && <p className="lenda"><Lacre /> Você venceu a campanha. Seu nome é lenda nos sete mares.</p>}
      <div className="expedicao">
        <div className="carta-rota folha graduada">
          <Rosa t={120} cor="var(--tinta2)" fundo="#b9cfce" />
          <svg className="derrota" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{TRECHOS.map((d, i) => <path key={d} d={d} className={i < vencidos ? 'feito' : ''} />)}</svg>
          <ol>{CAPITULOS.map((x, n) => (
            <li key={x.titulo} className={estado(n)} style={{ left: `${PONTOS[n][0]}%`, top: `${PONTOS[n][1]}%` }}>
              <button type="button" className="limpo" aria-pressed={n === k} onClick={() => abrir(n)}>
                <Ilha mapa={x.mapa} />
                {n < vencidos && <Icone nome="xis" t={34} />}
                {n === vencidos && <Icone nome="navio" t={46} />}
                <span><b>{n + 1}</b> {x.titulo}<span className="sr">, {estado(n)}</span></span>
              </button>
            </li>
          ))}</ol>
        </div>
        <section className="capitulo folha graduada" ref={ficha} aria-live="polite">
          <div className="vista-mar"><CartaMar tema={c.mapa} /><div aria-hidden="true">{c.rivais.map((r, i) => <Figura key={r.nome} n={avatar + i + 1} />)}</div></div>
          <div className="texto">
            <small>Capítulo {k + 1}{estado(k) === 'vencido' ? ', vencido' : ''}</small>
            <h2>{c.titulo}</h2>
            <p className="etiquetas-rota"><span className="etiqueta">{MAPAS[c.mapa].nome}</span>{c.modo && <span className="etiqueta rival">{MODOS[c.modo].nome}</span>}<span className="etiqueta">até {c.meta} pontos</span>{extras.map((x) => <span key={x} className="etiqueta boa">{x}</span>)}</p>
            <ul className="rivais">{c.rivais.map((r, i) => (
              <li key={r.nome + i}><Rosto n={avatar + i + 1} cor={CORES[i + 1].hex} t={46} /><div><b>{r.nome}{r.capitao && `, ${CAPITAES[r.capitao].titulo}`}</b><small>{c.modo && i === 1 ? 'Aliado, ' : ''}IA {NIVEIS[r.nivel]}{r.capitao && `. ${CAPITAES[r.capitao].poder}`}</small></div></li>
            ))}</ul>
            <p className="historia">{c.historia}</p>
            {erro && <p className="aviso" role="alert">{erro}</p>}
          </div>
          <footer>
            {estado(k) === 'trancado' ? <><p>Vença {vencidos === k - 1 ? `“${CAPITULOS[k - 1].titulo}”` : `os ${k - vencidos} capítulos anteriores`} para abrir.</p><button type="button" disabled>Zarpar</button></> : (
              <>{c.capitaes && <EscolhaCapitao de="você" valor={capitao} mudar={setCapitao} />}
                <button type="button" className="forte" onClick={zarpar}>{estado(k) === 'aberto' ? 'Zarpar' : 'Jogar de novo'}</button></>
            )}
          </footer>
        </section>
      </div>
      <p className="nota">{perfil ? 'O progresso fica guardado na sua conta.' : 'O progresso fica guardado neste aparelho. Com uma conta, ele vai junto para o celular novo.'} Começar um capítulo substitui a partida local em andamento. <Link to="/nova">Montar uma partida livre</Link></p>
    </main>
  );
}
