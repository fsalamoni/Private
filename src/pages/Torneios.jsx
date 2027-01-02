/** Torneios: lista, criação e a chave de cada um. */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { compartilhar, useAcao } from '../core/amigos.jsx';
import { Exige, useConta } from '../core/conta.jsx';
import { Carregando, Janela, Rosto, Traco } from '../game/pecas.jsx';
import { comoVence } from '../engine/modos.js';
import { OpcoesVariedade, resumoVariedade } from '../game/Variedade.jsx';
import { tamanhoPara } from '../engine/extras.js';
import { Bandeira, Busto, Cartaz, Vazio } from '../game/visuais.jsx';
import { Codigo } from './Espera.jsx';

const ESTADO = { inscricoes: 'Inscrições abertas', jogando: 'Em andamento', fim: 'Encerrado' };
const TEMPO = { 60: '1 minuto', 120: '2 minutos', 300: '5 minutos', 86400: '1 dia' };
const ausente = { nome: 'Capitão ausente', avatar: 0 };

function Lista() {
  const { fb, uid, config } = useConta();
  const ir = useNavigate();
  const { ocupado, erro, fazer } = useAcao();
  const [meus, setMeus] = useState(null);
  const [publicos, setPublicos] = useState(null);
  const [codigo, setCodigo] = useState('');
  const [novo, setNovo] = useState(null);
  useEffect(() => {
    const { collection, limit, onSnapshot, orderBy, query, where } = fb.F;
    const c = collection(fb.db, 'torneios');
    const ler = (set) => (s) => set(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    const a = onSnapshot(query(c, where('membros', 'array-contains', uid), limit(20)), ler(setMeus), () => setMeus([]));
    const b = onSnapshot(query(c, where('publico', '==', true), orderBy('criadoEm', 'desc'), limit(30)), ler(setPublicos), () => setPublicos([]));
    return () => { a(); b(); };
  }, [fb, uid]);
  const abrir = (r) => r && ir(`/torneio/${r.id}`);
  const linha = (t) => (
    <li key={t.id}><span className={`etiqueta ${{ jogando: 'rival', inscricoes: 'boa' }[t.status] || ''}`}>{ESTADO[t.status]}</span>
      <div><b>{t.nome}</b><small>{t.inscritos.length} de {t.vagas} capitães, mesas de até {t.porMesa}{resumoVariedade(t) && `, com ${resumoVariedade(t)}`}</small></div>
      <span className="assentos">{t.inscritos.slice(0, 6).map((x) => <Rosto key={x.uid} n={x.avatar} t={36} />)}{t.inscritos.length > 6 && <i>+{t.inscritos.length - 6}</i>}</span>
      <Link className="botao" to={`/torneio/${t.id}`}>{t.status === 'inscricoes' && !t.membros.includes(uid) ? 'Ver e entrar' : 'Abrir'}</Link></li>
  );
  const outros = publicos?.filter((t) => !t.membros.includes(uid) && t.status !== 'fim') || [];
  const ordem = { jogando: 0, inscricoes: 1, fim: 2 };
  return (
    <main className="pagina">
      <h1>Torneios</h1>
      <div className="cais">
      <section className="cais-principal"><div><h2>Mata-mata</h2><p>Os capitães são sorteados em mesas e quem vence passa de fase. O campeão ganha a vela Dourada.</p>
        <button type="button" className="forte" disabled={config.manutencao} onClick={() => setNovo({ nome: '', vagas: 8, porMesa: 2, meta: 10, tempoTurno: 86400, publico: true, mapa: 'classico', tamanho: 'pequeno', capitaes: false, eventos: false, missoes: false })}>Criar torneio</button></div><Busto n={13} /></section>
        <form className="bilhete folha graduada" onSubmit={(e) => { e.preventDefault(); fazer(() => fb.partida({ op: 'entrarTorneio', codigo })).then(abrir); }}>
          <label htmlFor="codigo-t">Código do torneio</label>
          <input id="codigo-t" className="letras" placeholder="ABC123" value={codigo} maxLength={6} autoCapitalize="characters" onChange={(e) => setCodigo(e.target.value.toUpperCase())} />
          <small>São 6 letras ou números.</small>
          <button type="submit" disabled={ocupado || codigo.length !== 6}>Entrar com código</button>
        </form>
      </div>
      {erro && !novo && <p className="aviso" role="alert">{erro}</p>}
      {meus?.length > 0 && <><h2>Seus torneios</h2><ul className="mesas">{[...meus].sort((a, b) => ordem[a.status] - ordem[b.status]).map(linha)}</ul></>}
      <h2>Torneios abertos</h2>
      {!publicos ? <Carregando>Procurando torneios…</Carregando> : outros.length ? <ul className="mesas">{outros.map(linha)}</ul> : <Vazio figura={2} titulo="Nenhum torneio aberto agora"><p>Crie o seu e chame a turma. Com 3 capitães já dá para começar.</p></Vazio>}
      {novo && (
        <Janela titulo="Criar torneio" fechar={() => setNovo(null)}>
          <form onSubmit={(e) => { e.preventDefault(); fazer(() => fb.partida({ op: 'criarTorneio', ...novo })).then(abrir); }}>
            <label>Nome do torneio<input value={novo.nome} maxLength={40} placeholder="Deixe vazio para usar seu nome" onChange={(e) => setNovo({ ...novo, nome: e.target.value })} /></label>
            <div className="campos">
              <label>Vagas<input type="number" min="3" max="32" required value={novo.vagas} onChange={(e) => setNovo({ ...novo, vagas: Number(e.target.value) })} /></label>
              <label>Capitães por mesa<select value={novo.porMesa} onChange={(e) => setNovo({ ...novo, porMesa: Number(e.target.value), tamanho: tamanhoPara(Number(e.target.value)) })}><option value="2">2 (duelos)</option><option value="3">Até 3</option><option value="4">Até 4</option></select></label>
              <label>Pontos para vencer<input type="number" min="5" max="25" required value={novo.meta} onChange={(e) => setNovo({ ...novo, meta: Number(e.target.value) })} /></label>
              <label>Tempo por jogada<select value={novo.tempoTurno} onChange={(e) => setNovo({ ...novo, tempoTurno: Number(e.target.value) })}>{Object.entries(TEMPO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
            </div>
            <OpcoesVariedade v={novo} mudar={setNovo} fixos lugares={novo.porMesa} />
            {novo.capitaes && <p className="nota">No torneio, o capitão de cada um é sorteado a cada mesa.</p>}
            <p className="nota">Quem estoura o tempo tem a jogada feita pela IA. Na terceira vez seguida, perde o lugar.</p>
            <label className="marcar"><input type="checkbox" checked={novo.publico} onChange={(e) => setNovo({ ...novo, publico: e.target.checked })} /> Mostrar na lista e deixar qualquer pessoa assistir</label>
            {erro && <p className="aviso" role="alert">{erro}</p>}
            <button type="submit" className="forte" disabled={ocupado}>Criar torneio</button>
          </form>
        </Janela>
      )}
    </main>
  );
}

function Chave({ t, uid }) {
  const quem = (id) => t.inscritos.find((x) => x.uid === id) || ausente;
  const fases = Array.from({ length: t.fase }, (_, i) => t.mesas.filter((m) => m.fase === i + 1));
  // No celular só cabe uma fase por vez: abre na que está valendo.
  const faixa = useRef(null);
  useEffect(() => { faixa.current.scrollLeft = faixa.current.scrollWidth; }, [t.fase]);
  return (
    <div className="chave" ref={faixa} tabIndex={0} role="group" aria-label="Chave do torneio">
      {fases.map((mesas, i) => (
        <section key={i} aria-label={`Fase ${i + 1}`}>
          <h2><Traco nome={mesas.length === 1 ? 'coroa' : 'sabres'} t={26} /> {mesas.length === 1 ? 'Final' : `Fase ${i + 1}`}</h2>
          {mesas.map((m, k) => {
            const minha = m.uids.includes(uid);
            return (
              <article key={k} className={minha ? 'minha' : ''}>
                {m.uids.map((id) => <div key={id} className={m.fechada && m.vencedor !== id ? 'fora' : ''}><Busto n={quem(id).avatar} /><span>{quem(id).nome}</span>{m.vencedor === id && <b className="etiqueta latao">Venceu</b>}</div>)}
                {m.partida && <Link className={`botao ${minha && !m.fechada ? 'forte' : ''}`} to={m.fechada ? `/replay/${m.partida}` : `/sala/${m.partida}`}>{m.fechada ? 'Ver replay' : minha ? 'Jogar' : 'Assistir'}</Link>}
                {!m.partida && <small>Passou direto</small>}
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function Torneio({ id }) {
  const { fb, uid } = useConta();
  const ir = useNavigate();
  const [t, setT] = useState(undefined);
  const [copiou, setCopiou] = useState(false);
  const [cancelar, setCancelar] = useState(false);
  const { ocupado, erro, fazer } = useAcao();
  useEffect(() => fb.F.onSnapshot(fb.F.doc(fb.db, 'torneios', id), (d) => setT(d.data() || null), () => setT(null)), [fb, id]);
  if (t === undefined) return <main><Carregando>Abrindo o torneio…</Carregando></main>;
  if (!t) return <main className="pagina estreita"><Vazio figura={9} como="h1" titulo="Torneio não encontrado"><p>Ele foi cancelado ou é fechado. Para torneio fechado, use o código.</p><Link className="botao" to="/torneios">Ver torneios</Link></Vazio></main>;
  const op = (nome) => fazer(() => fb.partida({ op: nome, id }));
  const dentro = t.membros.includes(uid);
  const dono = t.dono === uid;
  const campeao = t.campeao && (t.inscritos.find((x) => x.uid === t.campeao) || ausente);
  const sair = () => op('sairTorneio').then((r) => r && ir('/torneios'));
  return (
    <main className="pagina">
      <h1>{t.nome}</h1>
      <p>{ESTADO[t.status]}. Mesas de até {t.porMesa}, {comoVence(t.regras?.vitoria, t.meta)}, {TEMPO[t.tempoTurno] || `${t.tempoTurno} segundos`} por jogada{resumoVariedade(t) && `, com ${resumoVariedade(t)}`}.</p>
      {erro && <p className="aviso" role="alert">{erro}</p>}
      {campeao && <div className="campeao"><Cartaz n={campeao.avatar} nome={campeao.nome} premio="Vela Dourada"><p>Venceu o torneio</p></Cartaz></div>}
      {t.status === 'fim' && !campeao && <p>Terminou sem campeão: todos abandonaram as mesas.</p>}
      {t.status === 'inscricoes' && (
        <>
          <Codigo codigo={t.codigo} copiou={copiou} enviar={async () => setCopiou(await compartilhar(`Entre no torneio "${t.nome}" do Maré de Saque. Código: ${t.codigo}`, `${window.location.origin}${t.publico ? `/torneio/${id}` : '/torneios'}`))} />
          <div className="botoes">
            {!dentro && <button type="button" className="forte" disabled={ocupado || t.inscritos.length >= t.vagas} onClick={() => op('entrarTorneio')}>{t.inscritos.length >= t.vagas ? 'Torneio cheio' : 'Entrar no torneio'}</button>}
            {dono && <button type="button" className={dentro ? 'forte' : ''} disabled={ocupado || t.inscritos.length < 3} onClick={() => op('iniciarTorneio')}>Começar com {t.inscritos.length} capitães</button>}
            {dentro && <button type="button" disabled={ocupado} onClick={dono ? () => setCancelar(true) : sair}>{dono ? 'Cancelar torneio' : 'Desistir da vaga'}</button>}
          </div>
          {dono && t.inscritos.length < 3 && <p className="nota">São precisos pelo menos 3 capitães. Não precisa encher todas as vagas.</p>}
          {dentro && !dono && <p className="nota">Quem criou o torneio decide a hora de começar. Você recebe um aviso.</p>}
          <h2>{t.inscritos.length} de {t.vagas} capitães</h2>
          <ul className="postos inscritos">{t.inscritos.map((x) => <li key={x.uid}><Busto n={x.avatar} /><div><b>{x.nome}</b></div><Bandeira visual={x.visual} t={28} /></li>)}
            {Array.from({ length: t.vagas - t.inscritos.length }, (_, i) => <li key={i} className="vaga">Vaga livre</li>)}</ul>
        </>
      )}
      {t.mesas.length > 0 && <Chave t={t} uid={uid} />}
      <p><Link to="/torneios">Ver todos os torneios</Link></p>
      {cancelar && (
        <Janela titulo="Cancelar torneio?" fechar={() => setCancelar(false)}><p>As inscrições somem para todos.</p>
          <div className="botoes"><button type="button" onClick={() => setCancelar(false)}>Manter torneio</button><button type="button" className="perigo" disabled={ocupado} onClick={sair}>Cancelar torneio</button></div></Janela>
      )}
    </main>
  );
}

export default function Torneios() {
  const { id } = useParams();
  return <Exige conta>{id ? <Torneio key={id} id={id} /> : <Lista />}</Exige>;
}
