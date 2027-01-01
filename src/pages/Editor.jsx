/** Editor de mapas: pinta as casas, confere com o motor e guarda o mapa no aparelho. */
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MAPAS, PLACAS_ARQUIPELAGO } from '../engine/extras.js';
import { desenhoDe, lerDesenho, montarMapa, validarDesenho } from '../engine/engine.js';
import Tabuleiro from '../game/Tabuleiro.jsx';
import { guardarMapas, meusMapas } from '../game/Variedade.jsx';

const PINCEIS = [['.', 'Mar'], ['1', 'Ilha de 1 caveira'], ['2', 'Ilha de 2 caveiras'], ['3', 'Ilha de 3 caveiras'], ['P', 'Porto'], ['m', 'Ilha Mercante'], ['n', 'Ilha sem recurso']];
const COR_PINCEL = { '.': '#1f6f8f', 1: '#7a1f18', 2: '#7a1f18', 3: '#7a1f18', P: '#0b2c42', m: '#a4622d', n: '#5f9b4d' };
const vazio = (colunas) => Array(12).fill('.'.repeat(colunas));
const exemplo = () => desenhoDe(montarMapa([0, 1, 2, 3, 4, 5].map((placa) => ({ placa, face: 'a', giro: 0 })), 18, PLACAS_ARQUIPELAGO));

