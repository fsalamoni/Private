/** Editor de mapas: pinta as casas, confere com o motor e guarda o mapa no aparelho e na conta. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { guardarMapas, meusMapas } from '../core/aparelho.js';
import { useConta } from '../core/conta.jsx';
import { useGuardado } from '../core/guardado.js';
import { MAPAS, PLACAS_ARQUIPELAGO } from '../engine/extras.js';
import { desenhoDe, lerDesenho, montarMapa, validarDesenho } from '../engine/engine.js';
import Tabuleiro, { Ancora } from '../game/Tabuleiro.jsx';
import { CartaMar } from '../game/capa.jsx';
import { Fechar, Traco } from '../game/pecas.jsx';

const PINCEIS = [['.', 'Mar'], ['1', '1 caveira'], ['2', '2 caveiras'], ['3', '3 caveiras'], ['P', 'Porto'], ['m', 'Barril'], ['n', 'Mata']];
const DICA = { '.': 'Apaga a terra.', 1: 'Ilha de recurso com 1 caveira: é onde cada capitão começa.', 2: 'Ilha de recurso com 2 caveiras de defesa.', 3: 'Ilha de recurso com 3 caveiras de defesa.', P: 'Casa de mar encostada na ilha: é por ela que se ataca e se atraca.', m: 'Ilha Mercante: no porto dela se trocam 2 cartas por 1.', n: 'Terra sem recurso: só obstáculo.' };
/** Amostra do pincel igual ao que aparece no mapa. */
const Casa = ({ ch }) => (
  <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
    <rect width="40" height="40" fill="#1f6f8f" /><path d="M4 12q5-5 10 0t10 0M16 31q5-5 10 0t10 0" fill="none" stroke="#bfe6ee" strokeOpacity=".5" strokeWidth="1.600" />
    {/[123mn]/.test(ch) && <><rect x="2" y="2" width="36" height="36" rx="9" fill="#ecd59c" /><rect x="6" y="6" width="28" height="28" rx="7" fill="#5f9b4d" /></>}
    {/[123]/.test(ch) && <><rect x={16 - ch * 5} y="12" width={8 + ch * 10} height="16" rx="8" fill="#7a1f18" stroke="#ffe7a6" strokeWidth="1.500" />{Array.from({ length: ch }, (_, i) => <path key={i} transform={`translate(${20 + (i - (ch - 1) / 2) * 10} 20)`} d="M-4.600-1a4.600 4.600 0 1 1 9.200 0c0 1.600-.8 2.600-1.800 3.200v1.900h-5.600V2.200C-3.800 1.600-4.600.6-4.600-1zM-1.800-2a1.200 1.200 0 1 0 .1 0zM1.800-2a1.200 1.200 0 1 0 .1 0z" fill="#fff7e2" fillRule="evenodd" />)}</>}
    {ch === 'P' && <><circle cx="20" cy="20" r="14" fill="#0b2c42" /><Ancora x={20} y={20} k={1.15} /></>}
    {ch === 'm' && <g stroke="#5f3414" strokeWidth="1.500"><ellipse cx="20" cy="20" rx="10" ry="12" fill="#a4622d" /><path d="M20 8v24" /><path d="M11 15h18M11 25h18" stroke="#f0c75e" strokeWidth="2.400" /></g>}
    {ch === 'n' && <path d="M20 31q2-8-1-14M19 17q-9-3-11 4 6-4 11-4zM19 17q9-5 13 2-6-2-13-2zM19 17q-5-9-11-7 7 1 11 7zM19 17q4-9 11-8-6 2-11 8z" fill="#1c6b3c" stroke="#1c6b3c" strokeWidth="1.200" />}
  </svg>
);
const vazio = (colunas) => Array(12).fill('.'.repeat(colunas));
const exemplo = () => desenhoDe(montarMapa([0, 1, 2, 3, 4, 5].map((placa) => ({ placa, face: 'a', giro: 0 })), 18, PLACAS_ARQUIPELAGO));

