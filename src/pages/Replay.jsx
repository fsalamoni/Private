/** Replay: a mesa em modo plateia, com controles de filme. Serve à última partida local e às online. */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Exige, useConta } from '../core/conta.jsx';
import { montarFita } from '../engine/replay.js';
import { Figura } from '../game/capa.jsx';
import { fitaLocal } from '../game/fita.js';
import { PAUSA } from '../game/local.js';
import Mesa from '../game/Mesa.jsx';
import { Carregando, Rosa } from '../game/pecas.jsx';

const VELOCIDADES = { 1: '1×', 2: '2×', 4: '4×' };

/** Quanto ficar em cada quadro: movimento passa rápido, batalha e tesouro dão tempo de ver. */
const pausa = (a, b) => Math.max(280, ...b.diario.filter((d) => d.seq > a.seq).map((d) => PAUSA[d.tipo] || 600));

function Filme({ vistas, voltar }) {
  const [i, setI] = useState(0);
  const [tocando, setTocando] = useState(true);
  const [vel, setVel] = useState(1);
  const [espera, setEspera] = useState(false); // um vídeo está passando ou para passar
  const fim = vistas.length - 1;
  const anda = tocando && !espera && i < fim;
  useEffect(() => {
    if (!anda) return undefined;
    const t = setTimeout(() => setI(i + 1), (i ? pausa(vistas[i - 1], vistas[i]) : 900) / vel);
    return () => clearTimeout(t);
  }, [anda, i, vel, vistas]);
  const pular = (n) => { setTocando(false); setI(Math.min(fim, Math.max(0, n))); };
  /** Início do turno anterior ou do próximo. */
  const turno = (passo) => {
    let k = i + passo;
    while (k > 0 && k < fim && vistas[k].turno.jogador === vistas[k - 1].turno.jogador) k += passo;
    pular(k);
  };
  const s = vistas[i];
  return (
    <Mesa s={s} aoSair={voltar} aoEsperar={setEspera} rodape={(
      <div className="filme" role="group" aria-label="Controles do replay">
        <input type="range" min="0" max={fim} value={i} aria-label="Momento da partida" aria-valuetext={`Rodada ${s.rodada}, lance ${i} de ${fim}`} onChange={(e) => pular(Number(e.target.value))} />
        <div className="fileira">
          <button type="button" onClick={() => turno(-1)}>Turno anterior</button>
          <button type="button" className="forte" onClick={() => { if (i === fim) { setI(0); setTocando(true); } else setTocando(!tocando); }}>{i === fim ? 'Ver de novo' : tocando ? 'Pausar' : 'Tocar'}</button>
          <button type="button" onClick={() => turno(1)}>Próximo turno</button>
          <button type="button" onClick={() => setVel(vel === 4 ? 1 : vel * 2)} aria-label={`Velocidade ${vel} vezes`}>{VELOCIDADES[vel]}</button>
        </div>
        <small>Rodada {s.rodada || 1}, lance {i} de {fim}</small>
      </div>
    )} />
  );
}

/** Sem topo nem barra nesta rota: o aviso traz a própria saída. */
const Vazio = ({ children }) => (
  <main className="pagina sem-fita">
    <div aria-hidden="true"><Rosa t={280} /><Figura n={5} /></div>
    <section className="folha graduada"><h1>Replay</h1>{children}<Link className="botao" to="/">Voltar ao início</Link></section>
  </main>
);

/** Cada parte vem comprimida do servidor; o navegador abre sozinho. */
async function abrir(gz) {
  const r = new Response(new Blob([gz.toUint8Array()]).stream().pipeThrough(new DecompressionStream('gzip')));
  return r.json();
}

function Online({ id }) {
  const { fb } = useConta();
  const ir = useNavigate();
  const [vistas, setVistas] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const d = await fb.F.getDocs(fb.F.collection(fb.db, 'partidas', id, 'lances'));
        const partes = d.docs.flatMap((x) => x.data().partes).sort((a, b) => a.v - b.v);
        const fita = (await Promise.all(partes.map((p) => abrir(p.gz)))).flat();
        if (vivo) setVistas(montarFita(fita));
      } catch { if (vivo) setErro('Não foi possível abrir este replay. A partida pode ter sido apagada, ou ser privada.'); }
    })();
    return () => { vivo = false; };
  }, [fb, id]);
  if (erro) return <Vazio><p className="aviso" role="alert">{erro}</p><Link to="/salas">Ver salas</Link></Vazio>;
  if (!vistas) return <main><Carregando>Rebobinando a partida…</Carregando></main>;
  if (!vistas.length) return <Vazio><p>Esta partida não tem replay gravado.</p><Link to="/salas">Ver salas</Link></Vazio>;
  return <Filme vistas={vistas} voltar={() => ir('/salas')} />;
}

function DoAparelho() {
  const ir = useNavigate();
  const [vistas] = useState(fitaLocal);
  if (!vistas.length) return <Vazio><p>A última partida jogada neste aparelho aparece aqui.</p><Link className="botao forte" to="/nova">Montar partida</Link></Vazio>;
  // A fita da Névoa mostra a frota inteira: partida em andamento não tem replay, como no servidor.
  if (!vistas.at(-1).fim) return <Vazio><p>O replay aparece quando a partida terminar.</p><Link className="botao forte" to="/partida">Continuar partida</Link></Vazio>;
  return <Filme vistas={vistas} voltar={() => ir('/')} />;
}

export default function Replay() {
  const { id } = useParams();
  return id ? <Exige><Online id={id} /></Exige> : <DoAparelho />;
}
