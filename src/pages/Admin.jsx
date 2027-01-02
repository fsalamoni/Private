/** Painel do admin. Só desenha: cada permissão é conferida de novo no servidor (functions/admin.js). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Exige, useConta } from '../core/conta.jsx';
import { MODOS } from '../engine/data.js';
import { Janela, Rosto } from '../game/pecas.jsx';
import Ideias from './Ideias.jsx';
import RegrasAdmin from './RegrasAdmin.jsx';

const ABAS = { hoje: 'Hoje', numeros: 'Números', denuncias: 'Denúncias', pessoas: 'Pessoas', partidas: 'Partidas', torneios: 'Torneios', regras: 'Regras', ideias: 'Ideias', config: 'Configurações', equipe: 'Equipe', auditoria: 'Auditoria' };
const ACAO = {
  conta_ativa: 'Conta reativada', conta_suspensa: 'Conta suspensa', conta_bloqueada: 'Conta bloqueada', conta_advertida: 'Aviso enviado', nome_trocado: 'Nome trocado',
  partida_apagada: 'Partida apagada', torneio_apagado: 'Torneio apagado', recado_apagado: 'Recado apagado',
  denuncia_resolvida: 'Denúncia resolvida', config_alterada: 'Configurações alteradas', regras_alteradas: 'Regras do jogo alteradas', admin_nomeado: 'Administrador nomeado', admin_removido: 'Administrador removido',
};
const quando = (t) => (t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
const fechada = (p) => p.situacao && p.situacao !== 'ativa' && !(p.situacaoAte && p.situacaoAte < Date.now());
/** Há quanto tempo, para a fila de denúncias mostrar quem espera mais. */
function espera(t) {
  const h = Math.floor((Date.now() - t) / 3600000);
  if (h < 1) return 'há menos de 1 hora';
  if (h < 48) return `há ${h} ${h === 1 ? 'hora' : 'horas'}`;
  return `há ${Math.floor(h / 24)} dias`;
}

/** Busca uma operação do painel e recarrega depois de cada mudança. */
function usePainel(op, dados) {
  const { fb } = useConta();
  const [r, setR] = useState(null);
  const [erro, setErro] = useState('');
  const chave = JSON.stringify(dados);
  const pedido = useRef(0); // resposta de busca antiga não passa por cima da nova
  const buscar = useCallback(() => {
    const n = ++pedido.current;
    return fb.admin({ op, ...JSON.parse(chave || '{}') }).then((x) => { if (n === pedido.current) { setR(x); setErro(''); } }, (e) => { if (n === pedido.current) setErro(e.message); });
  }, [fb, op, chave]);
  useEffect(() => { const t = setTimeout(buscar, 250); return () => clearTimeout(t); }, [buscar]);
  const fazer = async (d) => { await fb.admin(d); await buscar(); };
  return { r, erro, fazer };
}

const Estado = ({ r, erro, vazio }) => (erro ? <p className="aviso" role="alert">{erro}</p> : !r ? <p>Carregando…</p> : vazio ? <p>{vazio}</p> : null);

/** Toda ação que pesa pede motivo, e o motivo vai para a auditoria. */
function Motivo({ titulo, texto, rotulo = 'Motivo', dias, prontos = [], confirmar, fechar }) {
  const [motivo, setMotivo] = useState('');
  const [d, setD] = useState(7);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e) => {
    e.preventDefault(); setOcupado(true); setErro('');
    try { await confirmar({ motivo, dias: d }); fechar(); } catch (x) { setErro(x.message); setOcupado(false); }
  };
  return (
    <Janela titulo={titulo} fechar={fechar}><p>{texto}</p>
      <form onSubmit={enviar}>
        {dias && <label>Por quanto tempo<select value={d} onChange={(e) => setD(Number(e.target.value))}>{[1, 3, 7, 15, 30, 90, 365].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'dia' : 'dias'}</option>)}</select></label>}
        {prontos.length > 0 && <div className="fileira prontos">{prontos.map((t) => <button key={t} type="button" onClick={() => setMotivo(t)}>{t}</button>)}</div>}
        <label>{rotulo}<textarea required maxLength={300} rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
        {erro && <p className="aviso" role="alert">{erro}</p>}
        <div className="botoes"><button type="button" onClick={fechar}>Cancelar</button><button type="submit" className="perigo" disabled={ocupado}>{titulo}</button></div>
      </form></Janela>
  );
}

