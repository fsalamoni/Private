/** Salas, sala de espera e partida online, de dentro ou da plateia. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAcao, useAmigos } from '../core/amigos.jsx';
import { Exige, useConta } from '../core/conta.jsx';
import { estreou } from '../core/medir.js';
import { CORES } from '../engine/data.js';
import { conquistasDe } from '../engine/premios.js';
import Mesa from '../game/Mesa.jsx';
import { Carregando, Janela, Rosto } from '../game/pecas.jsx';
import { Busto, NovasConquistas, Vazio } from '../game/visuais.jsx';
import { Assentos, Conversa, Espera, regrasDaSala, useRecados } from './Espera.jsx';
import { Opcoes } from './Local.jsx';

const HEX = Object.fromEntries(CORES.map((c) => [c.id, c.hex]));

const SALA = { nome: '', publica: true, modo: 'livre', vagas: 4, meta: 10, minutos: 0, mapa: 'classico', desenho: null, capitaes: false, eventos: false, missoes: false };

function Salas() {
  const { fb, uid, config, convidado } = useConta();
  const ir = useNavigate();
  const { ocupado, erro, fazer } = useAcao();
  const [minhas, setMinhas] = useState(null);
  const [publicas, setPublicas] = useState(null);
  const [aoVivo, setAoVivo] = useState([]);
  const [q] = useSearchParams();
  const convite = (q.get('codigo') || '').toUpperCase().slice(0, 6); // veio do link de uma sala privada
  const [codigo, setCodigo] = useState(convite);
  const [nova, setNova] = useState(null);
  useEffect(() => {
    const { collection, limit, onSnapshot, query, where } = fb.F;
    const p = collection(fb.db, 'partidas');
    const ler = (set) => (s) => set(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    const a = onSnapshot(query(p, where('membros', 'array-contains', uid), where('status', 'in', ['sala', 'jogando']), limit(20)), ler(setMinhas), () => setMinhas([]));
    const b = onSnapshot(query(p, where('publica', '==', true), where('status', '==', 'sala'), limit(30)), ler(setPublicas), () => setPublicas([]));
    const c = onSnapshot(query(p, where('publica', '==', true), where('status', '==', 'jogando'), limit(12)), ler(setAoVivo), () => {});
    return () => { a(); b(); c(); };
  }, [fb, uid]);
  const chamar = q.get('abrir') === '1' && !convidado; // "Chamar amigos", na página de entrada
  const abrir = (r) => r && ir(`/sala/${r.id}`, { replace: Boolean(convite) || chamar });
  const entrar = (c) => fazer(() => fb.partida({ op: 'entrar', codigo: c })).then(abrir);
  const tentou = useRef(false);
  useEffect(() => { if (convite.length === 6 && !tentou.current) { tentou.current = true; entrar(convite); } }, [convite]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (chamar && !tentou.current) { tentou.current = true; fazer(() => fb.partida({ op: 'criar', ...SALA, publica: false, tempoTurno: config.tempoTurno || 120 })).then(abrir); } }, [chamar]); // eslint-disable-line react-hooks/exhaustive-deps
  const linha = (p, botao) => (
    <li key={p.id}>
      <div><b>{p.nome}</b><small>{regrasDaSala(p)}</small></div>
      <span className="assentos">{p.assentos.map((a) => <Rosto key={a.id} n={a.avatar} cor={HEX[a.cor]} t={40} />)}{Array.from({ length: p.vagas - p.assentos.length }, (_, i) => <i key={i} />)}<small>{p.assentos.length} de {p.vagas} lugares</small></span>
      {botao}
    </li>
  );
  const emAberto = minhas?.toSorted((a, b) => Number(b.vez === uid) - Number(a.vez === uid));
  const outras = publicas?.filter((p) => !p.membros.includes(uid) && !p.expulsos?.includes(uid)).sort((a, b) => Number(a.assentos.length >= a.vagas) - Number(b.assentos.length >= b.vagas));
  return (
    <main className="pagina">
      <h1>Salas</h1>
      {config.manutencao && <p className="aviso">As salas estão em manutenção. O jogo contra a IA continua funcionando.</p>}
      <div className="cais">
        {!convidado && <section className="cais-principal"><div><h2>Tripulação à espera</h2><p>A partida rápida coloca você na sala aberta mais cheia, ou abre uma nova se não houver nenhuma.</p><div className="botoes">
        <button type="button" className="forte" disabled={config.manutencao || ocupado} onClick={() => fazer(() => fb.partida({ op: 'rapida' })).then(abrir)}>Partida rápida</button>
        <button type="button" disabled={config.manutencao} onClick={() => setNova({ ...SALA, tempoTurno: config.tempoTurno || 120 })}>Criar sala</button></div></div><Busto n={1} /></section>}
        <form className="bilhete folha graduada" onSubmit={(e) => { e.preventDefault(); entrar(codigo); }}>
          <label htmlFor="codigo">Código da sala</label>
          <input id="codigo" className="letras" placeholder="ABC123" value={codigo} maxLength={6} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          <small>São 6 letras ou números.</small>
          <button type="submit" disabled={ocupado || codigo.length !== 6}>Entrar com código</button>
        </form>
      </div>
      {erro && !nova && <p className="aviso" role="alert">{erro}</p>}
      {emAberto?.length > 0 && <><h2>Suas partidas</h2><ul className="mesas">{emAberto.map((p) => linha(p, <Link className="botao" to={`/sala/${p.id}`}>{p.vez === uid ? 'Jogar' : 'Abrir'}</Link>))}</ul></>}
      {convidado ? <p>Como convidado, você entra com o código que recebeu. <Link to="/entrar" state={{ de: '/salas' }}>Crie uma conta</Link> para abrir salas, jogar com qualquer pessoa e ter amigos.</p> : <h2>Salas abertas</h2>}
      {convidado ? null : !outras ? <Carregando>Procurando salas…</Carregando> : outras.length === 0
        ? <Vazio figura={5} titulo="Nenhuma vela no horizonte"><p>Nenhuma sala esperando gente agora. Crie a sua e mande o código para a turma.</p></Vazio>
        : <ul className="mesas">{outras.map((p) => linha(p, p.assentos.length >= p.vagas ? <span className="etiqueta">Cheia</span> : <button type="button" disabled={ocupado} onClick={() => fazer(() => fb.partida({ op: 'entrar', id: p.id })).then(abrir)}>Entrar</button>))}</ul>}
      {aoVivo.some((p) => !p.membros.includes(uid)) && <><h2>Ao vivo agora</h2><ul className="mesas">{aoVivo.filter((p) => !p.membros.includes(uid)).map((p) => linha(p, <Link className="botao" to={`/sala/${p.id}`}>Assistir</Link>))}</ul></>}
      <p className="nota">Prefere campeonato? <Link to="/torneios">Veja os torneios</Link>. Procurando uma partida que acabou? <Link to="/perfil?aba=diario">Veja no seu diário</Link>.</p>
      {nova && (
        <Janela titulo="Criar sala" fechar={() => setNova(null)}>
          <form onSubmit={(e) => { e.preventDefault(); fazer(() => fb.partida({ op: 'criar', ...nova })).then(abrir); }}>
            <label>Nome da sala<input value={nova.nome} maxLength={40} placeholder="Deixe vazio para usar seu nome" onChange={(e) => setNova({ ...nova, nome: e.target.value })} /></label>
            <Opcoes v={nova} mudar={setNova} turno />
            <label className="marcar"><input type="checkbox" checked={nova.publica} onChange={(e) => setNova({ ...nova, publica: e.target.checked })} /> Mostrar na lista e deixar qualquer pessoa entrar ou assistir</label>
            {erro && <p className="aviso" role="alert">{erro}</p>}
            <button type="submit" className="forte" disabled={ocupado}>Criar sala</button>
          </form>
        </Janela>
      )}
    </main>
  );
}

/** Na janela de fim: revanche, replay, conquistas e convite de amizade para quem jogou junto. */
function Depois({ p, id, novas }) {
  const { fb, uid, convidado } = useConta();
  const ir = useNavigate();
  const { ocupado, erro, fazer } = useAcao();
  const amigos = useAmigos();
  const novosRostos = amigos && !convidado ? p.assentos.filter((a) => !a.ia && !a.convidado && a.id !== uid && !amigos.some((x) => x.uid === a.id)) : [];
  return (
    <>
      <NovasConquistas lista={novas} />
      {erro && <p className="aviso" role="alert">{erro}</p>}
      {convidado && <p>Gostou? <Link to="/entrar" state={{ de: `/sala/${id}` }}>Crie uma conta</Link> e guarde seu nome, seus amigos e sua posição no ranking.</p>}
      <div className="botoes">
        {novosRostos.map((a) => <button key={a.id} type="button" disabled={ocupado} onClick={() => fazer(() => fb.partida({ op: 'amizade', uid: a.id, acao: 'pedir' }))}>Adicionar {a.nome}</button>)}
        <Link className="botao" to={`/replay/${id}`}>Ver replay</Link>
        {p.torneio ? <Link className="botao forte" to={`/torneio/${p.torneio}`}>Ver torneio</Link>
          : <button type="button" className="forte" disabled={ocupado} onClick={() => fazer(() => fb.partida({ op: 'revanche', id })).then((r) => r && ir(`/sala/${r.id}`))}>{p.revanche ? 'Entrar na revanche' : 'Revanche'}</button>}
      </div>
    </>
  );
}

