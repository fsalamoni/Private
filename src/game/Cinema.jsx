/**
 * Vídeos curtos das situações da partida (public/videos), em tela cheia por cima da mesa.
 * Nunca seguram o jogo: dá para pular com um toque, cada situação passa uma vez por partida e por navio
 * (vitória e derrota sempre), nunca dois seguidos, e tudo se desliga em Ajustes. Quem pede menos movimento vê só
 * o quadro final da vitória ou da derrota.
 */
import { useEffect, useRef, useState } from 'react';
import { querCalma, semCena, useAjustes } from './som.js';
import { DEPOIS_DA_CENA, escolher, fonte, tituloDe, videosDe } from './videos.js';

/** Decide o vídeo da vez a partir do diário. Devolve `[nome, fechar, vem]`; `nome` é null quando não há nada passando e `vem` diz que um vídeo espera a cena do mapa acabar. */
export function useCinema(s, eu) {
  const { videos, tresD } = useAjustes();
  const visto = useRef(s.seq);
  const passou = useRef(new Set());
  const ultimo = useRef({ rodada: null, fim: -Infinity });
  const [nome, setNome] = useState(null);
  const [vem, setVem] = useState(null); // { qual, rodada, espera }
  useEffect(() => {
    const novos = s.diario.filter((d) => d.seq > visto.current);
    visto.current = s.seq;
    if (!videos || !novos.length) return;
    const final = novos.some((d) => d.tipo === 'fim');
    if (querCalma() && !final) return;
    const vivo = tresD && !semCena();
    const lista = videosDe(novos, s, eu, vivo);
    const qual = final ? lista[0] : escolher(lista, passou.current, ultimo.current, s.rodada, Date.now());
    setVem(qual ? { qual, rodada: s.rodada, espera: (vivo && DEPOIS_DA_CENA[qual.split('_')[0]]) || 0 } : null); // quem já seguiu jogando não é interrompido pelo vídeo de antes
  }, [s, eu, videos, tresD]);
  useEffect(() => {
    if (!vem) return undefined;
    const t = setTimeout(() => {
      passou.current.add(vem.qual);
      ultimo.current = { rodada: vem.rodada, fim: Infinity };
      setNome(vem.qual); setVem(null);
    }, vem.espera);
    return () => clearTimeout(t);
  }, [vem]);
  return [nome, () => { ultimo.current.fim = Date.now(); setNome(null); }, Boolean(vem)];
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
