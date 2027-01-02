/** Conta e perfil. O perfil (perfis/{uid}) é público e não guarda e-mail. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Carregando } from '../game/pecas.jsx';
import { Vazio } from '../game/visuais.jsx';
import { lerRegras } from '../engine/regras.js';
import { guardarVisual, lembrar } from './aparelho.js';
import { conectar } from './firebase.js';
import { ligarGuardado } from './guardado.js';
import { tituloDe } from './titulos.js';

const Ctx = createContext(null);
export const useConta = () => useContext(Ctx);

const MENSAGENS = {
  'auth/invalid-credential': 'E-mail ou senha não conferem.',
  'auth/email-already-in-use': 'Esse e-mail já tem conta. Use "Entrar".',
  'auth/weak-password': 'A senha precisa de pelo menos 6 caracteres.',
  'auth/invalid-email': 'Confira o e-mail digitado.',
  'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  'auth/network-request-failed': 'Sem conexão. Confira a internet.',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere e tente de novo.',
  'auth/requires-recent-login': 'Por segurança, saia, entre de novo e repita.',
};
const traduzir = (e) => new Error(MENSAGENS[e.code] || 'Não deu certo. Tente de novo em instantes.');

export function ProvedorConta({ children }) {
  const [fb, setFb] = useState(undefined);      // undefined = carregando, null = sem servidor
  const [pessoa, setPessoa] = useState(undefined);
  const [perfil, setPerfil] = useState(undefined);
  const [nivel, setNivel] = useState(undefined); // undefined = ainda perguntando | null | 'admin' | 'master'
  const [config, setConfig] = useState({});

  useEffect(() => {
    let soltar = () => {};
    conectar().then((c) => {
      setFb(c);
      if (!c) { setPessoa(null); return; }
      const a = c.A.onAuthStateChanged(c.auth, setPessoa);
      const b = c.F.onSnapshot(c.F.doc(c.db, 'config', 'global'), (d) => {
        const x = d.data() || {};
        // Regra que esta versão do jogo não conhece: joga com as do manual até a página atualizar.
        try { x.regras = x.regras ? lerRegras(x.regras) : null; } catch { x.regras = null; }
        lembrar('regras', x.regras); // a partida no aparelho usa as mesmas, também sem internet
        setConfig(x);
      }, () => {});
      soltar = () => { a(); b(); };
    });
    return () => soltar();
  }, []);

  useEffect(() => {
    setNivel(fb && pessoa ? undefined : null);
    if (!fb || !pessoa) { setPerfil(pessoa === null ? null : undefined); return undefined; }
    setPerfil(undefined);
    fb.admin({ op: 'quemSou' }).then((r) => setNivel(r.nivel ?? null)).catch(() => setNivel(null));
    return fb.F.onSnapshot(fb.F.doc(fb.db, 'perfis', pessoa.uid), (d) => setPerfil(d.data() || null), () => setPerfil(null));
  }, [fb, pessoa]);

  const temPerfil = Boolean(perfil);
  useEffect(() => (fb && pessoa && temPerfil ? ligarGuardado(fb, pessoa.uid) : undefined), [fb, pessoa, temPerfil]);

  const com = useCallback((f) => async (...a) => { try { return await f(...a); } catch (e) { throw e.code?.startsWith('auth/') ? traduzir(e) : e; } }, []);
  const valor = useMemo(() => ({
    fb, pessoa, perfil, nivel, config, uid: pessoa?.uid, carregando: fb === undefined || pessoa === undefined,
    google: com(() => fb.A.signInWithPopup(fb.auth, new fb.A.GoogleAuthProvider())),
    entrar: com((email, senha) => fb.A.signInWithEmailAndPassword(fb.auth, email, senha)),
    criar: com(async (email, senha) => { const r = await fb.A.createUserWithEmailAndPassword(fb.auth, email, senha); await fb.A.sendEmailVerification(r.user); }),
    esqueci: com((email) => fb.A.sendPasswordResetEmail(fb.auth, email)),
    confirmarEmail: com(() => fb.A.sendEmailVerification(fb.auth.currentUser)),
    sair: com(() => fb.A.signOut(fb.auth)),
    /** Com `visual`, o navio e o dado vão junto: esses só o servidor grava, porque vela e bandeira dependem das conquistas. */
    salvarPerfil: async ({ nome, avatar, lema, visual }) => {
      const ref = fb.F.doc(fb.db, 'perfis', pessoa.uid);
      const dados = { nome, nomeBusca: nome.toLowerCase(), avatar, lema };
      if (perfil) await fb.F.updateDoc(ref, dados);
      else await fb.F.setDoc(ref, { ...dados, criadoEm: fb.F.serverTimestamp() });
      if (!visual) return;
      if (JSON.stringify(visual) !== JSON.stringify(perfil?.visual)) await fb.partida({ op: 'visual', ...visual });
      guardarVisual({ avatar, visual });
    },
  }), [fb, pessoa, perfil, nivel, config, com]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

/** Protege telas online: servidor ligado, conta e perfil completos. */
export function Exige({ children, admin }) {
  const { fb, pessoa, perfil, nivel, carregando } = useConta();
  const local = useLocation();
  if (carregando) return <main><Carregando>Abrindo o porto…</Carregando></main>;
  if (!fb) {
    return (
      <main className="pagina estreita"><h1>{tituloDe(local.pathname).split(' |')[0]}</h1>
        <Vazio figura={6} como="h2" titulo="O farol online está apagado"><p>Esta cópia do jogo não está conectada ao servidor. Você pode jogar contra a IA ou em turma no mesmo aparelho.</p>
          <Link className="botao forte" to="/nova">Jogar agora</Link></Vazio></main>
    );
  }
  if (!pessoa) return <Navigate to="/entrar" state={{ de: local.pathname + local.search }} replace />;
  if (perfil === undefined) return <main><Carregando>Buscando seu perfil…</Carregando></main>;
  if (!perfil && local.pathname !== '/perfil') return <Navigate to="/perfil" state={{ de: local.pathname + local.search }} replace />;
  if (admin && nivel === undefined) return <main><Carregando>Abrindo o porto…</Carregando></main>;
  if (admin && !nivel) return <main className="pagina estreita"><Vazio figura={12} como="h1" titulo="Área restrita"><p>Só administradores entram aqui.</p><Link className="botao" to="/">Voltar ao início</Link></Vazio></main>;
  return children;
}