function Sala({ id }) {
  const { fb, uid, perfil } = useConta();
  const [antes] = useState(() => conquistasDe(perfil.feitos)); // para mostrar só as que vierem desta mesa
  const ir = useNavigate();
  const [p, setP] = useState(undefined);
  const [meu, setMeu] = useState(null); // maos/{uid}: mão, missão e, na Névoa, os navios e o diário que esta pessoa vê
  const [saindo, setSaindo] = useState(false);
  const { ocupado, erro, fazer } = useAcao();
  const cobrando = useRef(false);
  const esteve = useRef(false); // separa "fui tirado" de "nunca entrei" quando a leitura da sala é negada
  if (p?.membros.includes(uid)) esteve.current = true;
  const recados = useRecados(id, Boolean(p?.membros.includes(uid)));
  useEffect(() => {
    const { doc, onSnapshot } = fb.F;
    const a = onSnapshot(doc(fb.db, 'partidas', id), (d) => setP(d.data() || null), () => setP(null));
    const b = onSnapshot(doc(fb.db, 'partidas', id, 'maos', uid), (d) => setMeu(d.data() || null), () => {});
    return () => { a(); b(); };
  }, [fb, id, uid]);
  const jogando = p?.status === 'jogando' && p.membros.includes(uid);
  useEffect(() => { if (jogando) estreou(); }, [jogando]);
  const anterior = useRef(null);
  const s = useMemo(() => {
    if (!p?.visao) return null;
    const v = JSON.parse(p.visao);
    if (!p.membros.includes(uid)) return v; // plateia
    if (!meu?.mao) return null;
    // A mão (e, na Névoa, o diário) vem de maos/{uid}, por outra escuta: espera as duas chegarem na mesma versão,
    // senão a notícia compara o diário novo com a mão velha, e sons e animações (que seguem o seq) perdem ou repetem linhas.
    // `maos` diz em que versão a mão mudou por último: o servidor não regrava a que ficou igual.
    if (meu.versao !== (p.maos?.[uid] ?? p.versao) && anterior.current) return anterior.current;
    v.jogadores = v.jogadores.map((j) => (j.id === uid ? { ...j, mao: meu.mao, missao: meu.missao ?? null } : j));
    if (meu.navios) v.navios = meu.navios;
    if (meu.diario) v.diario = JSON.parse(meu.diario);
    anterior.current = v;
    return v;
  }, [p?.visao, p?.versao, p?.maos, p?.membros, meu, uid]);

  if (p === undefined) return <main><Carregando>Abrindo a sala…</Carregando></main>;
  if (!p && esteve.current) return <main className="pagina estreita"><Vazio figura={2} como="h1" titulo="Você não está mais nesta sala"><p>Você saiu desta sala, foi tirado dela ou ela foi encerrada.</p><Link className="botao forte" to="/salas">Ver outras salas</Link></Vazio></main>;
  if (!p) return <main className="pagina estreita"><Vazio figura={9} como="h1" titulo="Sala não encontrada"><p>Ela foi encerrada ou é privada. Para sala privada, use o código.</p><Link className="botao" to="/salas">Ver salas</Link></Vazio></main>;
  const dentro = p.membros.includes(uid);
  if (!dentro && s) {
    return (
      <Mesa s={s} prazo={p.prazo} aoSair={() => ir(p.torneio ? `/torneio/${p.torneio}` : '/salas')}
        rodape={p.status === 'fim' ? <Link className="botao" to={`/replay/${id}`}>Ver replay</Link> : <p className="nota">Você está assistindo. As cartas de cada um continuam escondidas.</p>} />
    );
  }
  if (p.expulsos?.includes(uid)) {
    return <main className="pagina estreita"><Vazio figura={2} como="h1" titulo="Você não está mais nesta sala"><p>Quem comanda "{p.nome}" tirou você da sala de espera.</p><Link className="botao forte" to="/salas">Ver outras salas</Link></Vazio></main>;
  }
  if (!dentro) {
    return (
      <main className="pagina estreita"><h1>{p.nome}</h1>
        {p.status === 'sala' && <><p>{regrasDaSala(p)}.</p><Assentos p={p} /></>}
        <p>{p.status !== 'sala' ? 'Esta partida foi encerrada.' : p.assentos.length < p.vagas ? `${p.assentos.length} de ${p.vagas} lugares ocupados.` : 'A sala está cheia. Quando começar, dá para assistir por aqui.'}</p>
        {erro && <p className="aviso" role="alert">{erro}</p>}
        {p.status === 'sala' && <button type="button" className="forte" disabled={ocupado || p.assentos.length >= p.vagas} onClick={() => fazer(() => fb.partida({ op: 'entrar', id }))}>Entrar na sala</button>}</main>
    );
  }
  if (p.status === 'sala') return <Espera p={p} id={id} recados={recados} />;
  if (!s) return <main><Carregando>Abrindo o mapa…</Carregando></main>;
  const cobrar = async () => { if (cobrando.current) return; cobrando.current = true; await fazer(() => fb.partida({ op: 'cobrar', id })); cobrando.current = false; };
  return (
    <>
      <Mesa s={s} eu={uid} ocupado={ocupado} prazo={p.prazo} cobrar={cobrar} erroExterno={erro}
        agir={(acao) => (acao.tipo === 'tempoEsgotado' ? fb.partida({ op: 'agir', id, acao }).catch(() => null) : fazer(() => fb.partida({ op: 'agir', id, acao, versao: p.versao })))}
        fimExtra={s.fim && <Depois p={p} id={id} novas={conquistasDe(perfil.feitos).filter((c) => !antes.includes(c))} />}
        rodape={!s.fim && s.jogadores.find((j) => j.id === uid)?.ia && <div className="aviso" role="status"><p>O prazo da sua jogada acabou 3 vezes seguidas, e a IA assumiu o seu navio.</p>
          <button type="button" className="forte" disabled={ocupado} onClick={() => fazer(() => fb.partida({ op: 'voltar', id }))}>Voltar ao comando</button></div>}
        novidades={recados.novos} conversa={<Conversa id={id} assentos={p.assentos} recados={recados} />} aoSair={() => (s.fim ? ir('/salas') : setSaindo(true))} />
      {saindo && (
        <Janela titulo="Sair da mesa" fechar={() => setSaindo(false)}>
          <p>Você pode só fechar a tela e voltar depois: a partida fica em "Suas partidas". Se abandonar, a IA assume seu lugar.</p>
          <div className="botoes"><button type="button" onClick={() => ir('/salas')}>Voltar depois</button>
            <button type="button" className="perigo" disabled={ocupado} onClick={() => fazer(() => fb.partida({ op: 'sair', id })).then((r) => r && ir('/salas'))}>Abandonar partida</button></div>
        </Janela>
      )}
    </>
  );
}

export default function Online() {
  const { id } = useParams();
  return <Exige>{id ? <Sala key={id} id={id} /> : <Salas />}</Exige>;
}