export default function Editor() {
  const ir = useNavigate();
  const [mapas, setMapas] = useState(meusMapas);
  const [qual, setQual] = useState(null); // índice do mapa guardado que está aberto
  const [linhas, setLinhas] = useState(() => (meusMapas().length ? vazio(18) : exemplo())); // quem chega pela primeira vez vê um mapa pronto para mexer
  const [nome, setNome] = useState('');
  const [clima, setClima] = useState('classico');
  const [pincel, setPincel] = useState('1');
  const [codigo, setCodigo] = useState('');
  const [aviso, setAviso] = useState('');
  const pintando = useRef(false);
  const colunas = linhas[0].length;
  const emPe = useMemo(() => matchMedia('(max-width: 760px) and (orientation: portrait)').matches, []);

  const s = useMemo(() => ({ ...lerDesenho(linhas), mapa: clima, navios: [], xs: [], tempestade: null, jogadores: [], gelo: [], fim: true }), [linhas, clima]); // `fim` deixa o mapa sem névoa
  const laudo = useMemo(() => { try { return { vagas: validarDesenho(linhas).vagas }; } catch (e) { return { erro: e.message }; } }, [linhas]);

  const pintar = (casa) => setLinhas((l) => {
    const r = Math.floor(casa / colunas);
    const c = casa % colunas;
    return l[r][c] === pincel ? l : l.map((x, i) => (i === r ? x.slice(0, c) + pincel + x.slice(c + 1) : x));
  });
  // Arrastar pinta só com mouse: no toque, arrastar continua rolando a página.
  const arrastar = (e) => {
    if (!pintando.current || e.pointerType !== 'mouse') return;
    const casa = document.elementFromPoint(e.clientX, e.clientY)?.dataset?.casa;
    if (casa != null) pintar(Number(casa));
  };

  const abrir = (k) => { const m = mapas[k]; setQual(k); setLinhas(m.linhas); setNome(m.nome); setClima(m.clima); setAviso(''); };
  const novo = (l) => { setQual(null); setLinhas(l); setNome(''); setAviso(''); };
  const salvar = () => {
    const m = { nome: nome.trim().slice(0, 30) || `Mapa ${mapas.length + 1}`, linhas, clima };
    const lista = qual == null ? [...mapas, m] : mapas.map((x, i) => (i === qual ? m : x));
    const k = qual ?? lista.length - 1;
    guardarMapas(lista); setMapas(lista); setQual(k); setNome(m.nome); setAviso(`"${m.nome}" foi guardado neste aparelho.`);
    return k;
  };
  const apagar = (k) => { const lista = mapas.filter((_, i) => i !== k); guardarMapas(lista); setMapas(lista); if (qual === k) novo(vazio(18)); else if (qual > k) setQual(qual - 1); };
  const carregar = () => {
    const l = codigo.trim().split('/');
    try { lerDesenho(l); novo(l); setCodigo(''); } catch (e) { setAviso(e.message); }
  };
  const copiar = async () => { try { await navigator.clipboard.writeText(linhas.join('/')); setAviso('Código copiado. Quem receber cola em "Carregar código".'); } catch { setCodigo(linhas.join('/')); } };

  return (
    <main className="pagina editor">
      <h1>Editor de mapas</h1>
      <p>Escolha um pincel e toque nas casas. Todo capitão começa em uma ilha de 1 caveira, e toda ilha de recursos ou mercante precisa de um porto encostado nela.</p>

      <div className="pinceis" role="radiogroup" aria-label="Pincel">
        {PINCEIS.map(([ch, rotulo]) => (
          <button key={ch} type="button" role="radio" aria-checked={pincel === ch} onClick={() => setPincel(ch)}><i style={{ background: COR_PINCEL[ch] }}>{ch === '.' ? '' : ch === 'P' ? '⚓' : ch === 'm' ? '$' : ch === 'n' ? '' : ch}</i>{rotulo}</button>
        ))}
      </div>

      <div className="tela-editor" onPointerDown={() => { pintando.current = true; }} onPointerUp={() => { pintando.current = false; }} onPointerLeave={() => { pintando.current = false; }} onPointerMove={arrastar}>
        <Tabuleiro s={s} cores={{}} eu={null} deitado={emPe && colunas > 12} aoTocar={pintar} />
      </div>

      <p className={laudo.erro ? 'aviso' : 'pronto'} role="status">{laudo.erro || `Mapa pronto para até ${laudo.vagas} capitães.`}</p>

      <div className="campos">
        <label>Nome do mapa<input value={nome} maxLength={30} placeholder={`Mapa ${mapas.length + 1}`} onChange={(e) => setNome(e.target.value)} /></label>
        <label>Regras do mapa<select value={clima} onChange={(e) => setClima(e.target.value)}>{Object.entries(MAPAS).map(([k, m]) => <option key={k} value={k}>{m.nome}: {m.resumo}</option>)}</select></label>
      </div>
      <div className="botoes">
        <button type="button" className="forte" disabled={Boolean(laudo.erro)} onClick={() => ir(`/nova?mapa=${salvar()}`)}>Guardar e jogar</button>
        <button type="button" disabled={Boolean(laudo.erro)} onClick={salvar}>Guardar</button>
        <button type="button" onClick={copiar}>Copiar código</button>
        <button type="button" onClick={() => novo(exemplo())}>Abrir exemplo</button>
        <button type="button" onClick={() => novo(vazio(colunas === 18 ? 12 : 18))}>{colunas === 18 ? 'Novo mapa pequeno (12 × 12)' : 'Novo mapa grande (18 × 12)'}</button>
        <button type="button" onClick={() => novo(vazio(colunas))}>Limpar</button>
      </div>
      {aviso && <p className="nota" role="status">{aviso}</p>}

      <h2>Receber um mapa</h2>
      <form className="barra-salas" onSubmit={(e) => { e.preventDefault(); carregar(); }}>
        <label className="sr" htmlFor="codigo-mapa">Código do mapa</label>
        <input id="codigo-mapa" value={codigo} placeholder="Cole aqui o código do mapa" onChange={(e) => setCodigo(e.target.value)} />
        <button type="submit" disabled={!codigo.trim()}>Carregar código</button>
      </form>

      {mapas.length > 0 && (
        <><h2>Seus mapas</h2>
          <ul className="salas">{mapas.map((m, k) => (
            <li key={k}><div><b>{m.nome}</b><small>{m.linhas[0].length} × 12 casas, {MAPAS[m.clima]?.nome}</small></div>
              <button type="button" onClick={() => abrir(k)} aria-pressed={qual === k}>Editar</button>
              <button type="button" onClick={() => ir(`/nova?mapa=${k}`)}>Jogar</button>
              <button type="button" className="mini" aria-label={`Apagar ${m.nome}`} onClick={() => apagar(k)}>×</button></li>
          ))}</ul></>
      )}
    </main>
  );
}
