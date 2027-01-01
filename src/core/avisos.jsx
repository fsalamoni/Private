/** Sino do topo e aviso "sua vez" em qualquer tela. Com o aparelho ligado, chega até com o jogo fechado. */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Janela } from '../game/pecas.jsx';
import { lembrado } from './aparelho.js';
import { useConta } from './conta.jsx';
import { tituloDe } from './titulos.js';

const Ctx = createContext({ vezes: [], avisos: [] });
export const useAvisos = () => useContext(Ctx);

export function ProvedorAvisos({ children }) {
  const { fb, uid, perfil } = useConta();
  const { pathname } = useLocation();
  const [vezes, setVezes] = useState([]);   // mesas esperando a minha jogada
  const [avisos, setAvisos] = useState([]);
  const [toque, setToque] = useState(null); // faixa que aparece por alguns segundos
  const visto = useRef(null);
  const chegou = useRef(0); // 1 = partidas respondeu, 2 = avisos respondeu
  const aqui = useRef(pathname);
  aqui.current = pathname;
  const pronto = Boolean(fb && uid && perfil);

  useEffect(() => {
    if (!pronto) { setVezes([]); setAvisos([]); return undefined; }
    visto.current = null;
    chegou.current = 0;
    const { collection, limit, onSnapshot, query, where } = fb.F;
    const a = onSnapshot(query(collection(fb.db, 'partidas'), where('membros', 'array-contains', uid), where('status', '==', 'jogando'), limit(20)), (s) => {
      chegou.current |= 1;
      setVezes(s.docs.filter((d) => d.data().vez === uid).map((d) => ({ id: `vez-${d.id}`, url: `/sala/${d.id}`, texto: `Sua vez em "${d.data().nome}".` })));
    }, () => { chegou.current |= 1; setVezes((v) => [...v]); });
    const b = onSnapshot(query(collection(fb.db, 'avisos'), where('para', '==', uid), limit(30)), (s) => {
      chegou.current |= 2;
      setAvisos(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => (y.em?.toMillis() || Infinity) - (x.em?.toMillis() || Infinity)));
    }, () => { chegou.current |= 2; setAvisos((v) => [...v]); });
    return () => { a(); b(); };
  }, [fb, uid, pronto]);

  // Chama atenção só para o que é novo desde que a página abriu, e não para a mesa que já está na tela.
  useEffect(() => {
    if (chegou.current !== 3) return; // a base só vale depois da primeira resposta das duas escutas
    const todos = [...vezes, ...avisos];
    const antes = visto.current;
    visto.current = new Set(todos.map((x) => x.id));
    if (!antes) return;
    const novo = todos.find((x) => !antes.has(x.id));
    if (!novo) return;
    const fundo = document.visibilityState === 'hidden';
    if (fundo || novo.url !== aqui.current) setToque(novo);
    navigator.vibrate?.(fundo ? [120, 60, 120] : 60);
    if (fundo && !lembrado('push') && window.Notification?.permission === 'granted') {
      navigator.serviceWorker?.getRegistration().then((r) => r?.showNotification('Maré de Saque', { body: novo.texto, tag: novo.id, icon: '/icone.svg', data: { url: novo.url } }));
    }
  }, [vezes, avisos]);
  useEffect(() => { if (!toque) return undefined; const t = setTimeout(() => setToque(null), 9000); return () => clearTimeout(t); }, [toque]);

  useEffect(() => { document.title = vezes.length ? `(${vezes.length}) Sua vez, capitão` : tituloDe(pathname); }, [vezes.length, pathname]);

  // Abriu a sala do convite ou do lembrete: o aviso já cumpriu o papel.
  useEffect(() => {
    for (const a of avisos) if (a.url === pathname && ['convite', 'sala', 'revanche'].includes(a.tipo)) fb.F.deleteDoc(fb.F.doc(fb.db, 'avisos', a.id)).catch(() => {});
  }, [avisos, pathname, fb]);

  // Quem já está na tela de que o aviso fala não precisa mais dele.
  useEffect(() => {
    const ler = () => {
      if (document.visibilityState === 'hidden') return;
      avisos.filter((a) => a.url === pathname && !['equipe', 'denuncia'].includes(a.tipo)).forEach((a) => fb.F.deleteDoc(fb.F.doc(fb.db, 'avisos', a.id)).catch(() => {}));
    };
    ler();
    document.addEventListener('visibilitychange', ler);
    return () => document.removeEventListener('visibilitychange', ler);
  }, [fb, avisos, pathname]);

  const valor = useMemo(() => ({ vezes, avisos }), [vezes, avisos]);
  return (
    <Ctx.Provider value={valor}>
      {children}
      {toque && toque.url !== pathname && [...vezes, ...avisos].some((x) => x.id === toque.id) && (
        <div className="toque-aviso" role="status"><span>{toque.texto}</span><Link className="botao forte" to={toque.url} onClick={() => setToque(null)}>Ir</Link><button type="button" className="mini" aria-label="Fechar aviso" onClick={() => setToque(null)}>×</button></div>
      )}
    </Ctx.Provider>
  );
}

export function NoAparelho() {
  const { fb } = useConta();
  const [ligado, setLigado] = useState(() => Boolean(lembrado('push')));
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const mudar = async () => {
    setErro(''); setOcupado(true);
    try {
      if (ligado) await fb.desligarAvisos(); else await fb.ligarAvisos();
      setLigado(!ligado);
    } catch (e) { setErro(e.message); } finally { setOcupado(false); }
  };
  return (
    <>
      <label className="marcar"><input type="checkbox" checked={ligado} disabled={ocupado} onChange={mudar} /> Avisar neste aparelho quando for a minha vez</label>
      {erro && <p className="aviso" role="alert">{erro}</p>}
    </>
  );
}

export function Sino() {
  const { fb, perfil } = useConta();
  const { vezes, avisos } = useContext(Ctx);
  const [aberto, setAberto] = useState(false);
  if (!perfil) return null;
  const n = vezes.length + avisos.length;
  const apagar = (a) => fb.F.deleteDoc(fb.F.doc(fb.db, 'avisos', a.id)).catch(() => {});
  return (
    <>
      <button type="button" className="sino" aria-label={n ? `Avisos: ${n}` : 'Avisos'} onClick={() => setAberto(true)}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a2 2 0 0 1 2 2c3 .8 5 3.500 5 7v4l2 3H3l2-3v-4c0-3.500 2-6.200 5-7a2 2 0 0 1 2-2zM9.500 19.500h5a2.500 2.500 0 0 1-5 0z" fill="currentColor" /></svg>
        {n > 0 && <b>{n}</b>}
      </button>
      {aberto && (
        <Janela titulo="Avisos" fechar={() => setAberto(false)}>
          <NoAparelho />
          {!n && <p>Nada novo no horizonte.</p>}
          <ul className="salas avisos">
            {vezes.map((v) => <li key={v.id}><div><b>{v.texto}</b></div><Link className="botao forte" to={v.url} onClick={() => setAberto(false)}>Jogar</Link></li>)}
            {avisos.map((a) => <li key={a.id}><div>{a.texto}</div><Link className="botao" to={a.url} onClick={() => { apagar(a); setAberto(false); }}>Abrir</Link><button type="button" className="mini" aria-label="Apagar aviso" onClick={() => apagar(a)}>×</button></li>)}
          </ul>
        </Janela>
      )}
    </>
  );
}

/** Ao sair da conta, este aparelho para de receber avisos dela. */
export const soltarAparelho = async (fb) => { if (lembrado('push')) await fb.desligarAvisos().catch(() => {}); };
