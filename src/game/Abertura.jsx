/**
 * Abertura: o capitão na proa, o galeão ao entardecer e o nome do jogo. Sempre pode ser pulada.
 * Passa o vídeo; com os vídeos desligados em Ajustes, ou se ele não carregar, entra a cena 3D.
 * Com menos movimento fica só a imagem parada, até a pessoa fechar.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { musica, querCalma, useAjustes } from './som.js';
import { fonte } from './videos.js';

const Abertura3D = lazy(() => import('./Abertura3D.jsx'));

export default function Abertura({ aoFim }) {
  const { videos } = useAjustes();
  const [falhou, setFalhou] = useState(false);
  const [acabou, setAcabou] = useState(false);
  const calma = querCalma();
  const filme = calma || (videos && !falhou);
  useEffect(() => { musica(true); return () => musica(false); }, []);
  useEffect(() => {
    if (!acabou) return undefined;
    const t = setTimeout(aoFim, 2400); // o último quadro segura o nome do jogo
    return () => clearTimeout(t);
  }, [acabou]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') aoFim(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [aoFim]);
  return (
    <div className={`abertura${filme ? ' filme' : ''}`} role="dialog" aria-label="Abertura do jogo" onClick={aoFim} style={filme ? { '--quadro': `url(${fonte('abertura', 'webp')})` } : undefined}>
      {calma && <img src={fonte('abertura', 'webp')} alt="" />}
      {filme && !calma && <video src={fonte('abertura', 'mp4')} poster={fonte('abertura', 'webp')} muted playsInline autoPlay preload="auto" aria-hidden="true" onEnded={() => setAcabou(true)} onError={() => setFalhou(true)} />}
      {!filme && <Suspense fallback={null}><Abertura3D aoFim={aoFim} /></Suspense>}
      <div className="letreiro">
        <p>De 2 a 6 capitães</p>
        <h1>Maré de Saque</h1>
        <p>Conquiste ilhas. Afunde rivais. Enterre ouro.</p>
      </div>
      <button type="button" className="forte" autoFocus onClick={aoFim}>{calma ? 'Fechar' : 'Pular abertura'}</button>
    </div>
  );
}
