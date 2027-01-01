/** Painel do admin. Só desenha: cada permissão é conferida de novo no servidor (functions/admin.js). */
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Exige, useConta } from '../core/conta.jsx';
import { MODOS } from '../engine/data.js';
import { Janela, Rosto } from '../game/pecas.jsx';

const ABAS = { hoje: 'Hoje', pessoas: 'Pessoas', partidas: 'Partidas', torneios: 'Torneios', denuncias: 'Denúncias', config: 'Configurações', equipe: 'Equipe', auditoria: 'Auditoria' };
const ACAO = {
  conta_ativa: 'Conta reativada', conta_suspensa: 'Conta suspensa', conta_bloqueada: 'Conta bloqueada', partida_apagada: 'Partida apagada', torneio_apagado: 'Torneio apagado',
  denuncia_resolvida: 'Denúncia resolvida', config_alterada: 'Configurações alteradas', admin_nomeado: 'Administrador nomeado', admin_removido: 'Administrador removido',
};
const quando = (t) => (t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');

/** Busca uma operação do painel e recarrega depois de cada mudança. */
function usePainel(op, dados) {
  const { fb } = useConta();
  const [r, setR] = useState(null);
  const [erro, setErro] = useState('');
  const chave = JSON.stringify(dados);
  const buscar = useCallback(() => fb.admin({ op, ...JSON.parse(chave || '{}') }).then((x) => { setR(x); setErro(''); }, (e) => setErro(e.message)), [fb, op, chave]);
  useEffect(() => { const t = setTimeout(buscar, 250); return () => clearTimeout(t); }, [buscar]);
  const fazer = async (d) => { await fb.admin(d); await buscar(); };
  return { r, erro, fazer };
}

const Estado = ({ r, erro, vazio }) => (erro ? <p className="aviso" role="alert">{erro}</p> : !r ? <p>Carregando…</p> : vazio ? <p>{vazio}</p> : null);

/** Toda ação que pesa pede motivo, e o motivo vai para a auditoria. */
function Motivo({ titulo, texto, dias, confirmar, fechar }) {
  const [motivo, setMotivo] = useState('');
  const [d, setD] = useState(7);
  const [erro, setErro] = useState('');
  return (
    <Janela titulo={titulo} fechar={fechar}><p>{texto}</p>
      <form onSubmit={async (e) => { e.preventDefault(); try { await confirmar({ motivo, dias: d }); fechar(); } catch (x) { setErro(x.message); } }}>
        {dias && <label>Dias<input type="number" min="1" max="365" value={d} onChange={(e) => setD(Number(e.target.value))} /></label>}
        <label>Motivo<textarea required maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
        {erro && <p className="aviso" role="alert">{erro}</p>}
        <button type="submit" className="perigo">{titulo}</button>
      </form></Janela>
  );
}

function Hoje({ abrir }) {
  const { r, erro } = usePainel('resumo');
  if (!r) return <Estado r={r} erro={erro} />;
  return (
    <>
      {r.denuncias > 0 ? <button type="button" className="forte" onClick={() => abrir('denuncias')}>{r.denuncias} {r.denuncias === 1 ? 'denúncia espera' : 'denúncias esperam'} você</button> : <p>Nenhuma denúncia esperando.</p>}
      <dl className="numeros"><div><dt>Partidas em andamento</dt><dd>{r.jogando}</dd></div><div><dt>Salas esperando gente</dt><dd>{r.salas}</dd></div><div><dt>Terminadas (30 dias)</dt><dd>{r.terminadas}</dd></div><div><dt>Perfis</dt><dd>{r.pessoas}</dd></div></dl>
    </>
  );
}

function Pessoas() {
  const [busca, setBusca] = useState('');
  const { r, erro, fazer } = usePainel('pessoas', { busca });
  const [alvo, setAlvo] = useState(null);
  const T = { suspensa: 'Suspender', bloqueada: 'Bloquear' };
  return (
    <>
      <label>Buscar pelo começo do nome<input value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
      <Estado r={r} erro={erro} vazio={r && !r.lista.length && 'Ninguém com esse nome.'} />
      <ul className="salas">{r?.lista.map((p) => (
        <li key={p.uid}><Rosto n={p.avatar} t={40} /><div><b>{p.nome}</b><small>{p.situacao && p.situacao !== 'ativa' ? `Conta ${p.situacao}${p.situacaoAte ? ` até ${quando(p.situacaoAte)}` : ''}. ${p.situacaoMotivo}` : `Entrou em ${quando(p.criadoEm)}. Partidas: ${p.partidas || 0}.`}</small></div>
          {p.situacao && p.situacao !== 'ativa' ? <button type="button" onClick={() => fazer({ op: 'situacao', uid: p.uid, situacao: 'ativa' })}>Reativar</button>
            : <span className="fileira">{Object.keys(T).map((s) => <button key={s} type="button" onClick={() => setAlvo({ p, s })}>{T[s]}</button>)}</span>}</li>
      ))}</ul>
      {alvo && <Motivo titulo={`${T[alvo.s]} ${alvo.p.nome}`} texto="A pessoa verá o motivo no próprio perfil e não poderá jogar online." dias={alvo.s === 'suspensa'}
        fechar={() => setAlvo(null)} confirmar={(x) => fazer({ op: 'situacao', uid: alvo.p.uid, situacao: alvo.s, ...x })} />}
    </>
  );
}

function Partidas({ torneio }) {
  const { r, erro, fazer } = usePainel(torneio ? 'torneios' : 'partidas');
  const [alvo, setAlvo] = useState(null);
  const S = { sala: 'Esperando gente', inscricoes: 'Inscrições abertas', jogando: 'Em andamento', fim: 'Terminada' };
  return (
    <>
      <Estado r={r} erro={erro} vazio={r && !r.lista.length && (torneio ? 'Nenhum torneio ainda.' : 'Nenhuma partida nos últimos 30 dias.')} />
      <ul className="salas">{r?.lista.map((p) => <li key={p.id}><div><b>{p.nome}</b><small>{S[p.status]}, {torneio ? `${p.pessoas.length} de ${p.vagas} vagas` : MODOS[p.modo].nome}, {quando(p.atualizadaEm)}. {p.pessoas.join(', ')}</small></div><button type="button" onClick={() => setAlvo(p)}>Apagar</button></li>)}</ul>
      {alvo && <Motivo titulo={torneio ? 'Apagar torneio' : 'Apagar partida'} texto={`"${alvo.nome}" some para todos, ${torneio ? 'com as mesas' : 'com a conversa'}. Não tem volta.`} fechar={() => setAlvo(null)} confirmar={(x) => fazer({ op: torneio ? 'apagarTorneio' : 'apagarPartida', id: alvo.id, ...x })} />}
    </>
  );
}
const Torneios = () => <Partidas torneio />;

function Denuncias() {
  const { r, erro, fazer } = usePainel('denuncias');
  const [alvo, setAlvo] = useState(null);
  return (
    <>
      <Estado r={r} erro={erro} vazio={r && !r.lista.length && 'Nenhuma denúncia aberta.'} />
      <ul className="salas">{r?.lista.map((d) => <li key={d.id}><div><b>{d.alvoNome}</b><small>{quando(d.em)}</small><p>{d.motivo}</p></div><button type="button" onClick={() => setAlvo(d)}>Resolver</button></li>)}</ul>
      {alvo && <Motivo titulo="Resolver denúncia" texto="Escreva o que foi decidido. Para punir, use a aba Pessoas." fechar={() => setAlvo(null)} confirmar={(x) => fazer({ op: 'resolverDenuncia', id: alvo.id, ...x })} />}
    </>
  );
}

function Config() {
  const { config, fb } = useConta();
  const [c, setC] = useState({ manutencao: false, aviso: '', tempoTurno: 120, ...config });
  const [msg, setMsg] = useState('');
  return (
    <form onSubmit={async (e) => { e.preventDefault(); try { await fb.admin({ op: 'config', ...c }); setMsg('Configurações salvas.'); } catch (x) { setMsg(x.message); } }}>
      <label className="marcar"><input type="checkbox" checked={c.manutencao} onChange={(e) => setC({ ...c, manutencao: e.target.checked })} /> Manutenção: ninguém cria sala nova</label>
      <label>Aviso no topo do site<input maxLength={200} value={c.aviso} placeholder="Vazio não mostra nada" onChange={(e) => setC({ ...c, aviso: e.target.value })} /></label>
      <label>Tempo padrão por jogada, em segundos<input type="number" min="30" max="86400" value={c.tempoTurno} onChange={(e) => setC({ ...c, tempoTurno: Number(e.target.value) })} /></label>
      {msg && <p role="status">{msg}</p>}<button type="submit" className="forte">Salvar configurações</button>
    </form>
  );
}

function Equipe() {
  const { r, erro, fazer } = usePainel('admins');
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const tentar = async (d) => { try { await fazer(d); setMsg('Feito.'); setEmail(''); } catch (e) { setMsg(e.message); } };
  if (!r) return <Estado r={r} erro={erro} />;
  return (
    <>
      <p>O admin master é o dono do jogo. Só ele nomeia e remove administradores.</p>
      <ul className="salas">{r.lista.map((a) => <li key={a.uid}><div><b>{a.email}</b><small>{a.ativo ? 'Administrador' : 'Removido'}</small></div>{r.podeNomear && a.ativo && <button type="button" onClick={() => tentar({ op: 'remover', email: a.email })}>Remover</button>}</li>)}</ul>
      {r.podeNomear && <form onSubmit={(e) => { e.preventDefault(); tentar({ op: 'nomear', email }); }}><label>E-mail de quem já entrou no jogo<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><button type="submit">Nomear administrador</button></form>}
      {msg && <p role="status">{msg}</p>}
    </>
  );
}

function Auditoria() {
  const { r, erro } = usePainel('auditoria');
  return (<><Estado r={r} erro={erro} vazio={r && !r.lista.length && 'Nada registrado ainda.'} />
    <ol className="diario">{r?.lista.map((a) => <li key={a.id}><b>{ACAO[a.acao] || a.acao}</b> por {a.porNome}, {quando(a.em)}{a.dados?.motivo ? `. ${a.dados.motivo}` : ''}</li>)}</ol></>);
}

const CORPO = { hoje: Hoje, pessoas: Pessoas, partidas: Partidas, torneios: Torneios, denuncias: Denuncias, config: Config, equipe: Equipe, auditoria: Auditoria };

export default function Admin() {
  const [q, setQ] = useSearchParams();
  const aba = Object.hasOwn(ABAS, q.get('aba')) ? q.get('aba') : 'hoje';
  const abrir = (a) => setQ({ aba: a });
  const Corpo = CORPO[aba];
  return (
    <Exige admin>
      <main className="pagina painel"><h1>Painel</h1>
        <nav aria-label="Seções do painel">{Object.entries(ABAS).map(([k, t]) => <button key={k} type="button" aria-current={aba === k ? 'page' : undefined} onClick={() => abrir(k)}>{t}</button>)}</nav>
        <section><h2>{ABAS[aba]}</h2><Corpo key={aba} abrir={abrir} /></section>
      </main>
    </Exige>
  );
}
