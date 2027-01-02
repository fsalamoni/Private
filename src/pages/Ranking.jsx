/** Ranking da temporada (o mês) e de sempre. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Exige, useConta } from '../core/conta.jsx';
import { conquistasDe, nomeTemporada, temporadaAnterior, temporadaDe } from '../engine/premios.js';
import { Carregando } from '../game/pecas.jsx';
import { Bandeira, Busto, Cartaz, Vazio } from '../game/visuais.jsx';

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
  if (!lista) return <Carregando>Contando os saques…</Carregando>;
  if (!lista.length) return <Vazio figura={0} titulo={anterior ? 'Ninguém pontuou nessa temporada' : 'O cartaz ainda está em branco'}>{!anterior && <><p>A primeira partida online com outra pessoa abre o ranking.</p><Link className="botao forte" to="/salas">Procurar uma sala</Link></>}</Vazio>;
  const fora = !lista.some((p) => p.id === uid);
  const [um, ...resto] = lista;
  const conta = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const jogos = (p) => (temporada ? p.partidas : p.disputadas);
  return (
    <div className="com-cartaz">
    <section aria-label="Primeiro lugar">
      <Cartaz n={um.avatar} premio={temporada ? conta(um.pontos, 'ponto', 'pontos') : conta(um.vitorias, 'vitória', 'vitórias')} nome={<Link to={`/capitao/${um.id}`}>{um.nome}</Link>}>
        <p>{um.id === uid ? 'É você, no 1º lugar' : '1º lugar'}, {temporada ? `${conta(um.vitorias, 'vitória', 'vitórias')} em ${jogos(um)}` : `em ${conta(jogos(um), 'partida', 'partidas')}`}</p></Cartaz>
    </section>
    <div>
    {fora && <p className="destaque-linha">{eu && (temporada ? eu.partidas : eu.disputadas) ? <>Você tem {temporada ? `${eu.pontos} ${eu.pontos === 1 ? 'ponto' : 'pontos'}` : `${eu.vitorias || 0} ${eu.vitorias === 1 ? 'vitória' : 'vitórias'}`} e ainda está fora dos 50 primeiros.</> : anterior ? 'Você não jogou nessa temporada.' : 'Você ainda não está no ranking.'} {!anterior && <Link to="/salas">Jogar agora</Link>}</p>}
    <ol className="ranking postos" start={2}>{resto.map((p, i) => {
      const n = conquistasDe(p.feitos).length;
      return (
        <li key={p.id} className={p.id === uid ? 'eu' : ''}><b>{i + 2}</b><Busto n={p.avatar} />
          <span><Link to={`/capitao/${p.id}`}>{p.nome}</Link>{temporada ? <small>{conta(p.vitorias, 'vitória', 'vitórias')} em {jogos(p)}</small> : <small>{p.lema || (n ? conta(n, 'conquista', 'conquistas') : '')}</small>}</span>
          <Bandeira visual={p.visual} t={30} />
          <strong>{temporada ? p.pontos : p.vitorias}<small>{temporada ? (p.pontos === 1 ? 'ponto' : 'pontos') : `${p.vitorias === 1 ? 'vitória' : 'vitórias'} em ${jogos(p)}`}</small></strong></li>
      );
    })}</ol>
    {!resto.length && <p>Ninguém mais pontuou. O segundo lugar está livre.</p>}
    </div>
    </div>
  );
}

function Tela() {
  const agora = temporadaDe(Date.now());
  const passada = temporadaAnterior(agora);
  const [aba, setAba] = useState(agora);
  const ABAS = [[agora, `Temporada de ${nomeTemporada(agora).split(' ')[0]}`], [passada, `Passada (${nomeTemporada(passada).split(' ')[0]})`], ['', 'De sempre']];
  return (
    <main className="pagina"><h1>Ranking</h1>
      <div className="abas" role="group" aria-label="Período">{ABAS.map(([k, t]) => <button key={k} type="button" aria-pressed={aba === k} onClick={() => setAba(k)}>{t}</button>)}</div>
      <p>{aba ? 'A temporada dura um mês. Vitória vale 3 pontos e jogar até o fim vale 1. Os três primeiros ganham a bandeira Coroa.' : 'Vitórias desde o começo.'} Contam partidas online com pelo menos duas pessoas.</p>
      <Lista key={aba} temporada={aba} anterior={aba === passada} />
    </main>
  );
}

export default function Ranking() { return <Exige><Tela /></Exige>; }
