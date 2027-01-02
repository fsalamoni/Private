/** Zoom do mapa visto de cima: pinça com dois dedos, sem redesenhar o mapa enquanto os dedos andam. */
import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

export const MAIOR = 5; // no celular em pé, uma casa do mapa passa de 2 cm
/** Passos do botão Ampliar: o mapa todo, perto e bem perto. */
export const proximo = (z) => (z < 2 ? 2.2 : z < 3.9 ? 4 : 1);

/** `palco` rola e o primeiro filho dele é o mapa. Durante a pinça só o `transform` muda; no fim o tamanho de verdade assume, com o mesmo ponto sob os dedos. */
export function useLupa(palco, zoom, setZoom) {
  const atual = useRef(zoom);
  atual.current = zoom;
  useEffect(() => {
    const el = palco.current;
    const folha = el.firstElementChild;
    let g = null;
    const ler = ([a, b]) => ({ d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });
    const comeca = (e) => {
      if (e.touches.length !== 2 || el.querySelector('.tabuleiro-caixa.livre')) return;
      const r = folha.getBoundingClientRect();
      const p = ler(e.touches);
      g = { ...p, z: atual.current, k: 1, fx: (p.x - r.left) / r.width, fy: (p.y - r.top) / r.height, fim: p };
      folha.style.transformOrigin = `${g.fx * 100}% ${g.fy * 100}%`;
    };
    const anda = (e) => {
      if (!g || e.touches.length !== 2) return;
      e.preventDefault();
      g.fim = ler(e.touches);
      g.k = Math.min(MAIOR / g.z, Math.max(1 / g.z, g.fim.d / g.d));
      folha.style.transform = `translate(${g.fim.x - g.x}px, ${g.fim.y - g.y}px) scale(${g.k})`;
    };
    const acaba = (e) => {
      if (!g || e.touches.length > 1) return;
      const { z, k, fx, fy, fim } = g;
      g = null;
      folha.style.transform = '';
      flushSync(() => setZoom(z * k));
      const r = folha.getBoundingClientRect();
      el.scrollLeft += r.left + fx * r.width - fim.x;
      el.scrollTop += r.top + fy * r.height - fim.y;
    };
    el.addEventListener('touchstart', comeca, { passive: true });
    el.addEventListener('touchmove', anda, { passive: false });
    el.addEventListener('touchend', acaba);
    el.addEventListener('touchcancel', acaba);
    return () => { el.removeEventListener('touchstart', comeca); el.removeEventListener('touchmove', anda); el.removeEventListener('touchend', acaba); el.removeEventListener('touchcancel', acaba); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
