/** Meu porto: um lugar só para o capitão, as partidas, as aventuras, a tripulação, as competições e a conta. Funciona sem conta, com o que está no aparelho. */
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { diarioLocal, feitosLocais, guardarVisual, lembrar, meusMapas, rostoLocal, visualLocal } from '../core/aparelho.js';
import { soltarAparelho } from '../core/avisos.jsx';
import { useConta } from '../core/conta.jsx';
import { useGuardado } from '../core/guardado.js';
import { CORES, MODOS } from '../engine/data.js';
import { MAPAS } from '../engine/extras.js';
import { BANDEIRAS, CONQUISTAS, conquistasDe, conquistou, nomeTemporada, temporadaDe, VELAS, visualValido } from '../engine/premios.js';
import Aparencia, { JanelaAparencia, Retrato } from '../game/aparencia.jsx';
import { CAPITULOS, capitulosVencidos } from '../game/campanha.js';
import { CartaMar } from '../game/capa.jsx';
import { NAVIOS } from '../game/navios.js';
import { Carregando, NOME_ROSTO, Regua, Rosto } from '../game/pecas.jsx';
import { SorteiaNome } from '../game/Variedade.jsx';
import { Busto, Cera, Vazio } from '../game/visuais.jsx';
import { ListaDeAmigos } from './Amigos.jsx';
import { Numeros } from './Capitao.jsx';

const HEX = Object.fromEntries(CORES.map((c) => [c.id, c.hex]));
const dia = (d) => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
const conta = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
const suspensa = (p) => Boolean(p?.situacao && p.situacao !== 'ativa' && !(p.situacaoAte && p.situacaoAte < Date.now()));

/** Aba que só existe online, para quem está sem conta ou como convidado. */
const PedeConta = ({ aba, figura, titulo, children }) => (
  <Vazio figura={figura} como="h2" titulo={titulo}><p>{children} A conta é grátis, e o progresso deste aparelho vai junto.</p>
    <Link className="botao forte" to="/entrar" state={{ de: `/perfil?aba=${aba}` }}>Entrar ou criar conta</Link></Vazio>
);

// ---------------------------------------------------------------- capitão

/** Nome, rosto, lema, navio e dado. É também a primeira tela de quem acabou de criar a conta. */
function Ficha() {
  const c = useConta();
  const ir = useNavigate();
  const de = useLocation().state?.de;
  const { perfil, pessoa } = c;
  const [f, setF] = useState({ nome: perfil?.nome || pessoa.displayName?.slice(0, 24) || '', avatar: perfil?.avatar ?? rostoLocal(), lema: perfil?.lema || '', visual: visualValido(perfil?.visual || visualLocal(), perfil?.feitos) });
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const fechada = suspensa(perfil);
  useEffect(() => { setMsg(''); }, [f]);
  const salvar = async (e) => {
    e.preventDefault(); setErro('');
    try { await c.salvarPerfil({ ...f, nome: f.nome.trim(), lema: f.lema.trim() }); if (de) ir(de); else setMsg('Perfil salvo.'); } catch (x) { setErro(fechada ? 'Conta suspensa ou bloqueada não troca nome, rosto nem lema.' : x.code ? 'Não foi possível salvar. O nome precisa ter de 2 a 24 letras.' : `O navio e o dado não foram salvos. ${x.message}`); }
  };
  return (
    <form onSubmit={salvar}>
      <Aparencia avatar={f.avatar} visual={f.visual} feitos={perfil?.feitos} mudar={(x) => setF({ ...f, ...x })} />
      <div className="campos"><label>Nome de capitão<span className="com-dado"><input required minLength={2} maxLength={24} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /><SorteiaNome de="você" mudar={(nome) => setF({ ...f, nome })} /></span></label>
        <label>Lema<input maxLength={80} value={f.lema} placeholder="Aparece no ranking" onChange={(e) => setF({ ...f, lema: e.target.value })} /></label></div>
      {erro && <p className="aviso" role="alert">{erro}</p>}{msg && <p role="status">{msg}</p>}
      {fechada && <p className="nota">Conta suspensa ou bloqueada não troca nome, rosto nem lema.</p>}
      <button type="submit" className="forte" disabled={fechada}>{perfil ? 'Salvar perfil' : 'Entrar no porto'}</button>
    </form>
  );
}

