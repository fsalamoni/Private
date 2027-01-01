/** Ranking da temporada (o mês) e de sempre. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Exige, useConta } from '../core/conta.jsx';
import { conquistasDe, nomeTemporada, temporadaAnterior, temporadaDe } from '../engine/premios.js';
import { Rosto } from '../game/pecas.jsx';
import { Bandeira } from '../game/visuais.jsx';

const ordem = (a, b) => b.pontos - a.pontos || b.vitorias - a.vitorias || a.partidas - b.partidas;

function Lista({ temporada, anterior }) {
  const { fb, uid } = useConta();
  const [lista, setLista] = useState(null);
  const [eu, setEu] = useState(null); // para quem está fora dos 50 primeiros
  useEffect(() => {
    const { collection, getDocs, limit, orderBy, query } = fb.F;
    const q = temporada ? query(collection(fb.db, 'temporadas', temporada, 'capitaes'), orderBy('pontos', 'desc'), limit(50))
      : query(collection(fb.db, 'perfis'), orderBy('vitorias', 'desc'), limit(50));
    getDocs(q).then((s) => { const l = s.docs.map((d) => ({ id: d.id, ...d.data() })); setLista(temporada ? l.sort(ordem) : l); }, () => setLista([]));
    const { doc, getDoc } = fb.F;
    getDoc(temporada ? doc(fb.db, 'temporadas', temporada, 'capitaes', uid) : doc(fb.db, 'perfis', uid)).then((d) => setEu(d.data() || null), () => {});
  }, [fb, temporada, uid]);
  if (!lista) return <p>Carregando…</p>;
  if (!lista.length) return <p>{anterior ? 'Ninguém pontuou nessa temporada.' : 'Ninguém pontuou ainda. A primeira partida online com outra pessoa abre o ranking.'}</p>;
  const fora = !lista.some((p) => p.id === uid);
  return (
    <>
    {fora && <p className="destaque-linha">{eu && (temporada ? eu.partidas : eu.disputadas) ? <>Você tem {temporada ? `${eu.pontos} ${eu.pontos === 1 ? 'ponto' : 'pontos'}` : `${eu.vitorias || 0} ${eu.vitorias === 1 ? 'vitória' : 'vitórias'}`} e ainda está fora dos 50 primeiros.</> : anterior ? 'Você não jogou nessa temporada.' : 'Você ainda não está no ranking.'} {!anterior && <Link to="/salas">Jogar agora</Link>}</p>}
    <ol className="ranking">{lista.map((p, i) => {
      const n = conquistasDe(p.feitos).length;
      const jogos = temporada ? p.partidas : p.disputadas;
      return (
        <li key={p.id} className={p.id === uid ? 'eu' : ''}><b>{i + 1}</b><Rosto n={p.avatar} t={40} />
          <span><Link to={`/capitao/${p.id}`}>{p.nome}</Link>{temporada ? <small>{p.vitorias} {p.vitorias === 1 ? 'vitória' : 'vitórias'} em {jogos}</small> : <small>{p.lema || (n ? `${n} ${n === 1 ? 'conquista' : 'conquistas'}` : '')}</small>}</span>
          <Bandeira visual={p.visual} t={26} />
          <strong>{temporada ? p.pontos : p.vitorias}<small>{temporada ? (p.pontos === 1 ? 'ponto' : 'pontos') : `${p.vitorias === 1 ? 'vitória' : 'vitórias'} em ${jogos}`}</small></strong></li>
      );
    })}</ol>
    </>
  );
}

function Tela() {
  const agora = temporadaDe(Date.now());
  const passada = temporadaAnterior(agora);
  const [aba, setAba] = useState(agora);
  const ABAS = [[agora, `Temporada de ${nomeTemporada(agora).split(' ')[0]}`], [passada, `Passada (${nomeTemporada(passada).split(' ')[0]})`], ['', 'De sempre']];
  return (
    <main className="pagina estreita"><h1>Ranking</h1>
      <div className="abas" role="group" aria-label="Período">{ABAS.map(([k, t]) => <button key={k} type="button" aria-pressed={aba === k} onClick={() => setAba(k)}>{t}</button>)}</div>
      <p>{aba ? 'A temporada dura um mês. Vitória vale 3 pontos e jogar até o fim vale 1. Os três primeiros ganham a bandeira Coroa.' : 'Vitórias desde o começo.'} Contam partidas online com pelo menos duas pessoas.</p>
      <Lista key={aba} temporada={aba} anterior={aba === passada} />
    </main>
  );
}

export default function Ranking() { return <Exige><Tela /></Exige>; }
