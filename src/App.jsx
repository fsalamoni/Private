import { lazy, Suspense, ViewTransition } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { ProvedorAvisos } from './core/avisos.jsx';
import { ProvedorConta } from './core/conta.jsx';
import { AoTrocarDePagina, Barreira, Navegacao, SemConexao } from './core/navegacao.jsx';
import { Carregando } from './game/pecas.jsx';
import Apresentacao from './pages/Apresentacao.jsx';
import Inicio from './pages/Inicio.jsx';
import { Local, Nova } from './pages/Local.jsx';
import Regras from './pages/Regras.jsx';

const Online = lazy(() => import('./pages/Online.jsx'));
const Contas = lazy(() => import('./pages/Contas.jsx'));
const Porto = lazy(() => import('./pages/Porto.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));
const Ajustes = lazy(() => import('./pages/Ajustes.jsx'));
const Capitao = lazy(() => import('./pages/Capitao.jsx'));
const Ranking = lazy(() => import('./pages/Ranking.jsx'));
const Amigos = lazy(() => import('./pages/Amigos.jsx'));
const Torneios = lazy(() => import('./pages/Torneios.jsx'));
const Conquistas = lazy(() => import('./pages/Conquistas.jsx'));
const Replay = lazy(() => import('./pages/Replay.jsx'));
const Tutorial = lazy(() => import('./pages/Tutorial.jsx'));
const Imprimir = lazy(() => import('./pages/Imprimir.jsx'));
const Campanha = lazy(() => import('./pages/Campanha.jsx'));
const Editor = lazy(() => import('./pages/Editor.jsx'));

function Paginas({ children }) {
  const { pathname } = useLocation();
  // o roteador troca de página dentro de startTransition: a View Transition vem de graça, e onde não há suporte a troca é seca
  return <ViewTransition default="none" update="pagina"><div><Barreira pagina={pathname}><Suspense fallback={<main><Carregando /></main>}>{children}</Suspense></Barreira></div></ViewTransition>;
}

export default function App() {
  return (
    <ProvedorConta>
      <ProvedorAvisos>
        <a href="#conteudo" className="pular">Ir para o conteúdo</a>
        <Navegacao />
        <AoTrocarDePagina />
        <SemConexao />
        <div id="conteudo" tabIndex={-1}>
          <Paginas>
            <Routes>
              <Route path="/" element={<Inicio />} />
              <Route path="/conheca" element={<Apresentacao />} />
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
              <Route path="/perfil" element={<Porto />} />
              <Route path="/capitao/:id" element={<Capitao />} />
              <Route path="/ajustes" element={<Ajustes />} />
              <Route path="/privacidade" element={<Contas tela="privacidade" />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="*" element={<main className="pagina estreita"><h1>Rota fora do mapa</h1><p>Esta página não existe.</p><Link to="/">Voltar ao início</Link></main>} />
            </Routes>
          </Paginas>
        </div>
      </ProvedorAvisos>
    </ProvedorConta>
  );
}