function CapitaoDoAparelho({ eu, mudar }) {
  const [trocando, setTrocando] = useState(false);
  return (
    <>
      <section className="atalho-visual">
        <Retrato {...eu} lugar={0} />
        <div><h2>Capitão deste aparelho</h2><p>{NOME_ROSTO[eu.avatar]}, no navio {NAVIOS[eu.visual.casco ?? 0].nome}.</p>
          <button type="button" className="forte" onClick={() => setTrocando(true)}>Trocar capitão, navio e dado</button></div>
      </section>
      <p>Com uma conta grátis, você dá nome e lema ao seu capitão e joga com ele nas salas online. <Link to="/entrar" state={{ de: '/perfil' }}>Entrar ou criar conta</Link></p>
      {trocando && <JanelaAparencia {...eu} feitos={feitosLocais()} lugar={0} salvar={(v) => { guardarVisual(v); mudar(v); }} fechar={() => setTrocando(false)} />}
    </>
  );
}

function Capitao({ eu, mudar }) {
  const { perfil, pessoa } = useConta();
  return perfil ? <><Ficha /><p className="fileira"><Link className="botao" to={`/capitao/${pessoa.uid}`}>Como os outros me veem</Link></p></> : <CapitaoDoAparelho eu={eu} mudar={mudar} />;
}

// ---------------------------------------------------------------- diário de bordo

