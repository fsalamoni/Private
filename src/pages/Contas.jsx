/** Entrar, perfil e privacidade. */
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { soltarAparelho } from '../core/avisos.jsx';
import { Exige, useConta } from '../core/conta.jsx';
import { QTD_ROSTOS, Rosto } from '../game/pecas.jsx';

function Entrar() {
  const c = useConta();
  const de = useLocation().state?.de || '/salas';
  const [criando, setCriando] = useState(false);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (c.pessoa) return <Navigate to={de} replace />;
  const fazer = async (f) => { setErro(''); setMsg(''); setOcupado(true); try { await f(); } catch (e) { setErro(e.message); } finally { setOcupado(false); } };
  if (!c.carregando && !c.fb) return <Exige />;
  return (
    <main className="pagina estreita">
      <h1>{criando ? 'Criar conta' : 'Entrar'}</h1>
      <p>A conta serve para salas online e ranking. Contra a IA você joga sem ela.</p>
      <button type="button" className="forte" disabled={ocupado || !c.fb} onClick={() => fazer(c.google)}>Continuar com Google</button>
      <form onSubmit={(e) => { e.preventDefault(); fazer(() => (criando ? c.criar(email, senha) : c.entrar(email, senha))); }}>
        <label>E-mail<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Senha<input type="password" required minLength={6} autoComplete={criando ? 'new-password' : 'current-password'} value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
        {erro && <p className="aviso" role="alert">{erro}</p>}{msg && <p role="status">{msg}</p>}
        <button type="submit" disabled={ocupado || !c.fb}>{criando ? 'Criar conta' : 'Entrar'}</button>
      </form>
      <p><button type="button" className="limpo link" onClick={() => setCriando(!criando)}>{criando ? 'Já tenho conta' : 'Criar conta com e-mail'}</button>{' '}
        {!criando && <button type="button" className="limpo link" onClick={() => (email ? fazer(async () => { await c.esqueci(email); setMsg('Se houver conta com esse e-mail, o link para trocar a senha chega em instantes.'); }) : setErro('Digite seu e-mail no campo acima primeiro.'))}>Esqueci a senha</button>}</p>
      <p className="nota">Ao entrar, você concorda com a <Link to="/privacidade">política de privacidade</Link>.</p>
    </main>
  );
}

function Perfil() {
  const c = useConta();
  const ir = useNavigate();
  const de = useLocation().state?.de;
  const { perfil, pessoa } = c;
  const [f, setF] = useState({ nome: perfil?.nome || pessoa.displayName?.slice(0, 24) || '', avatar: perfil?.avatar || 0, lema: perfil?.lema || '' });
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [excluir, setExcluir] = useState('');
  useEffect(() => { setMsg(''); }, [f]);
  const salvar = async (e) => {
    e.preventDefault(); setErro('');
    try { await c.salvarPerfil({ ...f, nome: f.nome.trim(), lema: f.lema.trim() }); if (de) ir(de); else setMsg('Perfil salvo.'); } catch { setErro('Não foi possível salvar. O nome precisa ter de 2 a 24 letras.'); }
  };
  const fechada = perfil?.situacao && perfil.situacao !== 'ativa' && !(perfil.situacaoAte < Date.now() && perfil.situacaoAte);
  return (
    <main className="pagina estreita">
      <h1>{perfil ? 'Seu perfil' : 'Como quer ser chamado?'}</h1>
      {fechada && <p className="aviso">Sua conta está {perfil.situacao}{perfil.situacaoAte ? ` até ${new Date(perfil.situacaoAte).toLocaleDateString('pt-BR')}` : ''}. Motivo: {perfil.situacaoMotivo}</p>}
      <form onSubmit={salvar}>
        <div className="escolhas rostinhos" role="radiogroup" aria-label="Rosto">{Array.from({ length: QTD_ROSTOS }, (_, i) => <button key={i} type="button" role="radio" aria-checked={f.avatar === i} aria-label={`Rosto ${i + 1}`} onClick={() => setF({ ...f, avatar: i })}><Rosto n={i} t={52} /></button>)}</div>
        <label>Nome de capitão<input required minLength={2} maxLength={24} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
        <label>Lema<input maxLength={80} value={f.lema} placeholder="Aparece no ranking" onChange={(e) => setF({ ...f, lema: e.target.value })} /></label>
        {erro && <p className="aviso" role="alert">{erro}</p>}{msg && <p role="status">{msg}</p>}
        <button type="submit" className="forte">Salvar perfil</button>
      </form>
      {perfil && (
        <>
          <dl className="numeros"><div><dt>Partidas</dt><dd>{perfil.partidas || 0}</dd></div><div><dt>Com outras pessoas</dt><dd>{perfil.disputadas || 0}</dd></div><div><dt>Vitórias</dt><dd>{perfil.vitorias || 0}</dd></div><div><dt>Pontos somados</dt><dd>{perfil.pontosSaque || 0}</dd></div></dl>
          <p><Link to="/conquistas">Conquistas e visual do navio</Link></p>
          <h2>Conta</h2>
          <p>Você entrou com {pessoa.email}. Só você e a equipe do jogo veem esse e-mail.</p>
          <button type="button" onClick={async () => { await soltarAparelho(c.fb); await c.sair(); ir('/'); }}>Sair da conta</button>
          <details><summary>Excluir minha conta</summary>
            <p>Apaga perfil, conquistas, amizades, recados e partidas. Não tem volta. Digite EXCLUIR para confirmar.</p>
            <input aria-label="Digite EXCLUIR" value={excluir} onChange={(e) => setExcluir(e.target.value)} />
            <button type="button" className="perigo" disabled={excluir !== 'EXCLUIR'} onClick={async () => { try { await c.fb.excluirConta(); await c.sair(); ir('/'); } catch (e) { setErro(e.message); } }}>Excluir conta</button></details>
        </>
      )}
    </main>
  );
}

const Privacidade = () => (
  <main className="pagina regras">
    <h1>Privacidade</h1>
    <p>Este texto descreve o que o jogo guarda hoje. Precisa de revisão jurídica antes da abertura ao público.</p>
    <h2>O que guardamos</h2>
    <ul><li>Seu e-mail, no serviço de login (Firebase Authentication, do Google).</li><li>Nome de capitão, rosto, lema, conquistas, visual do navio, temporadas e números de partidas. Outros jogadores veem isso.</li><li>Seus amigos e pedidos de amizade. Só você e a outra pessoa veem.</li><li>O endereço de notificação do aparelho, se você ligar os avisos. Ninguém vê, e some quando você desliga.</li><li>Torneios de que você participa.</li><li>Partidas, lances para o replay e recados de sala, por 30 dias depois da última jogada.</li><li>Denúncias e registros de ações da administração.</li></ul>
    <h2>O que não fazemos</h2><p>Não mostramos seu e-mail a outros jogadores, não vendemos dados e não usamos anúncios.</p>
    <h2>Partida contra a IA</h2><p>Fica só no seu aparelho, com o replay e as conquistas dela.</p>
    <h2>Seus direitos</h2><p>Você corrige seus dados e exclui sua conta na página do perfil.</p>
  </main>
);

export default function Contas({ tela }) {
  if (tela === 'entrar') return <Entrar />;
  if (tela === 'privacidade') return <Privacidade />;
  return <Exige><Perfil /></Exige>;
}
