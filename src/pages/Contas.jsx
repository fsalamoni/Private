/** Entrar, perfil e privacidade. */
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { soltarAparelho } from '../core/avisos.jsx';
import { Exige, useConta } from '../core/conta.jsx';
import { CORES, MODOS } from '../engine/data.js';
import { lembrar, rostoLocal, visualLocal } from '../core/aparelho.js';
import { visualValido } from '../engine/premios.js';
import Aparencia from '../game/aparencia.jsx';
import { Carregando, Rosa, Rosto } from '../game/pecas.jsx';
import { SorteiaNome } from '../game/Variedade.jsx';
import { Busto, Vazio } from '../game/visuais.jsx';
import { Numeros } from './Capitao.jsx';

/** Por que a conta foi pedida, conforme a página de onde a pessoa veio. */
const PORQUE = [[/abrir=1/, 'Entre para abrir a sua sala e mandar o convite. Quem você chamar entra pelo link.'], [/^\/sala|^\/salas/, 'Entre para jogar com outras pessoas.'], [/^\/torneio/, 'Entre para ver e disputar torneios.'], [/^\/amigos/, 'Entre para adicionar amigos.'], [/^\/(ranking|capitao)/, 'Entre para ver o ranking e os capitães.'], [/^\/admin/, 'Entre com a conta da equipe.']];

/** Quem foi chamado para uma sala joga só com um nome. */
function SoComNome({ entrar, ocupado, erro }) {
  const [nome, setNome] = useState('');
  return (
    <form className="so-nome" onSubmit={(e) => { e.preventDefault(); entrar(nome.trim()); }}>
      <label>Seu nome de capitão<span className="com-dado"><input required minLength={2} maxLength={24} autoComplete="nickname" value={nome} onChange={(e) => setNome(e.target.value)} /><SorteiaNome de="você" mudar={setNome} /></span></label>
      {erro && <p className="aviso" role="alert">{erro}</p>}
      <button type="submit" className="forte" disabled={ocupado || nome.trim().length < 2}>Jogar como convidado</button>
      <p className="nota">Sem e-mail e sem senha. Convidado não entra no ranking, e o nome some depois de 30 dias sem jogar. Dá para criar conta quando quiser, sem perder nada.</p>
    </form>
  );
}