/** Partidas online terminadas nos últimos 30 dias. `undefined` enquanto busca. */
function useTerminadas(quantas) {
  const { fb, uid, perfil } = useConta();
  const tem = Boolean(perfil);
  const [lista, setLista] = useState(undefined);
  useEffect(() => {
    if (!tem) return;
    const { collection, getDocs, limit, orderBy, query, where } = fb.F;
    getDocs(query(collection(fb.db, 'partidas'), where('membros', 'array-contains', uid), where('status', '==', 'fim'), orderBy('atualizadaEm', 'desc'), limit(quantas)))
      .then((s) => setLista(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setLista([]));
  }, [fb, uid, tem, quantas]);
  return lista;
}

const Resultado = ({ venceu, sem }) => <span className={`etiqueta ${sem ? '' : venceu ? 'boa' : 'ruim'}`}>{sem ? 'Encerrada' : venceu ? 'Vitória' : 'Derrota'}</span>;

/** Partidas online que terminaram nos últimos 30 dias, com o replay. */
function Online() {
  const { uid } = useConta();
  const [quantas, setQuantas] = useState(10);
  const lista = useTerminadas(quantas);
  if (!lista) return <Carregando>Buscando partidas…</Carregando>;
  if (!lista.length) return <p>Nenhuma partida online terminada nos últimos 30 dias. <Link to="/salas">Procurar uma sala</Link></p>;
  return (
    <>
      <ul className="mesas">{lista.map((p) => (
        <li key={p.id}><Resultado venceu={p.vencedores.includes(uid)} sem={!p.vencedores.length} /><div><b>{p.nome}</b><small>{MODOS[p.modo].nome}{p.atualizadaEm && `, ${dia(p.atualizadaEm.toDate())}`}</small></div>
          <span className="assentos" role="img" aria-label={p.assentos.map((a) => a.nome).join(', ')}>{p.assentos.map((a) => <Rosto key={a.id} n={a.avatar} cor={HEX[a.cor]} t={36} />)}</span>
          <Link className="botao" to={`/replay/${p.id}`}>Replay</Link></li>
      ))}</ul>
      {lista.length === quantas && quantas < 50 && <button type="button" onClick={() => setQuantas(50)}>Ver mais partidas</button>}
    </>
  );
}

function Diario() {
  const { perfil } = useConta();
  const [quantas, setQuantas] = useState(10);
  const feitas = diarioLocal();
  const feitos = feitosLocais();
  const mapas = Object.keys(MAPAS).filter((m) => feitos[`em_${m}`]);
  return (
    <>
      {perfil && <><h2>Números online</h2><Numeros p={perfil} /><h2>Partidas online</h2><Online /></>}
      <h2>Partidas contra a IA</h2>
      {feitas.length ? (
        <>
          <ul className="mesas">{feitas.slice(0, quantas).map((p, i) => (
            <li key={p.id}><Resultado venceu={p.venceu} /><div><b>{p.capitulo == null ? MAPAS[p.mapa]?.nome : `Campanha: ${CAPITULOS[p.capitulo]?.titulo}`}</b><small>{p.capitulo == null ? MODOS[p.modo]?.nome : MAPAS[p.mapa]?.nome}, {conta(p.rodada, 'rodada', 'rodadas')}, {dia(new Date(p.em))}</small>
              <ul className="pontos-mesa">{p.mesa.toSorted((a, b) => b.pontos - a.pontos).map((j, n) => <li key={n}>{j.eu ? <b>Você {j.pontos}</b> : `${j.nome} ${j.pontos}`}</li>)}</ul></div>
              <span className="assentos" aria-hidden="true">{p.mesa.map((j, n) => <Rosto key={n} n={j.avatar} cor={HEX[j.cor]} t={36} />)}</span>
              {i === 0 && <Link className="botao" to="/replay">Replay</Link>}</li>
          ))}</ul>
          {feitas.length > quantas && <button type="button" onClick={() => setQuantas(50)}>Ver mais partidas</button>}
        </>
      ) : <Vazio figura={6} titulo="O diário está em branco"><p>Termine uma partida contra a IA e ela aparece aqui, com o placar.</p><Link className="botao" to="/nova">Jogar agora</Link></Vazio>}
      {mapas.length > 0 && (
        <><h2>Contra a IA, por mapa</h2>
          <table className="por-mapa"><thead><tr><th scope="col">Mapa</th><th scope="col">Partidas</th><th scope="col">Vitórias</th></tr></thead>
            <tbody>{mapas.map((m) => <tr key={m}><th scope="row">{MAPAS[m].nome}</th><td>{feitos[`em_${m}`]}</td><td>{feitos[`venceu_${m}`] || 0}</td></tr>)}</tbody></table></>
      )}
    </>
  );
}

// ---------------------------------------------------------------- aventuras

function Aventuras() {
  const { perfil } = useConta();
  const vencidos = capitulosVencidos();
  const mapas = meusMapas();
  const local = feitosLocais();
  const feitas = (f) => conquistasDe(f).length;
  // as três mais perto de sair, contra a IA
  const perto = CONQUISTAS.filter((c) => !c.online && !conquistou(c, local)).map((c) => ({ c, n: local[c.feito] || 0 })).sort((a, b) => b.n / b.c.alvo - a.n / a.c.alvo).slice(0, 3);
  return (
    <>
      <h2>Campanha</h2>
      <p>{vencidos >= CAPITULOS.length ? 'Você venceu os oito capítulos. Seu nome é lenda nos sete mares.' : `${vencidos} de ${CAPITULOS.length} capítulos vencidos. O próximo é “${CAPITULOS[vencidos].titulo}”, no mapa ${MAPAS[CAPITULOS[vencidos].mapa].nome}.`}</p>
      <Regua n={(vencidos / CAPITULOS.length) * 10} de={10} rotulo={`${vencidos} de ${CAPITULOS.length}`} />
      <p className="fileira"><Link className="botao forte" to="/campanha">{vencidos ? 'Continuar a campanha' : 'Começar a campanha'}</Link></p>
      <h2>Conquistas</h2>
      <p>{perfil && `Online, ${feitas(perfil.feitos)} de ${CONQUISTAS.length}. `}Contra a IA, {feitas(local)} de {CONQUISTAS.filter((c) => !c.online).length}.{perto.length > 0 && ' Estas são as mais perto:'}</p>
      <ul className="conquistas">{perto.map(({ c, n }) => <li key={c.id}><Cera id={c.id} feito={false} t={72} /><div><b>{c.nome}</b><p>{c.texto}</p><span className="falta-pouco"><Regua n={(n / c.alvo) * 10} de={10} rotulo={`${n} de ${c.alvo}`} /><span aria-hidden="true">{n} de {c.alvo}</span></span></div></li>)}</ul>
      <p className="fileira"><Link className="botao" to="/conquistas">Ver todas as conquistas</Link></p>
      <h2>Mapas desenhados</h2>
      {mapas.length ? <ul className="meus-mares">{mapas.map((m) => <li key={m.id}><CartaMar desenho={m.linhas} tema={m.clima} /><b>{m.nome}</b></li>)}</ul> : <p>Você ainda não desenhou nenhum mapa.</p>}
      <p className="fileira"><Link className="botao" to="/editor">{mapas.length ? 'Abrir o editor de mapas' : 'Desenhar um mapa'}</Link></p>
    </>
  );
}

// ---------------------------------------------------------------- tripulação

/** Quem mais aparece nas suas mesas dos últimos 30 dias. */
function Rivais() {
  const { uid } = useConta();
  const lista = useTerminadas(50);
  const por = new Map();
  for (const p of lista || []) for (const a of p.assentos) if (a.id !== uid && !a.ia && !a.convidado) { const r = por.get(a.id) || { ...a, vezes: 0, ganhei: 0 }; r.vezes += 1; if (p.vencedores.includes(uid)) r.ganhei += 1; por.set(a.id, r); }
  const rivais = [...por.values()].sort((a, b) => b.vezes - a.vezes).slice(0, 5);
  if (!rivais.length) return null;
  return (
    <><h2>Quem mais joga com você</h2>
      <ul className="postos">{rivais.map((r) => <li key={r.id}><Busto n={r.avatar} /><div><b><Link to={`/capitao/${r.id}`}>{r.nome}</Link></b><small>{conta(r.vezes, 'partida', 'partidas')} em 30 dias, você venceu {r.ganhei}</small></div></li>)}</ul></>
  );
}

function Tripulacao() {
  const { perfil, convidado } = useConta();
  if (!perfil || convidado) return <PedeConta aba="tripulacao" figura={3} titulo="Sua tripulação espera no porto">Com conta, você guarda seus amigos e chama todos para a sala com um toque.</PedeConta>;
  return <><h2>Amigos</h2><ListaDeAmigos /><Rivais /></>;
}

// ---------------------------------------------------------------- competições

function Competicoes() {
  const { fb, uid, perfil, convidado } = useConta();
  const temporada = temporadaDe(Date.now());
  const conta1 = Boolean(perfil) && !convidado;
  const [mes, setMes] = useState(undefined);
  const [torneios, setTorneios] = useState(undefined);
  useEffect(() => {
    if (!conta1) return;
    const { collection, doc, getDoc, getDocs, limit, query, where } = fb.F;
    getDoc(doc(fb.db, 'temporadas', temporada, 'capitaes', uid)).then((d) => setMes(d.data() || null), () => setMes(null));
    getDocs(query(collection(fb.db, 'torneios'), where('membros', 'array-contains', uid), limit(20))).then((s) => setTorneios(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setTorneios([]));
  }, [fb, uid, conta1, temporada]);
  if (!conta1) return <PedeConta aba="competicoes" figura={13} titulo="A coroa do mês não tem dono">Com conta, você entra no ranking da temporada e nos torneios.</PedeConta>;
  const f = perfil.feitos || {};
  const trofeus = [['podio', f.podios, 'pódio de temporada', 'pódios de temporada', `Bandeira ${BANDEIRAS.coroa?.nome || 'Coroa'}`], ['campeao', f.torneios, 'torneio vencido', 'torneios vencidos', `Vela ${VELAS.dourada.nome}`]].filter((x) => x[1]);
  return (
    <>
      <h2>Temporada de {nomeTemporada(temporada)}</h2>
      {mes === undefined ? <Carregando>Contando os saques…</Carregando> : mes?.partidas ? <p><b>{conta(mes.pontos, 'ponto', 'pontos')}</b> em {conta(mes.partidas, 'partida', 'partidas')}, com {conta(mes.vitorias, 'vitória', 'vitórias')}.</p>
        : <p>Você ainda não pontuou neste mês. Vitória vale 3 pontos e jogar até o fim vale 1.</p>}
      <p className="fileira"><Link className="botao" to="/ranking">Ver o ranking</Link></p>
      <h2>Troféus</h2>
      {trofeus.length ? <ul className="lacres">{trofeus.map(([id, n, um, muitos, premio]) => <li key={id}><Cera id={id} t={72} /><b>{conta(n, um, muitos)}</b><small>{premio}</small></li>)}</ul>
        : <p>Nenhum ainda. Fique entre os três primeiros do mês ou vença um torneio.</p>}
      <h2>Seus torneios</h2>
      {torneios === undefined ? <Carregando>Procurando torneios…</Carregando> : torneios.length ? <ul className="mesas">{torneios.map((t) => (
        <li key={t.id}><span className={`etiqueta ${{ jogando: 'rival', inscricoes: 'boa' }[t.status] || ''}`}>{t.campeao === uid ? 'Você venceu' : { inscricoes: 'Inscrições abertas', jogando: 'Em andamento', fim: 'Encerrado' }[t.status]}</span><div><b>{t.nome}</b><small>{t.inscritos.length} de {t.vagas} capitães</small></div><Link className="botao" to={`/torneio/${t.id}`}>Abrir</Link></li>
      ))}</ul> : <p>Você não está em nenhum torneio.</p>}
      <p className="fileira"><Link className="botao" to="/torneios">Procurar ou criar torneio</Link></p>
    </>
  );
}

// ---------------------------------------------------------------- conta

/** Conta punida: o motivo, o prazo e um pedido de revisão para a equipe. */
function Punicao({ perfil }) {
  const { fb, uid } = useConta();
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState('');
  // O motivo fica fora do perfil, que qualquer conta lê. Punição antiga ainda pode trazer no perfil.
  const [motivo, setMotivo] = useState(perfil.situacaoMotivo || '');
  useEffect(() => {
    fb.F.getDoc(fb.F.doc(fb.db, 'perfis', uid, 'privado', 'punicao')).then((d) => { if (d.data()?.motivo) setMotivo(d.data().motivo); }, () => {});
  }, [fb, uid]);
  const pedir = async (e) => {
    e.preventDefault();
    if (texto.trim().length < 5) { setEstado('curto'); return; } // a regra conta as letras sem os espaços das pontas
    try {
      await fb.F.addDoc(fb.F.collection(fb.db, 'denuncias'), { porUid: uid, alvo: uid, alvoNome: perfil.nome, partida: '', motivo: texto.trim(), aberta: true, em: fb.F.serverTimestamp() });
      setEstado('enviado');
    } catch { setEstado('erro'); }
  };
  return (
    <section className="aviso">
      <p><b>Sua conta está {perfil.situacao}{perfil.situacaoAte ? ` até ${new Date(perfil.situacaoAte).toLocaleDateString('pt-BR')}` : ''}.</b>{motivo && ` Motivo: ${motivo}`}</p>
      <p>Você não joga online enquanto isso, mas a IA, a campanha e a turma no aparelho continuam liberadas.</p>
      {estado === 'enviado' ? <p role="status">Pedido enviado. A resposta chega no sino.</p> : (
        <details><summary>Pedir revisão</summary><form onSubmit={pedir}><label>O que a equipe precisa saber?<textarea rows={3} minLength={5} maxLength={300} required value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
          {estado === 'curto' && <p role="alert">Escreva pelo menos 5 letras.</p>}{estado === 'erro' && <p role="alert">Não foi possível enviar. Tente de novo.</p>}<button type="submit">Enviar pedido</button></form></details>)}
    </section>
  );
}

/** Cópia dos dados da própria pessoa, em um arquivo. */
async function baixarDados(fb, pessoa, perfil) {
  const { collection, doc, getDoc, getDocs, query, where } = fb.F;
  const ler = async (nome, campo) => (await getDocs(query(collection(fb.db, nome), where(campo, 'array-contains', pessoa.uid)))).docs.map((d) => ({ id: d.id, ...d.data() }));
  const [amizades, partidas, guardado] = await Promise.all([ler('amizades', 'pessoas'), ler('partidas', 'membros'), getDoc(doc(fb.db, 'perfis', pessoa.uid, 'guardado', 'jogo'))]);
  const dados = { email: pessoa.email, perfil, campanhaMapasEPreferencias: guardado.data() || null, amizades, partidas: partidas.map(({ visao: _v, ...p }) => p) };
  const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'mare-de-saque-meus-dados.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Conta() {
  const c = useConta();
  const ir = useNavigate();
  const { perfil, pessoa, convidado } = c;
  const [erro, setErro] = useState('');
  const [excluir, setExcluir] = useState('');
  const [confirmou, setConfirmou] = useState('');
  const atalhos = <p className="fileira"><Link className="botao" to="/ajustes">Som, leitura e avisos</Link><Link className="botao" to="/privacidade">Privacidade</Link></p>;
  if (!perfil) return <><PedeConta aba="conta" figura={5} titulo="Você está jogando sem conta">Tudo o que você fez está guardado só neste aparelho.</PedeConta>{atalhos}</>;
  return (
    <>
      <h2>Sua conta</h2>
      {convidado ? <p>Você está como convidado. Sem conta, seu nome e seus números somem depois de 30 dias sem jogar ou se você sair. <Link to="/entrar" state={{ de: '/perfil?aba=conta' }}>Criar conta e guardar tudo</Link></p>
        : <p>Você entrou com {pessoa.email}. Nenhum outro jogador vê esse e-mail.</p>}
      {!convidado && !pessoa.emailVerified && <p>Seu e-mail ainda não foi confirmado. Confirme para recuperar a senha sem susto. {confirmou ? <span role="status">{confirmou}</span> : <button type="button" className="limpo link" onClick={() => c.confirmarEmail().then(() => setConfirmou('Link enviado para o seu e-mail.'), (e) => setConfirmou(e.message))}>Mandar o link de novo</button>}</p>}
      {erro && <p className="aviso" role="alert">{erro}</p>}
      <h2>Preferências</h2>{atalhos}
      <h2>Seus dados</h2>
      <div className="fileira">
        <button type="button" onClick={() => baixarDados(c.fb, pessoa, perfil).catch(() => setErro('Não foi possível juntar seus dados agora. Tente de novo.'))}>Baixar meus dados</button>
        <button type="button" onClick={async () => { await soltarAparelho(c.fb); await c.sair(); ir('/'); }}>{convidado ? 'Sair e perder este nome' : 'Sair da conta'}</button>
      </div>
      <details><summary>Excluir minha conta</summary>
        <p>Apaga perfil, conquistas, campanha, mapas, amizades, recados e partidas da conta. O que está neste aparelho continua nele. Não tem volta. Digite EXCLUIR para confirmar.</p>
        <input aria-label="Digite EXCLUIR" value={excluir} onChange={(e) => setExcluir(e.target.value)} />
        <button type="button" className="perigo" disabled={excluir !== 'EXCLUIR'} onClick={async () => { try { await c.fb.excluirConta(); lembrar('dono', null); await c.sair(); ir('/'); } catch (e) { setErro(e.message); } }}>Excluir conta</button></details>
    </>
  );
}

// ---------------------------------------------------------------- página

const ABAS = { capitao: ['Capitão', Capitao], diario: ['Diário de bordo', Diario], aventuras: ['Aventuras', Aventuras], tripulacao: ['Tripulação', Tripulacao], competicoes: ['Competições', Competicoes], conta: ['Conta', Conta] };
/** No celular, a aba aberta pode estar fora da vista: a faixa corre até ela. */
const aVista = (a) => a?.scrollIntoView({ block: 'nearest', inline: 'center' });

export default function Porto() {
  const { carregando, pessoa, perfil } = useConta();
  const [q] = useSearchParams();
  useGuardado();
  const [local, setLocal] = useState(() => ({ avatar: rostoLocal(), visual: visualLocal() }));
  if (carregando || (pessoa && perfil === undefined)) return <main><Carregando>Abrindo o porto…</Carregando></main>;
  if (pessoa && !perfil) return <main className="pagina perfil"><h1>Como quer ser chamado?</h1><p>É só isso para começar. Dá para mudar quando quiser.</p><Ficha /></main>;
  const aba = Object.hasOwn(ABAS, q.get('aba')) ? q.get('aba') : 'capitao';
  const Corpo = ABAS[aba][1];
  return (
    <main className="pagina perfil meu-porto">
      <header className="quem"><Busto n={perfil?.avatar ?? local.avatar} /><div><h1>{perfil ? perfil.nome : 'Meu porto'}</h1><p>{perfil ? perfil.lema || 'Meu porto' : 'Tudo o que você fez neste aparelho.'}</p></div></header>
      {suspensa(perfil) && <Punicao perfil={perfil} />}
      <nav className="abas" aria-label="Seções do porto">{Object.entries(ABAS).map(([k, [nome]]) => <Link key={k} ref={k === aba ? aVista : null} to={`/perfil?aba=${k}`} replace aria-current={k === aba ? 'page' : undefined}>{nome}</Link>)}</nav>
      <section key={aba}><Corpo eu={local} mudar={setLocal} /></section>
    </main>
  );
}
