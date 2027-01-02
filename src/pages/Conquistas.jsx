/** Conquistas. O que se ganha contra a IA e o que se ganha online contam separado; com conta, os dois ficam nela. Daqui também se abre a escolha do visual. */
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { feitosLocais, guardarVisual, rostoLocal, visualLocal } from '../core/aparelho.js';
import { useConta } from '../core/conta.jsx';
import { useGuardado } from '../core/guardado.js';
import { BANDEIRAS, CONQUISTAS, VELAS, conquistasDe, conquistou, liberado, visualValido } from '../engine/premios.js';
import { JanelaAparencia, Retrato } from '../game/aparencia.jsx';
import { Regua } from '../game/pecas.jsx';
import { Amostra, Bandeira, Cera, premioDe } from '../game/visuais.jsx';

export default function Conquistas() {
  const { fb, perfil, uid, salvarPerfil } = useConta();
  useGuardado();
  const [q, setQ] = useSearchParams();
  const [onde, setOnde] = useState(null);
  const online = Boolean(perfil) && onde !== 'aparelho';
  const feitos = online ? perfil.feitos || {} : feitosLocais();
  const avatar = perfil?.avatar ?? rostoLocal();
  const visual = online ? visualValido(perfil.visual, feitos) : visualLocal();
  const lista = CONQUISTAS.filter((c) => online || !c.online);
  const ganhos = (premios) => Object.keys(premios).filter((k) => premios[k].pede && liberado(premios[k], feitos));
  const [velas, bandeiras] = [ganhos(VELAS), ganhos(BANDEIRAS)];
  return (
    <main className="pagina">
      <h1>Conquistas</h1>
      {perfil && (
        <div className="abas" role="group" aria-label="Onde você jogou">
          <button type="button" aria-pressed={online} onClick={() => setOnde('online')}>Online</button>
          <button type="button" aria-pressed={!online} onClick={() => setOnde('aparelho')}>Contra a IA</button>
        </div>
      )}
      <p>{online ? 'Contam partidas online com pelo menos duas pessoas até o fim. O visual daqui aparece nas salas.'
        : `Contam partidas suas contra a IA${perfil ? ', em todos os seus aparelhos.' : `, neste aparelho.${fb && !uid ? ' Com uma conta, elas vão junto para o celular novo.' : ''}`}`}</p>

      <section className="atalho-visual">
        <Retrato avatar={avatar} visual={visual} lugar={0} />
        <div>
          <h2>Seu capitão, navio e dado</h2>
          {velas.length + bandeiras.length ? (
            <><p>Você já ganhou estas velas e bandeiras para o seu navio.</p>
              <ul className="premios">{velas.map((vela) => <li key={vela}><span className="sr">Vela {VELAS[vela].nome}</span><Amostra visual={{ ...visual, vela }} t={54} /></li>)}{bandeiras.map((bandeira) => <li key={bandeira}><span className="sr">Bandeira {BANDEIRAS[bandeira].nome}</span><Bandeira visual={{ bandeira }} t={38} /></li>)}</ul></>
          ) : <p>São 16 capitães, oito navios e dez dados, todos livres. Algumas conquistas ainda dão velas e bandeiras.</p>}
          <button type="button" className="forte" onClick={() => setQ({ visual: 1 })}>Trocar capitão, navio e dado</button>
        </div>
      </section>

      <h2>{conquistasDe(feitos).filter((c) => lista.includes(c)).length} de {lista.length} conquistas</h2>
      <ul className="conquistas">
        {lista.map((c) => {
          const n = Math.min(c.alvo, feitos[c.feito] || 0);
          const premio = premioDe(c.id);
          return (
            <li key={c.id} className={conquistou(c, feitos) ? 'feita' : ''}>
              <Cera id={c.id} feito={conquistou(c, feitos)} t={86} />
              <div><b>{c.nome}</b><p>{c.texto}</p>
                {premio && <small>{conquistou(c, feitos) ? 'Liberou' : 'Libera'} {premio}</small>}
                {conquistou(c, feitos) ? <strong>Conquistada</strong> : <span className="falta-pouco"><Regua n={(n / c.alvo) * 10} de={10} rotulo={`${n} de ${c.alvo}`} /><span aria-hidden="true">{n} de {c.alvo}</span></span>}</div>
            </li>
          );
        })}
      </ul>
      {!online && <p><Link to="/replay">Rever a última partida</Link></p>}
      {q.has('visual') && <JanelaAparencia key={online} avatar={avatar} visual={visual} feitos={feitos} lugar={0}
        salvar={online ? (x) => salvarPerfil({ nome: perfil.nome, lema: perfil.lema || '', ...x }) : guardarVisual} fechar={() => setQ({}, { replace: true })} />}
    </main>
  );
}