const PRONTOS = ['Ofensa a outra pessoa na conversa.', 'Nome ou lema impróprio.', 'Abandono repetido de partidas.', 'Combinação de resultado no ranking.'];
/** O que dá para fazer com uma conta. Usado na lista, na ficha e na fila de denúncias. */
const SANCOES = {
  advertir: { botao: 'Avisar', texto: 'A pessoa recebe o texto no sino, sem punição.', rotulo: 'Texto do aviso', op: { op: 'advertir' } },
  trocarNome: { botao: 'Trocar nome', texto: 'O nome vira um neutro e o lema é apagado. A pessoa escolhe outro no perfil.', op: { op: 'trocarNome' } },
  suspensa: { botao: 'Suspender', texto: 'A pessoa verá o motivo no próprio perfil e não poderá jogar online até o prazo acabar.', dias: true, op: { op: 'situacao', situacao: 'suspensa' } },
  bloqueada: { botao: 'Bloquear', texto: 'A pessoa verá o motivo no próprio perfil e não poderá mais jogar online.', op: { op: 'situacao', situacao: 'bloqueada' } },
};

/** Serve de barra lado a lado com número: sete dias cabem sem eixo nem legenda. */
function Semana({ titulo, dias }) {
  const teto = Math.max(1, ...dias.map((d) => d.n));
  return (
    <figure className="semana"><figcaption><b>{titulo}</b> {dias.reduce((a, d) => a + d.n, 0)} em 7 dias</figcaption>
      <ol>{dias.map((d) => {
        const data = new Date(`${d.dia}T12:00`);
        return <li key={d.dia}><span>{d.n}</span><i style={{ height: `${(d.n / teto) * 72}px` }} /><small>{data.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</small></li>;
      })}</ol>
    </figure>
  );
}

function Hoje({ abrir }) {
  const { config } = useConta();
  const { r, erro } = usePainel('resumo');
  if (!r) return <Estado r={r} erro={erro} />;
  return (
    <>
      {config.manutencao && <p className="aviso">A manutenção está ligada: ninguém cria sala. <button type="button" className="limpo link" onClick={() => abrir('config')}>Abrir configurações</button></p>}
      {r.denuncias > 0 ? <button type="button" className="forte" onClick={() => abrir('denuncias')}>{r.denuncias} {r.denuncias === 1 ? 'denúncia espera' : 'denúncias esperam'} você</button> : <p>Nenhuma denúncia esperando.</p>}
      <dl className="numeros"><div><dt>Partidas em andamento</dt><dd>{r.jogando}</dd></div><div><dt>Salas esperando gente</dt><dd>{r.salas}</dd></div><div><dt>Terminadas (30 dias)</dt><dd>{r.terminadas}</dd></div><div><dt>Jogadores</dt><dd>{r.pessoas}</dd></div><div><dt>Contas suspensas ou bloqueadas</dt><dd>{r.suspensas}</dd></div></dl>
      <div className="semanas"><Semana titulo="Jogadores novos" dias={r.chegaram} /><Semana titulo="Salas abertas" dias={r.abertas} /></div>
    </>
  );
}

const MEDIDAS = [
  ['estreia', 'Chegam e jogam', 'De quem abriu o jogo pela primeira vez, quantos começaram uma partida.'],
  ['fim', 'Partidas que chegam ao fim', 'Contra a IA, no mesmo aparelho e online.'],
  ['link', 'Chegam por convite', 'Dos novos, quantos vieram pelo link de alguém.'],
  ['chamou', 'Convidado que chama alguém', 'De quem veio por convite, quantos mandaram um convite. É o número que faz o jogo crescer sozinho.'],
  ['volta1', 'Voltam no dia seguinte', 'De quem chegou, quantos abriram o jogo 1 dia depois.'],
  ['volta7', 'Voltam em 7 dias', 'Quantos abriram o jogo no 7º dia.'],
  ['volta30', 'Voltam em 30 dias', 'Quantos abriram o jogo no 30º dia.'],
];
/** Os números dos últimos 30 dias. Abaixo de 30 casos a porcentagem engana, então a tela avisa. */
function Numeros() {
  const { r, erro } = usePainel('medidas');
  if (!r) return <Estado r={r} erro={erro} />;
  return (
    <>
      <p>Últimos 30 dias. São somas, sem nome de ninguém, e só de aparelhos que deixam contar.</p>
      <ul className="salas">{MEDIDAS.map(([k, nome, texto]) => { const { n, de } = r[k]; return (
        <li key={k}><div><b>{nome}</b><small>{texto}</small></div><div><b>{de ? `${Math.round((100 * n) / de)}%` : 'Sem dados'}</b>{de > 0 && <small>{n} de {de}{de < 30 && ', ainda é pouco para concluir'}</small>}</div></li>); })}
        <li><div><b>Jogadas por partida online</b><small>Cada jogada é uma chamada ao servidor e algumas gravações: é o que faz o custo. O valor em reais está na página de uso do Firebase.</small></div><div><b>{r.jogadas.de ? Math.round(r.jogadas.n / r.jogadas.de) : 'Sem dados'}</b>{r.jogadas.de > 0 && <small>em {r.jogadas.de} {r.jogadas.de === 1 ? 'partida' : 'partidas'}</small>}</div></li>
      </ul>
    </>
  );
}

/** Ficha de uma pessoa: números, denúncias recebidas e o que a equipe já fez. */
function Ficha({ uid, fechar, mudou }) {
  const { r, erro, fazer } = usePainel('pessoa', { uid });
  const { uid: eu } = useConta();
  const [alvo, setAlvo] = useState(null);
  const [falha, setFalha] = useState('');
  const agir = async (d) => { await fazer({ uid, ...d }); mudou?.(); };
  const s = SANCOES[alvo];
  return (
    <Janela titulo={r?.nome || 'Ficha'} fechar={fechar} className="larga">
      <Estado r={r} erro={erro} />
      {r && (
        <>
          <div className="capitao-ficha"><Rosto n={r.avatar} t={56} /><div>{r.lema && <p>“{r.lema}”</p>}<small>Entrou em {quando(r.criadoEm)}. {r.partidas || 0} partidas, {r.vitorias || 0} vitórias.{r.administrador && ' Faz parte da equipe.'}</small></div></div>
          {fechada(r) && <p className="aviso">Conta {r.situacao}{r.situacaoAte ? ` até ${quando(r.situacaoAte)}` : ''}. Motivo: {r.situacaoMotivo}</p>}
          {uid !== eu && <div className="fileira">
            {fechada(r) && <button type="button" className="forte" onClick={() => { setFalha(''); agir({ op: 'situacao', situacao: 'ativa' }).catch((e) => setFalha(e.message)); }}>Reativar conta</button>}
            {Object.entries(SANCOES).filter(([k]) => r.situacao !== k || !fechada(r)).map(([k, x]) => <button key={k} type="button" onClick={() => setAlvo(k)}>{x.botao}</button>)}
          </div>}
          {falha && <p className="aviso" role="alert">{falha}</p>}
          <h3>Denúncias recebidas</h3>
          {r.denuncias.length ? <ul className="salas">{r.denuncias.map((d) => <li key={d.id}><div>{d.motivo}<small>{quando(d.em)}. {d.aberta ? 'Esperando análise' : `Resolvida: ${d.nota}`}</small></div></li>)}</ul> : <p>Nenhuma.</p>}
          <h3>O que a equipe já fez</h3>
          {r.registros.length ? <ul className="salas">{r.registros.map((a) => <li key={a.id}><div>{ACAO[a.acao] || a.acao}<small>{quando(a.em)}, por {a.porNome}{a.motivo && `. ${a.motivo}`}</small></div></li>)}</ul> : <p>Nada registrado.</p>}
          <h3>Últimas partidas</h3>
          {r.ultimas.length ? <ul className="salas">{r.ultimas.map((p) => <li key={p.id}><div>{p.nome}<small>{SITUACAO[p.status]}, {quando(p.em)}</small></div></li>)}</ul> : <p>Nenhuma nos últimos 30 dias.</p>}
        </>
      )}
      {alvo && <Motivo titulo={`${s.botao}: ${r.nome}`} texto={s.texto} rotulo={s.rotulo} dias={s.dias} prontos={PRONTOS} fechar={() => setAlvo(null)} confirmar={(x) => agir({ ...s.op, ...x })} />}
    </Janela>
  );
}

function Pessoas() {
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState('');
  const { r, erro, fazer } = usePainel('pessoas', { busca, situacao });
  const [aberta, setAberta] = useState(null);
  const T = { '': 'Todas', suspensa: 'Suspensas', bloqueada: 'Bloqueadas' };
  return (
    <>
      <label>Buscar pelo começo do nome<input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
      <div className="abas" role="group" aria-label="Situação da conta">{Object.entries(T).map(([k, t]) => <button key={k} type="button" aria-pressed={situacao === k} onClick={() => setSituacao(k)}>{t}</button>)}</div>
      <Estado r={r} erro={erro} vazio={r && !r.lista.length && (busca ? 'Ninguém com esse nome.' : 'Ninguém aqui.')} />
      <ul className="salas">{r?.lista.map((p) => (
        <li key={p.uid}><Rosto n={p.avatar} t={40} /><div><b>{p.nome}</b><small>{fechada(p) ? `Conta ${p.situacao}${p.situacaoAte ? ` até ${quando(p.situacaoAte)}` : ''}. ${p.situacaoMotivo}` : `Entrou em ${quando(p.criadoEm)}. Partidas: ${p.partidas || 0}.`}</small></div>
          <button type="button" onClick={() => setAberta(p.uid)}>Abrir ficha</button></li>
      ))}</ul>
      {aberta && <Ficha uid={aberta} fechar={() => setAberta(null)} mudou={() => fazer({ op: 'quemSou' })} />}
    </>
  );
}

const SITUACAO = { sala: 'Esperando gente', inscricoes: 'Inscrições abertas', jogando: 'Em andamento', fim: 'Terminada' };

function Partidas({ torneio }) {
  const { r, erro, fazer } = usePainel(torneio ? 'torneios' : 'partidas');
  const [alvo, setAlvo] = useState(null);
  const [filtro, setFiltro] = useState('');
  const lista = r?.lista.filter((p) => !filtro || p.status === filtro);
  const estados = [...new Set(r?.lista.map((p) => p.status))];
  return (
    <>
      {estados.length > 1 && <div className="abas" role="group" aria-label="Situação"><button type="button" aria-pressed={!filtro} onClick={() => setFiltro('')}>Todas</button>{estados.map((k) => <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{SITUACAO[k]}</button>)}</div>}
      <Estado r={r} erro={erro} vazio={r && !r.lista.length && (torneio ? 'Nenhum torneio ainda.' : 'Nenhuma partida nos últimos 30 dias.')} />
      <ul className="salas">{lista?.map((p) => <li key={p.id}><div><b>{p.nome}</b><small>{SITUACAO[p.status]}, {torneio ? `${p.pessoas.length} de ${p.vagas} vagas` : MODOS[p.modo].nome}, {quando(p.atualizadaEm)}. {p.pessoas.join(', ')}</small></div><button type="button" onClick={() => setAlvo(p)}>Apagar</button></li>)}</ul>
      {alvo && <Motivo titulo={torneio ? 'Apagar torneio' : 'Apagar partida'} texto={`"${alvo.nome}" some para todos, ${torneio ? 'com as mesas' : 'com a conversa'}. Não tem volta.`} fechar={() => setAlvo(null)} confirmar={(x) => fazer({ op: torneio ? 'apagarTorneio' : 'apagarPartida', id: alvo.id, ...x })} />}
    </>
  );
}
const Torneios = () => <Partidas torneio />;

/** A conversa da mesa, com os recados da pessoa denunciada em destaque. */
function Conversa({ d, fechar }) {
  const { r, erro, fazer } = usePainel('conversa', { id: d.partida });
  const [alvo, setAlvo] = useState(null);
  return (
    <Janela titulo="Conversa da mesa" fechar={fechar} className="larga">
      <p>Os recados de {d.nomeAtual} estão em destaque.</p>
      <Estado r={r} erro={erro} vazio={r && !r.lista.length && 'Ninguém escreveu nessa mesa, ou ela já foi apagada.'} />
      <ol className="salas conversa-lida">{r?.lista.map((x) => <li key={x.id} className={x.uid === d.alvo ? 'alvo' : ''}><div><b>{x.nome}</b> {x.texto}<small>{quando(x.em)}</small></div><button type="button" onClick={() => setAlvo(x)}>Apagar</button></li>)}</ol>
      {alvo && <Motivo titulo="Apagar recado" texto={`"${alvo.texto}" some da conversa. O texto fica na auditoria.`} prontos={PRONTOS.slice(0, 1)} fechar={() => setAlvo(null)} confirmar={(x) => fazer({ op: 'apagarRecado', id: d.partida, recado: alvo.id, ...x })} />}
    </Janela>
  );
}

function Denuncias() {
  const [resolvidas, setResolvidas] = useState(false);
  const { r, erro, fazer } = usePainel('denuncias', { resolvidas });
  const [aberto, setAberto] = useState(null); // { tipo: 'resolver' | 'conversa' | 'ficha', d }
  const fechar = () => setAberto(null);
  const abrir = (tipo, d) => () => setAberto({ tipo, d });
  const revisao = (d) => d.porUid === d.alvo;
  return (
    <>
      <div className="abas" role="group" aria-label="Situação"><button type="button" aria-pressed={!resolvidas} onClick={() => setResolvidas(false)}>Esperando</button><button type="button" aria-pressed={resolvidas} onClick={() => setResolvidas(true)}>Resolvidas</button></div>
      <Estado r={r} erro={erro} vazio={r && !r.lista.length && (resolvidas ? 'Nenhuma denúncia resolvida ainda.' : 'Tudo em dia. Nenhuma denúncia esperando.')} />
      <ul className="salas denuncias">{r?.lista.map((d) => (
        <li key={d.id}><div><b>{revisao(d) ? `${d.nomeAtual} pede revisão da punição` : d.nomeAtual}</b><small>{quando(d.em)}, {espera(d.em)}{!revisao(d) && d.alvoNome !== d.nomeAtual && `. Denunciado como ${d.alvoNome}`}</small><p>{d.motivo}</p>{d.nota && <p><b>Decisão:</b> {d.nota}</p>}</div>
          <span className="fileira">{d.partida && <button type="button" onClick={abrir('conversa', d)}>Ver conversa</button>}<button type="button" onClick={abrir('ficha', d)}>Abrir ficha</button>{d.aberta && <button type="button" className="forte" onClick={abrir('resolver', d)}>Resolver</button>}</span></li>
      ))}</ul>
      {aberto?.tipo === 'conversa' && <Conversa d={aberto.d} fechar={fechar} />}
      {aberto?.tipo === 'ficha' && <Ficha uid={aberto.d.alvo} fechar={fechar} />}
      {aberto?.tipo === 'resolver' && <Motivo titulo={revisao(aberto.d) ? 'Responder pedido' : 'Resolver denúncia'} rotulo={revisao(aberto.d) ? 'Resposta para a pessoa' : 'O que foi decidido'}
        texto={revisao(aberto.d) ? 'A pessoa recebe este texto no sino. Para reativar a conta, use a ficha.' : 'Quem denunciou recebe um aviso de que a equipe analisou, sem ver esta nota. Para punir, use a ficha antes.'}
        prontos={revisao(aberto.d) ? [] : ['Conta punida.', 'Pessoa avisada.', 'Nada contra as regras.']} fechar={fechar} confirmar={(x) => fazer({ op: 'resolverDenuncia', id: aberto.d.id, ...x })} />}
    </>
  );
}

function Config() {
  const { config, fb } = useConta();
  // Só o que a pessoa mexeu fica aqui; o resto acompanha o servidor, para não gravar valor velho por cima.
  const [mudou, setMudou] = useState({});
  const c = { manutencao: false, convidados: false, aviso: '', tempoTurno: 120, ...config, ...mudou };
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const muda = (x) => { setMudou({ ...mudou, ...x }); setMsg(''); };
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setErro(''); try { await fb.admin({ op: 'config', ...c }); setMudou({}); setMsg('Configurações salvas.'); } catch (x) { setErro(x.message); } }}>
      <label className="marcar"><input type="checkbox" checked={c.manutencao} onChange={(e) => muda({ manutencao: e.target.checked })} /> Manutenção: ninguém cria sala nova</label>
      <label className="marcar"><input type="checkbox" checked={c.convidados} onChange={(e) => muda({ convidados: e.target.checked })} /> Convidados: quem recebe o código de uma sala joga só com um nome, sem conta</label>
      <p className="nota">Quem já está jogando termina a partida. Contra a IA e em turma no aparelho continua tudo funcionando.</p>
      <label>Aviso no topo do site<input maxLength={200} value={c.aviso} placeholder="Vazio não mostra nada" onChange={(e) => muda({ aviso: e.target.value })} /></label>
      {c.aviso && <><p className="nota">Como vai aparecer:</p><p className="faixa">{c.aviso}</p></>}
      <label>Tempo padrão por jogada<select value={c.tempoTurno} onChange={(e) => muda({ tempoTurno: Number(e.target.value) })}>
        {[...new Set([60, 120, 300, 86400, c.tempoTurno])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n === 86400 ? '1 dia' : n % 60 ? `${n} segundos` : `${n / 60} ${n === 60 ? 'minuto' : 'minutos'}`}</option>)}</select></label>
      {erro && <p className="aviso" role="alert">{erro}</p>}{msg && <p role="status">{msg}</p>}<button type="submit" className="forte">Salvar configurações</button>
    </form>
  );
}

