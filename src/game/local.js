/** Partida no próprio aparelho: contra IA ou várias pessoas passando o celular. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { aplicar, jogador, novaPartida, quemDecide, visao } from '../engine/engine.js';
import { decidir } from '../engine/ai.js';

const CHAVE = 'mare:partida:v1';
let naMemoria = null; // sem localStorage (janela anônima, por exemplo) a partida vive só aqui
const guardar = (s) => { naMemoria = s.fim ? null : s; try { if (!s.fim) localStorage.setItem(CHAVE, JSON.stringify(s)); else localStorage.removeItem(CHAVE); } catch { /* sem armazenamento: joga sem salvar */ } };
export const partidaSalva = () => { try { return naMemoria || JSON.parse(localStorage.getItem(CHAVE)); } catch { return null; } };
export function comecar(config) { const s = novaPartida(config); guardar(s); return s; }

// A IA espera as animações da mesa terminarem (ver DURA em Mesa.jsx).
const PAUSA = { batalha: 3100, tesouro: 3700, tempestade: 1800, sorte: 1800, dado: 1100, turno: 500 };

export function useLocal(inicial, ritmo = 1) {
  const [s, setS] = useState(inicial);
  const atual = useRef(inicial);
  const lido = useRef(0);
  const humanos = inicial.jogadores.filter((j) => !j.ia).map((j) => j.id);
  const [eu, setEu] = useState(() => { const q = quemDecide(inicial); return humanos.includes(q) ? q : humanos[0]; });
  const [cortina, setCortina] = useState(humanos.length > 1);

  const por = useCallback((n) => { atual.current = n; guardar(n); setS(n); }, []);

  /** Aplica a ação. Movimentos saem casa a casa, para o navio contornar as ilhas na tela. */
  const agir = useCallback(async (quem, a) => {
    if (a.tipo !== 'mover') { por(aplicar(atual.current, quem, a)); return; }
    for (const c of a.caminho) {
      por(aplicar(atual.current, quem, { ...a, caminho: [c] }));
      await new Promise((r) => { setTimeout(r, 170 * ritmo); });
    }
  }, [por, ritmo]);

  const decide = quemDecide(s);
  const ehIA = Boolean(decide && jogador(s, decide).ia);
  useEffect(() => {
    if (!ehIA) return undefined;
    let vivo = true;
    // Só espera pelo que é novo no diário; passo de navio sai rápido.
    const novos = s.diario.filter((d) => d.seq > lido.current);
    lido.current = s.seq;
    const espera = Math.min(3700,Math.max(novos.length ? 420 : 190, ...novos.map((d) => PAUSA[d.tipo] || 420))) * ritmo;
    const t = setTimeout(async () => {
      if (!vivo) return;
      const e = atual.current;
      const id = quemDecide(e);
      if (!id || !jogador(e, id).ia) return;
      const a = decidir(visao(e, id), id);
      // Uma casa por vez: cada passo redispara este efeito.
      por(aplicar(e, id, a.tipo === 'mover' ? { ...a, caminho: a.caminho.slice(0, 1) } : a));
    }, espera);
    return () => { vivo = false; clearTimeout(t); };
  }, [s, ehIA, por, ritmo]);

  useEffect(() => {
    if (decide && humanos.includes(decide) && decide !== eu) { setEu(decide); setCortina(true); }
  }, [decide]); // eslint-disable-line react-hooks/exhaustive-deps

  return { s: visao(s, eu), eu, agir: (a) => agir(eu, a), cortina: cortina && !s.fim, abrir: () => setCortina(false) };
}
