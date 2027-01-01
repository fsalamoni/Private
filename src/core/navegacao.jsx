/** Topo, barra de baixo do celular, menu "Mais" e o que toda troca de página precisa fazer. */
import { Component, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigationType } from 'react-router-dom';
import { Janela, Rosto } from '../game/pecas.jsx';
import { Sino } from './avisos.jsx';
import { useConta } from './conta.jsx';

const Traco = ({ d }) => <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const ICONES = {
  inicio: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  jogar: 'M3 15h18q-2 5-6 5H9q-4 0-6-5zM12 15V3q7 4 0 9',
  salas: 'M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5',
  amigos: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.800 2.900-6 6.500-6s6.500 2.200 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.200M18 14.500c2.200.8 3.500 2.700 3.500 5.500',
  mais: 'M4 7h16M4 12h16M4 17h16',
};

const PRINCIPAIS = [['/nova', 'Jogar'], ['/campanha', 'Campanha'], ['/salas', 'Salas'], ['/torneios', 'Torneios'], ['/ranking', 'Ranking'], ['/amigos', 'Amigos']];
const GRUPOS = {
  Jogar: [['/nova', 'Partida no aparelho', 'Contra a IA ou em turma'], ['/campanha', 'Campanha', 'Oito capítulos contra a IA'], ['/salas', 'Salas online', 'Com amigos ou desconhecidos'], ['/torneios', 'Torneios', 'Mata-mata de 3 a 32 capitães']],
  Aprender: [['/tutorial', 'Tutorial', 'Uma partida guiada, lição por lição'], ['/regras', 'Regras', 'O manual completo'], ['/imprimir', 'Tabuleiro', 'Imprima e jogue na mesa']],
  'Seu capitão': [['/perfil', 'Perfil', 'Nome, números e partidas'], ['/conquistas', 'Conquistas', 'Velas e bandeiras do navio'], ['/ranking', 'Ranking', 'A temporada do mês'], ['/amigos', 'Amigos', 'Quem joga com você']],
  'Do seu jeito': [['/editor', 'Criar mapa', 'Desenhe seu próprio mar'], ['/ajustes', 'Ajustes', 'Som, letra, cores e avisos']],
};

function Mais({ fechar }) {
  const { nivel } = useConta();
  return (
    <Janela titulo="Todas as páginas" fechar={fechar} className="larga">
      <nav className="tudo" aria-label="Todas as páginas">
        {nivel && <section><h3>Equipe</h3><ul><li><Link to="/admin" onClick={fechar}>Painel</Link><small>Denúncias, pessoas e configurações</small></li></ul></section>}
        {Object.entries(GRUPOS).map(([g, itens]) => (
          <section key={g}><h3>{g}</h3><ul>{itens.map(([to, nome, texto]) => <li key={to}><Link to={to} onClick={fechar}>{nome}</Link><small>{texto}</small></li>)}</ul></section>
        ))}
      </nav>
    </Janela>
  );
}

/** Telas de mesa ocupam tudo: sem topo nem barra. */
export const telaCheia = (p) => /^\/(partida|sala\/|tutorial|replay)/.test(p);