function Entrar() {
  const c = useConta();
  const de = useLocation().state?.de || '/salas';
  const [criando, setCriando] = useState(c.convidado);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [ver, setVer] = useState(false);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [entrouAgora, setEntrouAgora] = useState(false);
  const [comConta, setComConta] = useState(false);
  if (c.pessoa && !c.convidado) return <Navigate to={de} replace />;
  if (c.convidado && entrouAgora) return <Navigate to={de} replace />;
  const fazer = async (f) => { setErro(''); setMsg(''); setOcupado(true); try { await f(); } catch (e) { setErro(e.message); } finally { setOcupado(false); } };
  if (!c.carregando && !c.fb) return <Exige />;
  if (/^\/salas/.test(de) && !/abrir=1/.test(de) && c.config.convidados && !c.pessoa && !comConta) {
    return (
      <main className="pagina"><div className="entrada folha graduada">
        <span className="entrada-arte" aria-hidden="true"><Rosa t={300} /><Busto n={1} /></span>
        <div>
          <h1>{/codigo=/.test(de) ? 'Chamaram você para jogar' : 'Entrar nas salas'}</h1>
          <p>Diga só como quer ser chamado.</p>
          <SoComNome ocupado={ocupado || !c.fb} erro={erro} entrar={(nome) => fazer(async () => { await c.convidar(nome); setEntrouAgora(true); })} />
          <p className="ou">ou</p>
          <button type="button" onClick={() => { setErro(''); setComConta(true); }}>Entrar com a minha conta</button>
          <p className="nota">Ao entrar, você concorda com a <Link to="/privacidade">política de privacidade</Link>.</p>
        </div></div>
      </main>
    );
  }
  return (
    <main className="pagina"><div className="entrada folha graduada">
      <span className="entrada-arte" aria-hidden="true"><Rosa t={300} /><Busto n={criando ? 1 : 5} /></span>
      <div>
      <h1>{criando ? 'Criar conta' : 'Entrar'}</h1>
      {c.convidado ? <p>Você segue com o mesmo nome e leva o progresso deste aparelho. Se já tem conta, entre nela por aqui: as salas em que está como convidado ficam para trás.</p> : <p>{PORQUE.find(([re]) => re.test(de))?.[1] || 'A conta serve para salas online, torneios e ranking.'} Contra a IA você <Link to="/nova">joga sem conta</Link>.</p>}
      <button type="button" disabled={ocupado || !c.fb} onClick={() => fazer(c.google)}>
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285f4" d="M46 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.400c-.6 2.900-2.200 5.300-4.600 7v5.800h7.500C43.700 37.700 46 31.700 46 24.500z" /><path fill="#34a853" d="M24 47c6.200 0 11.400-2 15.200-5.500l-7.500-5.800c-2 1.400-4.700 2.200-7.700 2.200-6 0-11-4-12.800-9.400H3.500v6C7.300 42 15 47 24 47z" /><path fill="#fbbc05" d="M11.200 28.500a13.800 13.800 0 0 1 0-9v-6H3.500a23 23 0 0 0 0 21z" /><path fill="#ea4335" d="M24 10.100c3.400 0 6.400 1.200 8.800 3.400l6.600-6.600C35.400 3.200 30.200 1 24 1 15 1 7.300 6 3.500 13.500l7.700 6C13 14.100 18 10.100 24 10.100z" /></svg>
        Continuar com Google</button>
      <p className="ou">ou</p>
      <form onSubmit={(e) => { e.preventDefault(); fazer(() => (criando ? c.criar(email, senha) : c.entrar(email, senha))); }}>
        <label>E-mail<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Senha{criando && <small> (6 letras ou números, no mínimo)</small>}<input type={ver ? 'text' : 'password'} required minLength={6} autoComplete={criando ? 'new-password' : 'current-password'} value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
        <label className="marcar pequeno"><input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} /> Mostrar a senha</label>
        {erro && <p className="aviso" role="alert">{erro}</p>}{msg && <p role="status">{msg}</p>}
        <button type="submit" className="forte" disabled={ocupado || !c.fb}>{criando ? 'Criar conta' : 'Entrar'}</button>
      </form>
      <p className="entrada-saidas"><button type="button" className="limpo link" onClick={() => { setCriando(!criando); setErro(''); }}>{criando ? 'Já tenho conta' : 'Criar conta com e-mail'}</button>{' '}
        {!criando && <button type="button" className="limpo link" onClick={() => (email ? fazer(async () => { await c.esqueci(email); setMsg('Se houver conta com esse e-mail, o link para trocar a senha chega em instantes.'); }) : setErro('Digite seu e-mail no campo acima primeiro.'))}>Esqueci a senha</button>}</p>
      <p className="nota">Ao entrar, você concorda com a <Link to="/privacidade">política de privacidade</Link>.</p>
      </div></div>
    </main>
  );
}

const HEX = Object.fromEntries(CORES.map((c) => [c.id, c.hex]));

