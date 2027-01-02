/** Amizades da pessoa, com o perfil atual de cada um. */
import { useEffect, useRef, useState } from 'react';
import { useConta } from './conta.jsx';
import { chamou } from './medir.js';

/** null enquanto carrega; depois [{ uid, estado, de, perfil }]. */
export function useAmigos() {
  const { fb, uid } = useConta();
  const [lista, setLista] = useState(null);
  const perfis = useRef(new Map()); // busca cada perfil uma vez só
  useEffect(() => {
    if (!fb || !uid) return undefined;
    const { collection, doc, getDoc, onSnapshot, query, where } = fb.F;
    let vivo = true;
    const soltar = onSnapshot(query(collection(fb.db, 'amizades'), where('pessoas', 'array-contains', uid)), async (s) => {
      const pares = s.docs.map((d) => { const a = d.data(); return { uid: a.pessoas.find((p) => p !== uid), estado: a.estado, de: a.de }; });
      await Promise.all(pares.filter((a) => !perfis.current.has(a.uid)).map(async (a) => {
        const p = await getDoc(doc(fb.db, 'perfis', a.uid)).catch(() => null);
        if (p?.exists()) perfis.current.set(a.uid, p.data());
      }));
      if (vivo) setLista(pares.map((a) => ({ ...a, perfil: perfis.current.get(a.uid) })).filter((a) => a.perfil).sort((a, b) => a.perfil.nome.localeCompare(b.perfil.nome)));
    }, () => vivo && setLista([]));
    return () => { vivo = false; soltar(); };
  }, [fb, uid]);
  return lista;
}

/** Executa uma chamada ao servidor guardando "ocupado" e o erro. */
export function useAcao() {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const fazer = async (f) => {
    setOcupado(true); setErro('');
    try { return await f(); } catch (e) { setErro(e.message); return null; } finally { setOcupado(false); }
  };
  return { ocupado, erro, fazer };
}

/** Compartilha pelo celular ou copia. Devolve true se copiou. */
export async function compartilhar(text, url) {
  try {
    if (navigator.share) { await navigator.share({ title: 'Maré de Saque', text, url }); chamou(); return false; }
    await navigator.clipboard.writeText(`${text} ${url}`);
    chamou();
    return true;
  } catch { return false; /* a pessoa fechou o compartilhamento */ }
}