function Equipe() {
  const { r, erro, fazer } = usePainel('admins');
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [falhou, setFalhou] = useState('');
  const [sai, setSai] = useState(null);
  const tentar = async (d, ok) => { setMsg(''); setFalhou(''); try { await fazer(d); setMsg(ok); setEmail(''); } catch (e) { setFalhou(e.message); } setSai(null); };
  if (!r) return <Estado r={r} erro={erro} />;
  const ativos = r.lista.filter((a) => a.ativo);
  return (
    <>
      <p>O admin master é o dono do jogo. Só ele nomeia e remove administradores.</p>
      <div className="rolagem"><table><thead><tr><th>O que pode fazer</th><th>Administrador</th><th>Admin master</th></tr></thead><tbody>
        {[['Ver o painel e a auditoria', 1], ['Resolver denúncias e avisar jogadores', 1], ['Suspender e bloquear jogadores', 1], ['Apagar partidas, torneios e recados', 1], ['Mudar as configurações e as regras do jogo', 1], ['Punir um administrador', 0], ['Nomear e remover administradores', 0]].map(([t, a]) => <tr key={t}><td>{t}</td><td>{a ? 'Sim' : 'Não'}</td><td>Sim</td></tr>)}
      </tbody></table></div>
      <h3>Administradores</h3>
      {!ativos.length && <p>Ninguém nomeado ainda.</p>}
      <ul className="salas">{ativos.map((a) => <li key={a.uid}><div><b>{a.email}</b></div>{r.podeNomear && <button type="button" onClick={() => setSai(a)}>Remover</button>}</li>)}</ul>
      {r.podeNomear && <form onSubmit={(e) => { e.preventDefault(); tentar({ op: 'nomear', email }, `${email} agora é administrador.`); }}><label>E-mail de quem já entrou no jogo<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><button type="submit">Nomear administrador</button></form>}
      {falhou && <p className="aviso" role="alert">{falhou}</p>}{msg && <p role="status">{msg}</p>}
      {sai && <Motivo titulo="Remover administrador" texto={`${sai.email} perde o acesso ao painel na hora. Dá para nomear de novo depois.`} fechar={() => setSai(null)}
        confirmar={async (x) => { setFalhou(''); await fazer({ op: 'remover', uid: sai.uid, ...x }); setMsg(`${sai.email} saiu da equipe.`); }} />}
    </>
  );
}

