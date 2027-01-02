/** Tutorial guiado: a mesa de verdade com uma lição por vez no alto. O roteiro está em game/tutorial.js. */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { lembrar, rostoLocal, visualLocal } from '../core/aparelho.js';
import { useConta } from '../core/conta.jsx';
import { Figura } from '../game/capa.jsx';
import { visao } from '../engine/engine.js';
import { adotar, cadaUmSeuNavio, PAUSA } from '../game/local.js';
import Mesa from '../game/Mesa.jsx';
import { Regua } from '../game/pecas.jsx';
import { cenaInicial, configTutorial, EU, jogarLicao, jogarRival, PASSOS, vezDoRival } from '../game/tutorial.js';

const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });

export default function Tutorial() {
  const ir = useNavigate();
  const { perfil } = useConta();
  const [capitao] = useState(() => ({ ...(perfil && { nome: perfil.nome }), avatar: perfil?.avatar ?? rostoLocal(), visual: visualLocal() }));
  const [s, setS] = useState(() => { const c = cenaInicial(capitao); return { ...c, jogadores: cadaUmSeuNavio(c.jogadores) }; });
  const [i, setI] = useState(0);
  const titulo = useRef(null);
  const passo = PASSOS[i];
  const ultimo = i === PASSOS.length - 1;

  useEffect(() => { titulo.current?.focus({ preventScroll: true }); if (ultimo) lembrar('tutorial', true); }, [i, ultimo]);

  // Lição cumprida: dá um instante para ver o resultado na mesa antes da próxima.
  const feita = Boolean(passo.pronto?.(s));
  useEffect(() => {
    if (!feita) return undefined;
    const t = setTimeout(() => setI((n) => n + 1), 700);
    return () => clearTimeout(t);
  }, [feita, i]);

  const rival = passo.id === 'rival' && !feita && vezDoRival(s);
  useEffect(() => {
    if (!rival) return undefined;
    const t = setTimeout(() => setS(jogarRival(s)), Math.min(1800, PAUSA[s.diario.at(-1).tipo] || 450));
    return () => clearTimeout(t);
  }, [rival, s]);

  const andando = useRef(false);
  const agir = async (a) => {
    if (andando.current) return;
    const fim = jogarLicao(s, i, a); // confere o caminho inteiro antes de sair do lugar
    if (a.tipo !== 'mover') { setS(fim); return; }
    const navio = fim.navios.find((n) => n.id === a.navio);
    andando.current = true;
    try {
      for (const c of a.caminho.slice(0, -1)) {
        setS({ ...s, navios: s.navios.map((n) => (n.id === navio.id ? { ...n, casa: c } : n)) });
        await espera(170);
      }
      setS(fim);
    } finally { andando.current = false; }
  };

  const continuar = () => { const { licao, ...resto } = s; const c = configTutorial(capitao); adotar(resto, { ...c, jogadores: cadaUmSeuNavio(c.jogadores) }); ir('/partida'); };

  return (
    <div className="com-guia" data-brilho={feita ? undefined : passo.brilho}>
      <section className="licao folha" aria-live="polite">
        <span className="mestre" aria-hidden="true"><Figura n={6} /></span>
        <div className="andamento"><small>Lição {i + 1} de {PASSOS.length}</small><Regua n={i + 1} de={PASSOS.length} rotulo={`Lição ${i + 1} de ${PASSOS.length}`} /></div>
        <h1 ref={titulo} tabIndex={-1}>{passo.titulo}</h1>
        <p>{passo.texto(s)}</p>
        {passo.botao && <button type="button" className="forte" onClick={() => setI(i + 1)}>{passo.botao}</button>}
        {ultimo && <div className="botoes"><button type="button" className="forte" onClick={continuar}>Continuar contra a Zefa</button><Link className="botao" to="/nova">Montar minha partida</Link></div>}
      </section>
      <Mesa s={visao(s, EU)} eu={EU} agir={agir} guia={feita ? null : passo.guia?.(s)} aoSair={() => ir('/')} />
    </div>
  );
}
