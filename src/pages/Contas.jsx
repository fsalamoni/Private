/** Entrar e privacidade. */
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Exige, useConta } from '../core/conta.jsx';
import { Rosa } from '../game/pecas.jsx';
import { SorteiaNome } from '../game/Variedade.jsx';
import { Busto } from '../game/visuais.jsx';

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

const Privacidade = () => (
  <main className="pagina"><div className="folha graduada documento">
    <h1>Privacidade</h1>
    <p>Este texto descreve o que o jogo guarda hoje. Precisa de revisão jurídica antes da abertura ao público.</p>
    <h2>O que guardamos</h2>
    <ul><li>Seu e-mail, no serviço de login (Firebase Authentication, do Google). Convidado entra sem e-mail, e tudo dele é apagado depois de 30 dias sem jogar.</li><li>Nome de capitão, rosto, lema, conquistas, visual do navio e do dado, temporadas e números de partidas. Outros jogadores veem isso.</li><li>Progresso da campanha, mapas desenhados, conquistas e as últimas 50 partidas contra a IA, e preferências de leitura e animação. Só você vê.</li><li>Seus amigos e pedidos de amizade. Só você e a outra pessoa veem.</li><li>O endereço de notificação do aparelho, se você ligar os avisos. Ninguém vê, e some quando você desliga.</li><li>Torneios de que você participa.</li><li>Partidas, lances para o replay e recados de sala, por 30 dias depois da última jogada.</li><li>Denúncias, pedidos de revisão e registros de ações da administração. Ao analisar uma denúncia, a equipe pode ler a conversa daquela mesa.</li></ul>
    <h2>Contagem de uso</h2><p>O jogo soma, por dia, quantas pessoas chegam, começam e terminam partidas, chamam alguém e voltam. São só totais: não guardamos quem foi, nem aparelho, nem endereço. Para isso o aparelho lembra a data em que você chegou, e essa data não sai dele. Dá para desligar em <Link to="/ajustes">Ajustes</Link>.</p>
    <h2>O que não fazemos</h2><p>Não mostramos seu e-mail a outros jogadores, não vendemos dados e não usamos anúncios.</p>
    <h2>Partida contra a IA</h2><p>A partida e o replay ficam só no seu aparelho. Com conta, a campanha, as conquistas e o resultado das partidas contra a IA também são guardados nela.</p>
    <h2>Seus direitos</h2><p>No seu porto, na aba Conta, você corrige, baixa e apaga seus dados. Nos ajustes você apaga o que ficou no aparelho.</p>
  </div></main>
);

export default function Contas({ tela }) {
  if (tela === 'entrar') return <Entrar />;
  return <Privacidade />;
}