export function Navegacao() {
  const { perfil, pessoa, nivel, fb, config } = useConta();
  const { pathname } = useLocation();
  const [mais, setMais] = useState(false);
  if (telaCheia(pathname)) return null;
  const suspensa = perfil?.situacao && perfil.situacao !== 'ativa' && !(perfil.situacaoAte && perfil.situacaoAte < Date.now());
  return (
    <>
      {config.aviso && <p className="faixa" role="status">{config.aviso}</p>}
      {suspensa && pathname !== '/perfil' && <p className="faixa grave">Sua conta está {perfil.situacao} e não joga online. <Link to="/perfil">Ver o motivo</Link></p>}
      <header className="topo">
        <Link to="/" className="marca">Maré de Saque</Link>
        <nav aria-label="Principal" className="so-largo">
          {PRINCIPAIS.map(([to, nome]) => <NavLink key={to} to={to}>{nome}</NavLink>)}
          {nivel && <NavLink to="/admin">Painel</NavLink>}
          <button type="button" className="limpo" aria-haspopup="dialog" onClick={() => setMais(true)}>Mais</button>
        </nav>
        <Sino />
        {pessoa ? <Link to="/perfil" className="eu" aria-label="Seu perfil"><Rosto n={perfil?.avatar} t={36} /></Link>
          : fb && <Link to="/entrar" className="botao">Entrar</Link>}
      </header>
      <nav aria-label="Atalhos" className="barra-baixo">
        <NavLink to="/" end><Traco d={ICONES.inicio} />Início</NavLink>
        <NavLink to="/nova"><Traco d={ICONES.jogar} />Jogar</NavLink>
        <NavLink to="/salas"><Traco d={ICONES.salas} />Salas</NavLink>
        <NavLink to="/amigos"><Traco d={ICONES.amigos} />Amigos</NavLink>
        <button type="button" className="limpo" aria-haspopup="dialog" onClick={() => setMais(true)}><Traco d={ICONES.mais} />Mais</button>
      </nav>
      {mais && <Mais fechar={() => setMais(false)} />}
    </>
  );
}

const TITULOS = {
  nova: 'Montar partida', campanha: 'Campanha', editor: 'Criar mapa', partida: 'Partida', tutorial: 'Tutorial', regras: 'Regras', imprimir: 'Tabuleiro para imprimir',
  salas: 'Salas', sala: 'Sala', torneios: 'Torneios', torneio: 'Torneio', ranking: 'Ranking', amigos: 'Amigos', conquistas: 'Conquistas', replay: 'Replay',
  entrar: 'Entrar', perfil: 'Seu perfil', capitao: 'Capitão', privacidade: 'Privacidade', ajustes: 'Ajustes', admin: 'Painel',
};
export const tituloDe = (pathname) => { const t = TITULOS[pathname.split('/')[1]]; return t ? `${t} | Maré de Saque` : 'Maré de Saque'; };

/** Ao trocar de página: sobe a tela e leva o foco ao conteúdo, para o leitor de tela não ficar no menu antigo. */
export function AoTrocarDePagina() {
  const { pathname } = useLocation();
  const volta = useNavigationType() === 'POP';
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    if (!volta) window.scrollTo(0, 0);
    document.getElementById('conteudo')?.focus({ preventScroll: true });
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Faixa enquanto o aparelho está sem internet. Partida local não precisa dela. */
export function SemConexao() {
  const { pathname } = useLocation();
  const [fora, setFora] = useState(() => navigator.onLine === false);
  useEffect(() => {
    const f = () => setFora(navigator.onLine === false);
    window.addEventListener('online', f); window.addEventListener('offline', f);
    return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
  }, []);
  if (!fora || !/^\/(salas?|torneios?|amigos|ranking|perfil|capitao|admin|entrar)\b/.test(pathname)) return null;
  return <p className="sem-conexao" role="status">Sem internet. A tela volta a atualizar sozinha quando a conexão voltar.</p>;
}

/** Erro de tela não deixa a pessoa no escuro. Depois de uma atualização, recarregar costuma bastar. */
export class Barreira extends Component {
  state = { erro: null };

  static getDerivedStateFromError(erro) { return { erro }; }

  componentDidCatch(erro) { console.error(erro); }

  componentDidUpdate(antes) { if (antes.pagina !== this.props.pagina && this.state.erro) this.setState({ erro: null }); }

  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <main className="pagina estreita"><h1>Esta tela encalhou</h1>
        <p>Algo deu errado ao abrir a página. Recarregue para tentar de novo. Partidas salvas continuam guardadas.</p>
        <div className="botoes"><button type="button" className="forte" onClick={() => window.location.reload()}>Recarregar</button><Link className="botao" to="/">Voltar ao início</Link></div></main>
    );
  }
}
