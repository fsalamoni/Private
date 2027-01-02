/**
 * Vídeos curtos das situações da partida (public/videos), em tela cheia por cima da mesa.
 * Nunca seguram o jogo: dá para pular com um toque, cada situação passa uma vez por partida e por navio
 * (vitória e derrota sempre) e tudo se desliga em Ajustes. Quem pede menos movimento vê só
 * o quadro final da vitória ou da derrota.
 */
import { useEffect, useRef, useState } from 'react';
import { querCalma, semCena, useAjustes } from './som.js';
import { fonte, tituloDe, videosDe } from './videos.js';

/** Decide o vídeo da vez a partir do diário. Devolve `[nome, fechar]`; `nome` é null quando não há nada passando. */
export function useCinema(s, eu) {
  const { videos, tresD } = useAjustes();
  const visto = useRef(s.seq);
  const passou = useRef(new Set());
  const [nome, setNome] = useState(null);
  useEffect(() => {
    const novos = s.diario.filter((d) => d.seq > visto.current);
    visto.current = s.seq;
    if (!videos || !novos.length) return;
    const final = novos.some((d) => d.tipo === 'fim');
    if (querCalma() && !final) return;
    const qual = videosDe(novos, s, eu, tresD && !semCena()).find((v) => final || !passou.current.has(v));
    if (!qual) return;
    passou.current.add(qual);
    setNome(qual);
  }, [s, eu, videos, tresD]);
  return [nome, () => setNome(null)];
}

export default function Cinema({ nome, aoFim }) {
  const calma = querCalma();
  const [arquivo, setArquivo] = useState(nome);
  const semVideo = () => { const geral = nome.split('_')[0]; if (arquivo === geral) aoFim(); else setArquivo(geral); }; // falta o vídeo deste navio: passa o geral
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
    <div className="cinema" role="dialog" aria-label={tituloDe(nome)} onClick={aoFim}>
      <strong aria-hidden="true">{tituloDe(nome)}</strong>
      {calma
        ? <img src={fonte(nome, 'webp')} alt={tituloDe(nome)} />
        : <video src={fonte(arquivo, 'mp4')} poster={fonte(arquivo, 'webp')} muted playsInline autoPlay preload="auto" onEnded={() => setTimeout(aoFim, 700)} onError={semVideo} />}
      <button type="button" className="cinema-pular" onClick={aoFim}>Pular</button>
    </div>
  );
}
