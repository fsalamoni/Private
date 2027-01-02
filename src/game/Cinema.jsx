/**
 * Vídeos curtos das situações da partida (public/videos), em tela cheia por cima da mesa.
 * Nunca seguram o jogo: dá para pular com um toque, cada situação passa uma vez por partida e por navio
 * (vitória e derrota sempre), nunca dois seguidos, e tudo se desliga em Ajustes. Quem pede menos movimento vê só
 * o quadro final da vitória ou da derrota.
 */
import { useEffect, useRef, useState } from 'react';
import { mapa } from './dados.js';
import { querCalma, semCena, useAjustes } from './som.js';
import { DEPOIS_DA_CENA, escolher, fonte, tituloDe, videosDe } from './videos.js';

const memoria = () => ({ passou: new Set(), rodada: null, fim: -Infinity });

/**
 * Decide o vídeo da vez a partir do diário. Devolve `[nome, fechar, vem, largar]`: `nome` é null quando não há nada passando,
 * `vem` diz que um vídeo espera a cena do mapa acabar, e `largar` desiste dele, para quem já seguiu jogando não ser interrompido.
 * `filmes` guarda o que cada pessoa já viu quando a mesa é desmontada no meio da partida (o aparelho que passa de mão em mão).
 */
export function useCinema(s, eu, filmes) {
  const { videos, tresD } = useAjustes();
  const visto = useRef(s.seq);
  const [m] = useState(() => (filmes ? filmes[eu] ??= memoria() : memoria()));
  const [nome, setNome] = useState(null);
  const [vem, setVem] = useState(null); // { qual, rodada, espera, final }
  useEffect(() => {
    const novos = s.diario.filter((d) => d.seq > visto.current);
    if (s.seq < visto.current) setVem(null); // o replay voltou no tempo
    visto.current = s.seq;
    if (!videos || !novos.length) return;
    const final = novos.some((d) => d.tipo === 'fim');
    if (querCalma() && !final) return;
    const vivo = tresD && !semCena() && mapa.pronto;
    const lista = videosDe(novos, s, eu, vivo);
    const qual = final ? lista[0] : escolher(lista, m.passou, m, s.rodada, Date.now());
    const novo = qual && { qual, final, rodada: s.rodada, espera: (vivo && DEPOIS_DA_CENA[qual.split('_')[0]]) || 0 };
    if (novo) setVem((v) => (v && !final ? v : novo)); // o que já espera a vez não cai pelo que veio depois
  }, [s, eu, videos, tresD, m]);
  useEffect(() => {
    if (!vem) return undefined;
    const t = setTimeout(() => {
      setVem(null);
      if (!videos || (querCalma() && !vem.final)) return; // desligou em Ajustes durante a espera
      m.passou.add(vem.qual);
      m.rodada = vem.rodada;
      m.fim = Date.now();
      setNome(vem.qual);
    }, vem.espera);
    return () => clearTimeout(t);
  }, [vem, videos, m]);
  const fechar = () => { m.fim = Date.now(); setNome((n) => (n === nome ? null : n)); }; // o relógio do vídeo anterior não fecha o do fim da partida
  return [nome, fechar, Boolean(vem), () => setVem((v) => (v?.final ? v : null))];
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
