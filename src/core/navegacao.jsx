/** Topo, barra de baixo do celular, menu "Mais" e o que toda troca de página precisa fazer. */
import { Component, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigationType } from 'react-router-dom';
import { Janela, Rosa, Rosto, Traco } from '../game/pecas.jsx';
import { rostoLocal } from './aparelho.js';
import { Sino } from './avisos.jsx';
import { useConta } from './conta.jsx';
import './instalar.js';

const PRINCIPAIS = [['/nova', 'Jogar', 'navio'], ['/campanha', 'Campanha', 'rota'], ['/salas', 'Salas', 'bandeira'], ['/torneios', 'Torneios', 'sabres'], ['/ranking', 'Ranking', 'coroa'], ['/amigos', 'Amigos', 'tripulacao']];
const GRUPOS = {
  Jogar: [['/nova', 'Partida no aparelho', 'Contra a IA ou em turma', 'navio'], ['/campanha', 'Campanha', 'Oito capítulos contra a IA', 'rota'], ['/salas', 'Salas online', 'Com amigos ou desconhecidos', 'bandeira'], ['/torneios', 'Torneios', 'Mata-mata de 3 a 32 capitães', 'sabres']],
  'Seu capitão': [['/conquistas?visual=1', 'Seu visual', 'Capitão, navio e dado', 'navio'], ['/perfil', 'Meu porto', 'Partidas, números e conta', 'chapeu'], ['/conquistas', 'Conquistas', 'Lacres, velas e bandeiras', 'medalha'], ['/ranking', 'Ranking', 'A temporada do mês', 'coroa'], ['/amigos', 'Amigos', 'Quem joga com você', 'tripulacao']],
  Aprender: [['/tutorial', 'Tutorial', 'Uma partida guiada, lição por lição', 'luneta'], ['/regras', 'Regras', 'O manual completo', 'livro'], ['/imprimir', 'Tabuleiro', 'Imprima e jogue na mesa', 'dado']],
  'Do seu jeito': [['/editor', 'Criar mapa', 'Desenhe seu próprio mar', 'pena'], ['/ajustes', 'Ajustes', 'Som, letra, cores e avisos', 'bussola']],
};

function Mais({ fechar }) {
  const { nivel } = useConta();
  return (
    <Janela titulo="Todas as páginas" fechar={fechar} className="larga">
      <nav className="destinos" aria-label="Todas as páginas">
        {Object.entries({ ...(nivel && { Equipe: [['/admin', 'Painel', 'Denúncias, pessoas e configurações', 'chave']] }), ...GRUPOS }).map(([g, itens]) => (
          <section key={g}><h3>{g}</h3><ul>{itens.map(([to, nome, texto, icone]) => <li key={to}><NavLink to={to} onClick={fechar}><Traco nome={icone} /><span>{nome}</span><small>{texto}</small></NavLink></li>)}</ul></section>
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
      {suspensa && pathname !== '/perfil' && <p className="faixa grave">Sua conta está {perfil.situacao} e não joga online. <Link to="/perfil?aba=conta">Ver o motivo</Link></p>}
      <header className="topo">
        <Link to="/" className="marca"><Rosa t={34} fundo="var(--fundo)" />Maré de Saque</Link>
        <nav aria-label="Principal" className="so-largo">
          {PRINCIPAIS.map(([to, nome, icone]) => <NavLink key={to} to={to}><Traco nome={icone} />{nome}</NavLink>)}
          {nivel && <NavLink to="/admin"><Traco nome="chave" />Painel</NavLink>}
          <button type="button" className="limpo" aria-haspopup="dialog" onClick={() => setMais(true)}><Traco nome="mapa" />Mais</button>
        </nav>
        <Sino />
        {!pessoa && fb && <Link to="/entrar" className="botao">Entrar</Link>}
        <Link to="/perfil" className="eu" aria-label="Meu porto"><Rosto n={perfil?.avatar ?? rostoLocal()} t={36} /></Link>
      </header>
      <nav aria-label="Atalhos" className="barra-baixo">
        <NavLink to="/" end><Traco nome="leme" />Início</NavLink>
        <NavLink to="/nova"><Traco nome="navio" />Jogar</NavLink>
        <NavLink to="/salas"><Traco nome="bandeira" />Salas</NavLink>
        <NavLink to="/amigos"><Traco nome="tripulacao" />Amigos</NavLink>
        <button type="button" className="limpo" aria-haspopup="dialog" onClick={() => setMais(true)}><Traco nome="mapa" />Mais</button>
      </nav>
      {mais && <Mais fechar={() => setMais(false)} />}
    </>
  );
}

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