const celula = (v) => { const t = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replaceAll('"', '""')}"`; };
function baixar(lista) {
  const linhas = lista.map((a) => [quando(a.em), ACAO[a.acao] || a.acao, a.porNome, a.dados?.nome, a.dados?.motivo || a.dados?.nota]);
  const csv = `\ufeff${[['Quando', 'Ação', 'Quem fez', 'Sobre', 'Motivo'], ...linhas].map((l) => l.map(celula).join(';')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: 'auditoria.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Auditoria() {
  const { fb } = useConta();
  const { r, erro } = usePainel('auditoria');
  const [mais, setMais] = useState([]);
  const [acabou, setAcabou] = useState(false);
  const [falhou, setFalhou] = useState('');
  const [acao, setAcao] = useState('');
  if (!r?.lista.length) return <Estado r={r} erro={erro} vazio={r && 'Nada registrado ainda.'} />;
  const todas = [...r.lista, ...mais];
  const lista = todas.filter((a) => !acao || a.acao === acao);
  const buscarMais = async () => {
    setFalhou('');
    try { const x = await fb.admin({ op: 'auditoria', antes: todas.at(-1).em }); setMais([...mais, ...x.lista]); setAcabou(x.lista.length < 100); } catch (e) { setFalhou(e.message); }
  };
  return (
    <>
      <div className="linha filtro"><label>Mostrar<select value={acao} onChange={(e) => setAcao(e.target.value)}><option value="">Tudo</option>{[...new Set(todas.map((a) => a.acao))].map((k) => <option key={k} value={k}>{ACAO[k] || k}</option>)}</select></label>
        <button type="button" onClick={() => baixar(lista)}>Baixar planilha</button></div>
      <ol className="diario sem-teto">{lista.map((a) => <li key={a.id}><b>{ACAO[a.acao] || a.acao}</b>{a.dados?.nome ? `: ${a.dados.nome}` : ''}<small>{quando(a.em)}, por {a.porNome}</small>{(a.dados?.motivo || a.dados?.nota) && <span>{a.dados.motivo || a.dados.nota}</span>}</li>)}</ol>
      {falhou && <p className="aviso" role="alert">{falhou}</p>}
      {!acabou && todas.length >= 100 && <button type="button" onClick={buscarMais}>Ver mais antigas</button>}
    </>
  );
}

const CORPO = { hoje: Hoje, numeros: Numeros, pessoas: Pessoas, partidas: Partidas, torneios: Torneios, denuncias: Denuncias, regras: RegrasAdmin, ideias: Ideias, config: Config, equipe: Equipe, auditoria: Auditoria };

/** No celular, a seção aberta pode estar fora da vista: a faixa corre até ela quando o botão aparece ou passa a ser o atual. */
const aVista = (botao) => botao?.scrollIntoView({ block: 'nearest', inline: 'center' });

export default function Admin() {
  const [q, setQ] = useSearchParams();
  const { nivel } = useConta();
  const aba = Object.hasOwn(ABAS, q.get('aba')) ? q.get('aba') : 'hoje';
  const abrir = (a) => setQ({ aba: a });
  const Corpo = CORPO[aba];
  return (
    <Exige admin>
      <main className="pagina painel"><h1>Painel</h1><p className="nota">Você entrou como {nivel === 'master' ? 'admin master' : 'administrador'}. Tudo o que muda algo fica na auditoria.</p>
        <nav aria-label="Seções do painel">{Object.entries(ABAS).map(([k, t]) => <button key={k} type="button" ref={aba === k ? aVista : null} aria-current={aba === k ? 'page' : undefined} onClick={() => abrir(k)}>{t}</button>)}</nav>
        <section><h2>{ABAS[aba]}</h2><Corpo key={aba} abrir={abrir} /></section>
      </main>
    </Exige>
  );
}