export default function Editor() {
  const ir = useNavigate();
  const { perfil, config } = useConta();
  const grade = config.regras?.grade; // o mapa desenhado vale na grade das próximas partidas
  const chegou = useGuardado();
  const [mapas, setMapas] = useState(meusMapas);
  const [qual, setQual] = useState(null); // índice do mapa guardado que está aberto
  const [linhas, setLinhas] = useState(() => (meusMapas().length ? vazio(18) : exemplo())); // quem chega pela primeira vez vê um mapa pronto para mexer
  const [nome, setNome] = useState('');
  const [clima, setClima] = useState('classico');
  const [pincel, setPincel] = useState('1');
  const [codigo, setCodigo] = useState('');
  const [aviso, setAviso] = useState('');
  const pintando = useRef(false);
  // Chegaram mapas da conta: a lista muda, mas o que está aberto na prancheta continua aberto.
  useEffect(() => {
    const lista = meusMapas();
    setQual((k) => { const novo = lista.findIndex((m) => m.id === mapas[k]?.id); return k == null || novo < 0 ? null : novo; });
    setMapas(lista);
  }, [chegou]);
  const colunas = linhas[0].length;
  const emPe = useMemo(() => matchMedia('(max-width: 760px) and (orientation: portrait)').matches, []);

  const s = useMemo(() => ({ ...lerDesenho(linhas), grade, mapa: clima, navios: [], xs: [], tempestade: null, jogadores: [], gelo: [], fim: true }), [linhas, clima, grade]); // `fim` deixa o mapa sem névoa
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
    const m = { ...(qual != null && { id: mapas[qual].id }), nome: nome.trim().slice(0, 30) || `Mapa ${mapas.length + 1}`, linhas, clima };
    const lista = qual == null ? [...mapas, m] : mapas.map((x, i) => (i === qual ? m : x));
    const k = qual ?? lista.length - 1;
    guardarMapas(lista); setMapas(meusMapas()); setQual(k); setNome(m.nome); setAviso(`"${m.nome}" foi guardado ${perfil ? 'na sua conta' : 'neste aparelho'}.`);
    return k;
  };
  const apagar = (k) => { const lista = mapas.filter((_, i) => i !== k); guardarMapas(lista); setMapas(meusMapas()); if (qual === k) novo(vazio(18)); else if (qual > k) setQual(qual - 1); };
  const carregar = () => {
    const l = codigo.trim().split('/');
    try { lerDesenho(l); novo(l); setCodigo(''); } catch (e) { setAviso(e.message); }
  };
  const copiar = async () => { try { await navigator.clipboard.writeText(linhas.join('/')); setAviso('Código copiado. Quem receber cola em "Carregar código".'); } catch { setCodigo(linhas.join('/')); } };

  return (
    <main className="pagina editor">
      <h1>Editor de mapas</h1>
      <div className="prancheta">
        <div className="pinceis" role="radiogroup" aria-label="Pincel">
          {PINCEIS.map(([ch, rotulo]) => (
            <button key={ch} type="button" role="radio" aria-checked={pincel === ch} onClick={() => setPincel(ch)}><Casa ch={ch} /><span>{rotulo}</span></button>
          ))}
          <p className="nota">{DICA[pincel]}</p>
        </div>

        <div className="tela-editor" onPointerDown={() => { pintando.current = true; }} onPointerUp={() => { pintando.current = false; }} onPointerLeave={() => { pintando.current = false; }} onPointerMove={arrastar}>
          <Tabuleiro s={s} cores={{}} eu={null} deitado={emPe && colunas > 12} aoTocar={pintar} />
        </div>

        <section className="folha graduada memorial">
          <p className={laudo.erro ? 'laudo' : 'laudo certo'} role="status"><b>{laudo.erro ? 'Ainda não dá para navegar' : 'Mapa pronto'}</b>{laudo.erro || `Cabem até ${laudo.vagas} capitães.`}</p>
          <label>Nome do mapa<input value={nome} maxLength={30} placeholder={`Mapa ${mapas.length + 1}`} onChange={(e) => setNome(e.target.value)} /></label>
          <label>Regras do mapa<select value={clima} onChange={(e) => setClima(e.target.value)}>{Object.entries(MAPAS).map(([k, m]) => <option key={k} value={k}>{m.nome}</option>)}</select><small>{MAPAS[clima].resumo}</small></label>
          <div className="botoes">
            <button type="button" className="forte" disabled={Boolean(laudo.erro)} onClick={() => ir(`/nova?mapa=${salvar()}`)}>Guardar e jogar</button>
            <button type="button" disabled={Boolean(laudo.erro)} onClick={salvar}>Só guardar</button>
          </div>
          {aviso && <p className="nota" role="status">{aviso}</p>}
        </section>
      </div>

      <div className="ferragens">
        <section><h2>Folha em branco</h2><div className="botoes">
          <button type="button" onClick={() => novo(exemplo())}>Abrir exemplo</button>
          <button type="button" onClick={() => novo(vazio(colunas === 18 ? 12 : 18))}>{colunas === 18 ? 'Novo pequeno (12 × 12)' : 'Novo grande (18 × 12)'}</button>
          <button type="button" className="perigo" onClick={() => novo(vazio(colunas))}>Limpar tudo</button>
        </div></section>
        <section><h2>Trocar mapas</h2>
          <form className="barra-salas" onSubmit={(e) => { e.preventDefault(); carregar(); }}>
            <label className="sr" htmlFor="codigo-mapa">Código do mapa</label>
            <input id="codigo-mapa" value={codigo} placeholder="Cole aqui o código do mapa" onChange={(e) => setCodigo(e.target.value)} />
            <button type="submit" disabled={!codigo.trim()}>Carregar código</button>
            <button type="button" onClick={copiar}>Copiar o meu</button>
          </form></section>
      </div>

      {mapas.length > 0 && (
        <><h2>Seus mapas</h2>
          <ul className="gaveta">{mapas.map((m, k) => (
            <li key={k} className={qual === k ? 'atual' : ''}><CartaMar tema={m.clima} desenho={m.linhas} /><div><b>{m.nome}</b><small>{m.linhas[0].length} × 12 casas, {MAPAS[m.clima]?.nome}</small></div>
              <div className="fileira"><button type="button" onClick={() => abrir(k)} aria-pressed={qual === k}><Traco nome="pena" t={20} />Editar</button>
                <button type="button" onClick={() => ir(`/nova?mapa=${k}`)}><Traco nome="navio" t={20} />Jogar</button>
                <Fechar rotulo={`Apagar ${m.nome}`} onClick={() => apagar(k)} /></div></li>
          ))}</ul></>
      )}
    </main>
  );
}
