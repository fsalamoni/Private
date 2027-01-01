import { lazy, Suspense } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { ProvedorAvisos, Sino } from './core/avisos.jsx';
import { ProvedorConta, useConta } from './core/conta.jsx';
import { Rosto } from './game/pecas.jsx';
import Inicio from './pages/Inicio.jsx';
import { Local, Nova } from './pages/Local.jsx';
import Regras from './pages/Regras.jsx';

const Online = lazy(() => import('./pages/Online.jsx'));
const Contas = lazy(() => import('./pages/Contas.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));
const Ranking = lazy(() => import('./pages/Ranking.jsx'));
const Amigos = lazy(() => import('./pages/Amigos.jsx'));
const Torneios = lazy(() => import('./pages/Torneios.jsx'));
const Conquistas = lazy(() => import('./pages/Conquistas.jsx'));
const Replay = lazy(() => import('./pages/Replay.jsx'));
const Tutorial = lazy(() => import('./pages/Tutorial.jsx'));
const Imprimir = lazy(() => import('./pages/Imprimir.jsx'));
const Campanha = lazy(() => import('./pages/Campanha.jsx'));
const Editor = lazy(() => import('./pages/Editor.jsx'));

function Topo() {
  const { perfil, pessoa, nivel, fb, config } = useConta();
  const { pathname } = useLocation();
  if (/^\/(partida|sala\/|tutorial|replay)/.test(pathname)) return null;
  return (
    <>
      {config.aviso && <p className="faixa" role="status">{config.aviso}</p>}
      <header className="topo">
        <Link to="/" className="marca">Maré de Saque</Link>
        <nav aria-label="Principal">
          <NavLink to="/nova">Jogar</NavLink>
          <NavLink to="/campanha">Campanha</NavLink>
          <NavLink to="/salas">Salas</NavLink>
          <NavLink to="/ranking">Ranking</NavLink>
          <NavLink to="/torneios">Torneios</NavLink>
          <NavLink to="/amigos">Amigos</NavLink>
          <NavLink to="/conquistas">Conquistas</NavLink>
          <NavLink to="/regras">Regras</NavLink>
          <NavLink to="/imprimir">Tabuleiro</NavLink>
          {nivel && <NavLink to="/admin">Painel</NavLink>}
        </nav>
        <Sino />
        {pessoa ? <Link to="/perfil" className="eu" aria-label="Seu perfil"><Rosto n={perfil?.avatar} t={34} /></Link>
          : fb && <Link to="/entrar" className="botao">Entrar</Link>}
      </header>
    </>
  );
}

export default function App() {
  return (
    <ProvedorConta>
      <ProvedorAvisos>
        <a href="#conteudo" className="pular">Ir para o conteúdo</a>
        <Topo />
        <div id="conteudo" tabIndex={-1}>
          <Suspense fallback={<main className="pagina"><p>Içando as velas…</p></main>}>
            <Routes>
              <Route path="/" element={<Inicio />} />
              <Route path="/nova" element={<Nova />} />
              <Route path="/partida" element={<Local />} />
              <Route path="/campanha" element={<Campanha />} />
              <Route path="/editor" element={<Editor />} />
              <Route path="/regras" element={<Regras />} />
              <Route path="/imprimir" element={<Imprimir />} />
              <Route path="/salas" element={<Online />} />
              <Route path="/sala/:id" element={<Online />} />
              <Route path="/ranking" element={<Ranking />} />
              <Route path="/amigos" element={<Amigos />} />
              <Route path="/torneios" element={<Torneios />} />
              <Route path="/torneio/:id" element={<Torneios />} />
              <Route path="/conquistas" element={<Conquistas />} />
              <Route path="/tutorial" element={<Tutorial />} />
              <Route path="/replay" element={<Replay />} />
              <Route path="/replay/:id" element={<Replay />} />
              <Route path="/entrar" element={<Contas tela="entrar" />} />
              <Route path="/perfil" element={<Contas tela="perfil" />} />
              <Route path="/privacidade" element={<Contas tela="privacidade" />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="*" element={<main className="pagina estreita"><h1>Rota fora do mapa</h1><p>Esta página não existe.</p><Link to="/">Voltar ao início</Link></main>} />
            </Routes>
          </Suspense>
        </div>
      </ProvedorAvisos>
    </ProvedorConta>
  );
}
