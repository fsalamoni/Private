/**
 * Vídeos curtos das situações da partida (public/videos), em tela cheia por cima da mesa.
 * Nunca seguram o jogo: dá para pular com um toque, cada situação passa uma vez por partida
 * (vitória e derrota sempre) e tudo se desliga em Ajustes. Quem pede menos movimento vê só
 * o quadro final da vitória ou da derrota.
 */
import { useEffect, useRef, useState } from 'react';
import { querCalma, useAjustes } from './som.js';

// Na demonstração em arquivo único os vídeos vêm embutidos em VIDEOS; no site, de /videos.
const fonte = (nome, ext) => globalThis.VIDEOS?.[`${nome}.${ext}`] || `/videos/${nome}.${ext}`;
const TITULO = { vitoria: 'Vitória!', derrota: 'Fim de partida', abordagem: 'Abordagem!', tempestade: 'A tempestade mudou de lugar' };

/** Decide o vídeo da vez a partir do diário. Devolve `[nome, fechar]`; `nome` é null quando não há nada passando. */
export function useCinema(s, eu) {
  const { videos } = useAjustes();
  const visto = useRef(s.seq);
  const passou = useRef(new Set());
  const [nome, setNome] = useState(null);
  useEffect(() => {
    const novos = s.diario.filter((d) => d.seq > visto.current);
    visto.current = s.seq;
    if (!videos || !novos.length) return;
    const calma = querCalma();
    let qual = null;
    novos.forEach((d) => {
      if (d.tipo === 'fim') qual = !eu || s.fim?.vencedores.includes(eu) ? 'vitoria' : 'derrota';
      else if (calma || qual === 'vitoria' || qual === 'derrota') return;
      // navio contra navio, com o vencido ainda boiando: é a mesma condição da abordagem no mapa
      else if (d.tipo === 'batalha' && d.venceu && s.navios.some((n) => n.casa === d.casa && n.dono !== d.quem)) qual = 'abordagem';
      else if (d.tipo === 'tempestade') qual ??= 'tempestade';
    });
    if (!qual || passou.current.has(qual)) return;
    passou.current.add(qual);
    setNome(qual);
  }, [s, eu, videos]);
  return [nome, () => setNome(null)];
}

export default function Cinema({ nome, aoFim }) {
  const calma = querCalma();
  useEffect(() => {
    if (!calma) return undefined;
    const t = setTimeout(aoFim, 2600); // sem movimento: só o quadro final, por um instante
    return () => clearTimeout(t);
  }, [calma, aoFim]);
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') aoFim(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [aoFim]);
  return (
    <div className="cinema" role="dialog" aria-label={TITULO[nome]} onClick={aoFim}>
      {calma
        ? <img src={fonte(nome, 'webp')} alt={TITULO[nome]} />
        : <video src={fonte(nome, 'mp4')} poster={fonte(nome, 'webp')} muted playsInline autoPlay preload="auto" onEnded={() => setTimeout(aoFim, 700)} onError={aoFim} />}
      <button type="button" className="cinema-pular" onClick={aoFim}>Pular</button>
    </div>
  );
}
