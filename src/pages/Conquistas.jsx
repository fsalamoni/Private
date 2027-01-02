/** Conquistas e visuais. O que se ganha contra a IA vale neste aparelho; o que se ganha online vale na conta. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { feitosLocais, lembrar, visualLocal } from '../core/aparelho.js';
import { useConta } from '../core/conta.jsx';
import { BANDEIRAS, CONQUISTAS, DADOS, VELAS, conquistasDe, conquistou, liberado, visualValido } from '../engine/premios.js';
import { Amostra, AmostraDado, Bandeira, premioDe } from '../game/visuais.jsx';

const nomeDe = (id) => CONQUISTAS.find((c) => c.id === id).nome;

function Escolha({ titulo, lista, atual, feitos, escolher, desenhar }) {
  return (
    <div className="escolhas visuais" role="radiogroup" aria-label={titulo}>
      {Object.entries(lista).map(([id, x]) => {
        const livre = liberado(x, feitos);
        return (
          <button key={id} type="button" role="radio" aria-checked={atual === id} disabled={!livre} onClick={() => escolher(id)}>
            {desenhar(id)}<span>{x.nome}</span>{!livre && <small>Ganhe "{nomeDe(x.pede)}"</small>}
          </button>
        );
      })}
    </div>
  );
}

export default function Conquistas() {
  const { fb, perfil, uid } = useConta();
  const [onde, setOnde] = useState(null);
  const online = Boolean(perfil) && onde !== 'aparelho';
  const [local, setLocal] = useState(visualLocal);
  const [erro, setErro] = useState('');
  const feitos = online ? perfil.feitos || {} : feitosLocais();
  const visual = online ? visualValido(perfil.visual, feitos) : local;
  const lista = CONQUISTAS.filter((c) => online || !c.online);
  const mudar = async (x) => {
    const v = { ...visual, ...x };
    setErro('');
    if (!online) { lembrar('visual', v); setLocal(v); return; }
    try { await fb.partida({ op: 'visual', ...v }); } catch (e) { setErro(e.message); }
  };
  return (
    <main className="pagina">
      <h1>Conquistas</h1>
      {perfil && (
        <div className="abas" role="group" aria-label="Onde você jogou">
          <button type="button" aria-pressed={online} onClick={() => setOnde('online')}>Online</button>
          <button type="button" aria-pressed={!online} onClick={() => setOnde('aparelho')}>Neste aparelho</button>
        </div>
      )}
      <p>{online ? 'Contam partidas online com pelo menos duas pessoas até o fim. O visual daqui aparece nas salas.'
        : `Contam partidas suas contra a IA, neste aparelho.${fb && !uid ? ' Online, as conquistas ficam na sua conta.' : ''}`}</p>

      <section className="estaleiro-visual">
        <Amostra visual={visual} t={150} />
        <div>
          <h2>Seu navio e seu dado</h2>
          {erro && <p className="aviso" role="alert">{erro}</p>}
          <h3>Vela</h3>
          <Escolha titulo="Vela" lista={VELAS} atual={visual.vela} feitos={feitos} escolher={(vela) => mudar({ vela })} desenhar={(vela) => <Amostra visual={{ ...visual, vela }} t={52} />} />
          <h3>Bandeira</h3>
          <Escolha titulo="Bandeira" lista={BANDEIRAS} atual={visual.bandeira} feitos={feitos} escolher={(bandeira) => mudar({ bandeira })} desenhar={(bandeira) => <Bandeira visual={{ bandeira }} cor="#a5302a" t={40} />} />
          <h3>Dado</h3>
          <p>Aparece quando é você quem rola, em qualquer função. Espadas marcam o ataque e o escudo marca a defesa. Não muda a sorte.</p>
          <Escolha titulo="Dado" lista={{ '': { nome: 'Cor da função' }, ...DADOS }} atual={visual.dado || ''} feitos={feitos} escolher={(dado) => mudar({ dado })} desenhar={(dado) => <AmostraDado dado={dado} />} />
        </div>
      </section>

      <h2>{conquistasDe(feitos).filter((c) => lista.includes(c)).length} de {lista.length} conquistas</h2>
      <ul className="conquistas">
        {lista.map((c) => {
          const n = Math.min(c.alvo, feitos[c.feito] || 0);
          const premio = premioDe(c.id);
          return (
            <li key={c.id} className={conquistou(c, feitos) ? 'feita' : ''}>
              <b>{c.nome}</b><span>{c.texto}</span>
              {premio && <small>Libera {premio}</small>}
              <progress value={n} max={c.alvo} aria-label={`${c.nome}: ${n} de ${c.alvo}`} /><small className="conta">{n} de {c.alvo}</small>
            </li>
          );
        })}
      </ul>
      {!online && <p><Link to="/replay">Rever a última partida</Link></p>}
    </main>
  );
}