/** Partidas online que terminaram nos últimos 30 dias, com o replay. */
function Historico() {
  const { fb, uid } = useConta();
  const [lista, setLista] = useState(null);
  const [quantas, setQuantas] = useState(10);
  useEffect(() => {
    const { collection, getDocs, limit, orderBy, query, where } = fb.F;
    getDocs(query(collection(fb.db, 'partidas'), where('membros', 'array-contains', uid), where('status', '==', 'fim'), orderBy('atualizadaEm', 'desc'), limit(quantas)))
      .then((s) => setLista(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setLista([]));
  }, [fb, uid, quantas]);
  if (!lista) return <Carregando>Buscando partidas…</Carregando>;
  if (!lista.length) return <Vazio figura={6} titulo="O diário está em branco"><p>Nenhuma partida online terminada nos últimos 30 dias.</p><Link className="botao" to="/salas">Jogar agora</Link></Vazio>;
  return (
    <>
      <ul className="mesas">{lista.map((p) => (
        <li key={p.id}><span className={`etiqueta ${p.vencedores.includes(uid) ? 'boa' : p.vencedores.length ? 'ruim' : ''}`}>{p.vencedores.includes(uid) ? 'Vitória' : p.vencedores.length ? 'Derrota' : 'Encerrada'}</span><div><b>{p.nome}</b><small>{MODOS[p.modo].nome}, {p.atualizadaEm?.toDate().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</small></div>
          <span className="assentos" role="img" aria-label={p.assentos.map((a) => a.nome).join(', ')}>{p.assentos.map((a) => <Rosto key={a.id} n={a.avatar} cor={HEX[a.cor]} t={36} />)}</span>
          <Link className="botao" to={`/replay/${p.id}`}>Replay</Link></li>
      ))}</ul>
      {lista.length === quantas && quantas < 50 && <button type="button" onClick={() => setQuantas(50)}>Ver mais partidas</button>}
    </>
  );
}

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

function Perfil() {
  const c = useConta();
  const ir = useNavigate();
  const de = useLocation().state?.de;
  const { perfil, pessoa, convidado } = c;
  const [f, setF] = useState({ nome: perfil?.nome || pessoa.displayName?.slice(0, 24) || '', avatar: perfil?.avatar ?? rostoLocal(), lema: perfil?.lema || '', visual: visualValido(perfil?.visual || visualLocal(), perfil?.feitos) });
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [excluir, setExcluir] = useState('');
  useEffect(() => { setMsg(''); }, [f]);
  const salvar = async (e) => {
    e.preventDefault(); setErro('');
    try { await c.salvarPerfil({ ...f, nome: f.nome.trim(), lema: f.lema.trim() }); if (de) ir(de); else setMsg('Perfil salvo.'); } catch (x) { setErro(fechada ? 'Conta suspensa ou bloqueada não troca nome, rosto nem lema.' : x.code ? 'Não foi possível salvar. O nome precisa ter de 2 a 24 letras.' : `O navio e o dado não foram salvos. ${x.message}`); }
  };
  const fechada = perfil?.situacao && perfil.situacao !== 'ativa' && !(perfil.situacaoAte < Date.now() && perfil.situacaoAte);
  const [confirmou, setConfirmou] = useState('');
  return (
    <main className="pagina perfil">
      <h1>{perfil ? 'Seu perfil' : 'Como quer ser chamado?'}</h1>
      {fechada && <Punicao perfil={perfil} />}
      {!perfil && <p>É só isso para começar. Dá para mudar quando quiser.</p>}
      <form onSubmit={salvar}>
        <Aparencia avatar={f.avatar} visual={f.visual} feitos={perfil?.feitos} mudar={(x) => setF({ ...f, ...x })} />
        <div className="campos"><label>Nome de capitão<span className="com-dado"><input required minLength={2} maxLength={24} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /><SorteiaNome de="você" mudar={(nome) => setF({ ...f, nome })} /></span></label>
        <label>Lema<input maxLength={80} value={f.lema} placeholder="Aparece no ranking" onChange={(e) => setF({ ...f, lema: e.target.value })} /></label></div>
        {erro && <p className="aviso" role="alert">{erro}</p>}{msg && <p role="status">{msg}</p>}
        {fechada && <p className="nota">Conta suspensa ou bloqueada não troca nome, rosto nem lema.</p>}
        <button type="submit" className="forte" disabled={!!fechada}>{perfil ? 'Salvar perfil' : 'Entrar no porto'}</button>
      </form>
      {perfil && (
        <>
          <h2>Seus números</h2><Numeros p={perfil} />
          <p className="fileira"><Link className="botao" to="/conquistas">Conquistas</Link><Link className="botao" to={`/capitao/${pessoa.uid}`}>Como os outros me veem</Link></p>
          <h2>Partidas terminadas</h2><Historico />
          <h2>Conta</h2>
          {convidado ? <p>Você está como convidado. Sem conta, seu nome e seus números somem depois de 30 dias sem jogar ou se você sair. <Link to="/entrar" state={{ de: '/perfil' }}>Criar conta e guardar tudo</Link></p>
            : <p>Você entrou com {pessoa.email}. Nenhum outro jogador vê esse e-mail.</p>}
          {!convidado && !pessoa.emailVerified && <p>Seu e-mail ainda não foi confirmado. Confirme para recuperar a senha sem susto. {confirmou ? <span role="status">{confirmou}</span> : <button type="button" className="limpo link" onClick={() => c.confirmarEmail().then(() => setConfirmou('Link enviado para o seu e-mail.'), (e) => setConfirmou(e.message))}>Mandar o link de novo</button>}</p>}
          <div className="fileira">
          <button type="button" onClick={() => baixarDados(c.fb, pessoa, perfil).catch(() => setErro('Não foi possível juntar seus dados agora. Tente de novo.'))}>Baixar meus dados</button>
          <button type="button" onClick={async () => { await soltarAparelho(c.fb); await c.sair(); ir('/'); }}>{convidado ? 'Sair e perder este nome' : 'Sair da conta'}</button>
          </div>
          <details><summary>Excluir minha conta</summary>
            <p>Apaga perfil, conquistas, campanha, mapas, amizades, recados e partidas da conta. O que está neste aparelho continua nele. Não tem volta. Digite EXCLUIR para confirmar.</p>
            <input aria-label="Digite EXCLUIR" value={excluir} onChange={(e) => setExcluir(e.target.value)} />
            <button type="button" className="perigo" disabled={excluir !== 'EXCLUIR'} onClick={async () => { try { await c.fb.excluirConta(); lembrar('dono', null); await c.sair(); ir('/'); } catch (e) { setErro(e.message); } }}>Excluir conta</button></details>
        </>
      )}
    </main>
  );
}

const Privacidade = () => (
  <main className="pagina"><div className="folha graduada documento">
    <h1>Privacidade</h1>
    <p>Este texto descreve o que o jogo guarda hoje. Precisa de revisão jurídica antes da abertura ao público.</p>
    <h2>O que guardamos</h2>
    <ul><li>Seu e-mail, no serviço de login (Firebase Authentication, do Google). Convidado entra sem e-mail, e tudo dele é apagado depois de 30 dias sem jogar.</li><li>Nome de capitão, rosto, lema, conquistas, visual do navio e do dado, temporadas e números de partidas. Outros jogadores veem isso.</li><li>Progresso da campanha, mapas desenhados, conquistas contra a IA e preferências de leitura e animação. Só você vê.</li><li>Seus amigos e pedidos de amizade. Só você e a outra pessoa veem.</li><li>O endereço de notificação do aparelho, se você ligar os avisos. Ninguém vê, e some quando você desliga.</li><li>Torneios de que você participa.</li><li>Partidas, lances para o replay e recados de sala, por 30 dias depois da última jogada.</li><li>Denúncias, pedidos de revisão e registros de ações da administração. Ao analisar uma denúncia, a equipe pode ler a conversa daquela mesa.</li></ul>
    <h2>Contagem de uso</h2><p>O jogo soma, por dia, quantas pessoas chegam, começam e terminam partidas, chamam alguém e voltam. São só totais: não guardamos quem foi, nem aparelho, nem endereço. Para isso o aparelho lembra a data em que você chegou, e essa data não sai dele. Dá para desligar em <Link to="/ajustes">Ajustes</Link>.</p>
    <h2>O que não fazemos</h2><p>Não mostramos seu e-mail a outros jogadores, não vendemos dados e não usamos anúncios.</p>
    <h2>Partida contra a IA</h2><p>A partida e o replay ficam só no seu aparelho. Com conta, a campanha e as conquistas contra a IA também são guardadas nela.</p>
    <h2>Seus direitos</h2><p>Na página do perfil você corrige, baixa e apaga seus dados. Nos ajustes você apaga o que ficou no aparelho.</p>
  </div></main>
);

export default function Contas({ tela }) {
  if (tela === 'entrar') return <Entrar />;
  if (tela === 'privacidade') return <Privacidade />;
  return <Exige><Perfil /></Exige>;
}
