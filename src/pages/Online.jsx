/** Salas, sala de espera, partida online e ranking. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Exige, useConta } from '../core/conta.jsx';
import { CORES, MODOS } from '../engine/data.js';
import Mesa from '../game/Mesa.jsx';
import { Icone, Janela, Rosto } from '../game/pecas.jsx';
import { NIVEIS, Opcoes } from './Local.jsx';
import { EscolhaCapitao, FichaCapitao, resumoVariedade } from '../game/Variedade.jsx';

const HEX = Object.fromEntries(CORES.map((c) => [c.id, c.hex]));

/** Executa uma chamada ao servidor guardando "ocupado" e o erro. */
function useAcao() {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const fazer = async (f) => {
    setOcupado(true); setErro('');
    try { return await f(); } catch (e) { setErro(e.message); return null; } finally { setOcupado(false); }
  };
  return { ocupado, erro, fazer };
}

function Salas() {
  const { fb, uid, config } = useConta();
  const ir = useNavigate();
  const { ocupado, erro, fazer } = useAcao();
  const [minhas, setMinhas] = useState(null);
  const [publicas, setPublicas] = useState(null);
  const [codigo, setCodigo] = useState('');
  const [nova, setNova] = useState(null);
  useEffect(() => {
    const { collection, limit, onSnapshot, query, where } = fb.F;
    const p = collection(fb.db, 'partidas');
    const ler = (set) => (s) => set(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    const a = onSnapshot(query(p, where('membros', 'array-contains', uid), limit(20)), ler(setMinhas), () => setMinhas([]));
    const b = onSnapshot(query(p, where('publica', '==', true), where('status', '==', 'sala'), limit(30)), ler(setPublicas), () => setPublicas([]));
    return () => { a(); b(); };
  }, [fb, uid]);
  const abrir = (r) => r && ir(`/sala/${r.id}`);
  const linha = (p, botao) => (
    <li key={p.id}>
      <div><b>{p.nome}</b><small>{MODOS[p.modo].nome}, {p.assentos.length} de {p.vagas} lugares, até {p.meta} pontos{resumoVariedade(p) && `, com ${resumoVariedade(p)}`}</small></div>
      <span className="rostos">{p.assentos.map((a) => <Rosto key={a.id} n={a.avatar} cor={HEX[a.cor]} t={28} />)}</span>
      {botao}
    </li>
  );
  const emAberto = minhas?.filter((p) => p.status !== 'fim');
  return (
    <main className="pagina">
      <h1>Salas</h1>
      {config.manutencao && <p className="aviso">As salas estão em manutenção. O jogo contra a IA continua funcionando.</p>}
      <div className="barra-salas">
        <button type="button" className="forte" disabled={config.manutencao} onClick={() => setNova({ nome: '', publica: true, modo: 'livre', vagas: 4, meta: 10, minutos: 0, tempoTurno: 120, mapa: 'classico', desenho: null, capitaes: false, eventos: false, missoes: false })}>Criar sala</button>
        <form onSubmit={(e) => { e.preventDefault(); fazer(() => fb.partida({ op: 'entrar', codigo })).then(abrir); }}>
          <label className="sr" htmlFor="codigo">Código da sala</label>
          <input id="codigo" placeholder="Código da sala" value={codigo} maxLength={6} autoCapitalize="characters" onChange={(e) => setCodigo(e.target.value.toUpperCase())} />
          <button type="submit" disabled={ocupado || codigo.length !== 6}>Entrar com código</button>
        </form>
      </div>
      {erro && <p className="aviso" role="alert">{erro}</p>}
      {emAberto?.length > 0 && <><h2>Suas partidas</h2><ul className="salas">{emAberto.map((p) => linha(p, <Link className="botao" to={`/sala/${p.id}`}>{p.vez === uid ? 'Sua vez' : 'Abrir'}</Link>))}</ul></>}
      <h2>Salas abertas</h2>
      {!publicas ? <p>Procurando salas…</p> : publicas.filter((p) => !p.membros.includes(uid)).length === 0
        ? <p>Nenhuma sala esperando gente agora. Crie a sua e mande o código para a turma.</p>
        : <ul className="salas">{publicas.filter((p) => !p.membros.includes(uid)).map((p) => linha(p, <button type="button" disabled={ocupado || p.assentos.length >= p.vagas} onClick={() => fazer(() => fb.partida({ op: 'entrar', id: p.id })).then(abrir)}>Entrar</button>))}</ul>}
      {nova && (
        <Janela titulo="Criar sala" fechar={() => setNova(null)}>
          <form onSubmit={(e) => { e.preventDefault(); fazer(() => fb.partida({ op: 'criar', ...nova })).then(abrir); }}>
            <label>Nome da sala<input value={nova.nome} maxLength={40} placeholder="Deixe vazio para usar seu nome" onChange={(e) => setNova({ ...nova, nome: e.target.value })} /></label>
            <Opcoes v={nova} mudar={setNova} turno />
            <label className="marcar"><input type="checkbox" checked={nova.publica} onChange={(e) => setNova({ ...nova, publica: e.target.checked })} /> Mostrar na lista de salas abertas</label>
            {erro && <p className="aviso" role="alert">{erro}</p>}
            <button type="submit" className="forte" disabled={ocupado}>Criar sala</button>
          </form>
        </Janela>
      )}
    </main>
  );
}

function Conversa({ id, assentos }) {
  const { fb, uid, perfil } = useConta();
  const [lista, setLista] = useState([]);
  const [texto, setTexto] = useState('');
  const [alvo, setAlvo] = useState(null);
  const [motivo, setMotivo] = useState('');
  const { erro, fazer, ocupado } = useAcao();
  const [enviada, setEnviada] = useState(false);
  const col = useMemo(() => fb.F.collection(fb.db, 'partidas', id, 'recados'), [fb, id]);
  useEffect(() => fb.F.onSnapshot(fb.F.query(col, fb.F.orderBy('em', 'desc'), fb.F.limit(50)),
    (s) => setLista(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}), [col, fb]);
  const enviar = (e) => {
    e.preventDefault();
    const t = texto.trim();
    if (t) fazer(async () => { await fb.F.addDoc(col, { uid, nome: perfil.nome, texto: t, em: fb.F.serverTimestamp() }); setTexto(''); });
  };
  const denunciar = (e) => {
    e.preventDefault();
    fazer(async () => {
      await fb.F.addDoc(fb.F.collection(fb.db, 'denuncias'), { porUid: uid, alvo: alvo.id, alvoNome: alvo.nome, partida: id, motivo: motivo.trim(), aberta: true, em: fb.F.serverTimestamp() });
      setAlvo(null); setMotivo(''); setEnviada(true);
    });
  };
  const outros = assentos.filter((a) => !a.ia && a.id !== uid);
  return (
    <div className="conversa">
      <form onSubmit={enviar}><label className="sr" htmlFor="recado">Recado</label><input id="recado" value={texto} maxLength={200} placeholder="Escreva para a mesa" onChange={(e) => setTexto(e.target.value)} /><button type="submit" disabled={ocupado || !texto.trim()}>Enviar</button></form>
      <ol>{lista.map((r) => <li key={r.id}><b>{r.nome}</b> {r.texto}</li>)}</ol>
      {!lista.length && <p className="nota">Ninguém escreveu ainda.</p>}
      {outros.length > 0 && <p className="nota">Denunciar: {outros.map((a) => <button key={a.id} type="button" className="limpo link" onClick={() => setAlvo(a)}>{a.nome}</button>)}</p>}
      {alvo && <form onSubmit={denunciar}><label>O que {alvo.nome} fez?<textarea value={motivo} minLength={5} maxLength={300} required onChange={(e) => setMotivo(e.target.value)} /></label><button type="submit" disabled={ocupado}>Enviar denúncia</button></form>}
      {enviada && <p className="nota">Denúncia enviada. A equipe vai analisar.</p>}
      {erro && <p className="aviso" role="alert">Não foi possível enviar. Tente de novo.</p>}
    </div>
  );
}

function Espera({ p, id }) {
  const { fb, uid } = useConta();
  const ir = useNavigate();
  const { ocupado, erro, fazer } = useAcao();
  const [copiou, setCopiou] = useState(false);
  const dono = p.dono === uid;
  const op = (nome, x) => fazer(() => fb.partida({ op: nome, id, ...x }));
  const falta = p.vagas - p.assentos.length;
  const podeComecar = MODOS[p.modo].jogadores.includes(p.assentos.length);
  const copiar = async () => {
    const link = `${window.location.origin}/sala/${id}`;
    const texto = `Vem jogar Maré de Saque! Código da sala: ${p.codigo} ${window.location.origin}/salas`;
    try { if (navigator.share) await navigator.share({ title: 'Maré de Saque', text: texto }); else { await navigator.clipboard.writeText(p.publica ? `${texto} ${link}` : texto); setCopiou(true); } } catch { /* a pessoa fechou o compartilhamento */ }
  };
  return (
    <main className="pagina estreita">
      <h1>{p.nome}</h1>
      <p>{MODOS[p.modo].nome}, até {p.meta} pontos{p.minutos ? `, ${p.minutos} minutos` : ''}{resumoVariedade(p) && `, com ${resumoVariedade(p)}`}.</p>
      <div className="codigo"><span>Código</span><b>{p.codigo}</b><button type="button" onClick={copiar}>{copiou ? 'Convite copiado' : 'Enviar convite'}</button></div>
      <ol className="lugares sala">
        {p.assentos.map((a, i) => (
          <li key={a.id}><Rosto n={a.avatar} cor={HEX[a.cor]} t={44} /><b>{a.nome}</b><small>{a.ia ? `IA ${NIVEIS[a.nivel]}` : a.id === p.dono ? 'criou a sala' : ''}{MODOS[p.modo].equipes ? ` Equipe ${(i % MODOS[p.modo].equipes) + 1}` : ''}</small>
            {dono && a.id !== uid && <button type="button" className="mini" aria-label={`Tirar ${a.nome}`} disabled={ocupado} onClick={() => op('robo', { remover: a.id })}>×</button>}
            {p.capitaes && (a.id === uid ? <EscolhaCapitao de="você" valor={a.capitao} disabled={ocupado} mudar={(capitao) => op('capitao', { capitao })} />
              : <span className="capitao">{a.capitao ? <FichaCapitao id={a.capitao} /> : <small>Capitão sorteado na largada</small>}</span>)}</li>
        ))}
        {Array.from({ length: falta }, (_, i) => <li key={`v${i}`} className="vago"><Icone nome="navio" t={40} /><span>Lugar vago</span>
          {dono && i === 0 && <span className="fileira">{Object.entries(NIVEIS).map(([n, t]) => <button key={n} type="button" disabled={ocupado} onClick={() => op('robo', { nivel: Number(n) })}>IA {t}</button>)}</span>}</li>)}
      </ol>
      {erro && <p className="aviso" role="alert">{erro}</p>}
      <div className="botoes">
        <button type="button" disabled={ocupado} onClick={() => op('sair').then((r) => r && ir('/salas'))}>Sair da sala</button>
        {dono ? <button type="button" className="forte" disabled={ocupado || !podeComecar} onClick={() => op('iniciar')}>Zarpar</button> : <p>Esperando quem criou a sala começar.</p>}
      </div>
      <h2>Conversa</h2><Conversa id={id} assentos={p.assentos} />
    </main>
  );
}

function Sala() {
  const { id } = useParams();
  const { fb, uid } = useConta();
  const ir = useNavigate();
  const [p, setP] = useState(undefined);
  const [meu, setMeu] = useState(null); // maos/{uid}: mão, missão e, na Névoa, os navios que esta pessoa vê
  const [saindo, setSaindo] = useState(false);
  const { ocupado, erro, fazer } = useAcao();
  const cobrando = useRef(false);
  useEffect(() => {
    const { doc, onSnapshot } = fb.F;
    const a = onSnapshot(doc(fb.db, 'partidas', id), (d) => setP(d.data() || null), () => setP(null));
    const b = onSnapshot(doc(fb.db, 'partidas', id, 'maos', uid), (d) => setMeu(d.data() || null), () => {});
    return () => { a(); b(); };
  }, [fb, id, uid]);
  const s = useMemo(() => {
    if (!p?.visao || !meu?.mao) return null;
    const v = JSON.parse(p.visao);
    v.jogadores = v.jogadores.map((j) => (j.id === uid ? { ...j, mao: meu.mao, missao: meu.missao ?? null } : j));
    if (meu.navios) v.navios = meu.navios;
    return v;
  }, [p?.visao, meu, uid]);

  if (p === undefined) return <main className="pagina"><p>Abrindo a sala…</p></main>;
  if (!p) return <main className="pagina estreita"><h1>Sala não encontrada</h1><p>Ela foi encerrada ou é privada. Para sala privada, use o código.</p><Link to="/salas">Ver salas</Link></main>;
  if (!p.membros.includes(uid)) {
    return (
      <main className="pagina estreita"><h1>{p.nome}</h1><p>{p.status === 'sala' ? `Há ${p.vagas - p.assentos.length} lugares livres.` : 'Esta partida já começou.'}</p>
        {erro && <p className="aviso" role="alert">{erro}</p>}
        {p.status === 'sala' && <button type="button" className="forte" disabled={ocupado} onClick={() => fazer(() => fb.partida({ op: 'entrar', id }))}>Entrar na sala</button>}</main>
    );
  }
  if (p.status === 'sala') return <Espera p={p} id={id} />;
  if (!s) return <main className="pagina"><p>Abrindo o mapa…</p></main>;
  const cobrar = async () => { if (cobrando.current) return; cobrando.current = true; await fazer(() => fb.partida({ op: 'cobrar', id })); cobrando.current = false; };
  return (
    <>
      <Mesa s={s} eu={uid} ocupado={ocupado} prazo={p.prazo} cobrar={cobrar} erroExterno={erro}
        agir={(acao) => fazer(() => fb.partida({ op: 'agir', id, acao, versao: p.versao }))}
        conversa={<Conversa id={id} assentos={p.assentos} />} aoSair={() => (s.fim ? ir('/salas') : setSaindo(true))} />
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

function Ranking() {
  const { fb, uid } = useConta();
  const [lista, setLista] = useState(null);
  useEffect(() => {
    const { collection, getDocs, limit, orderBy, query } = fb.F;
    getDocs(query(collection(fb.db, 'perfis'), orderBy('vitorias', 'desc'), limit(50)))
      .then((s) => setLista(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setLista([]));
  }, [fb]);
  return (
    <main className="pagina estreita"><h1>Ranking</h1>
      <p>Conta vitórias em partidas online com pelo menos duas pessoas.</p>
      {!lista ? <p>Carregando…</p> : !lista.length ? <p>Ninguém pontuou ainda. A primeira vitória online abre o ranking.</p> : (
        <ol className="ranking">{lista.map((p, i) => (
          <li key={p.id} className={p.id === uid ? 'eu' : ''}><b>{i + 1}</b><Rosto n={p.avatar} t={40} /><span>{p.nome}{p.lema && <small>{p.lema}</small>}</span>
            <strong>{p.vitorias}<small>{p.vitorias === 1 ? 'vitória' : 'vitórias'} em {p.disputadas}</small></strong></li>
        ))}</ol>
      )}
    </main>
  );
}

const TELAS = { salas: Salas, sala: Sala, ranking: Ranking };
export default function Online({ tela }) {
  const T = TELAS[tela];
  return <Exige><T /></Exige>;
}
