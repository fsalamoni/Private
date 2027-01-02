/**
 * Jogo de mesa em A4. Tudo sai dos mesmos dados do jogo online: placas, cartas e custos.
 * Casa = 30 mm, placa = 180 mm, mapa montado = 54 × 36 cm.
 */
import { CARTAS_RECURSO, CORES, CUSTOS, PLACAS, RECURSOS, TESOUROS } from '../engine/data.js';
import { montarMapa } from '../engine/engine.js';
import { CAPITAES, EVENTOS, MISSOES } from '../engine/extras.js';
import { U } from '../game/grade.js';
import { Filtros, Terra } from '../game/Tabuleiro.jsx';
import { CartaEvento, CartaMissao, CartaPonto, CartaRecurso, CartaTesouro } from '../game/cartas.jsx';
import { Custo, Icone } from '../game/pecas.jsx';
import { CartaCapitao, Simbolo } from '../game/visuais.jsx';
import { useConta } from '../core/conta.jsx';
import { DEMO } from '../core/firebase.js';
import { ehManual } from '../engine/regras.js';
import Regras from './Regras.jsx';

const fatiar = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
const vezes = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const LETRAS = 'ABCDEFGHIJKL';

function Placa({ i, face }) {
  const m = { ...montarMapa([{ placa: i, face, giro: 0 }], 6) };
  // montarMapa usa 12 linhas; a placa só preenche as 6 primeiras.
  return (
    <section className="folha"><h2>Placa {i + 1}, face {face.toUpperCase()}</h2>
      <svg className="placa" viewBox={`0 0 ${6 * U} ${6 * U}`}><Filtros /><rect width="240" height="240" fill="#1b6480" /><rect width="240" height="240" fill="url(#ondas)" />
        <path d={vezes(5, (k) => `M${(k + 1) * U} 0V240M0 ${(k + 1) * U}H240`).join('')} stroke="#d5f1f5" strokeOpacity=".35" /><Terra s={m} deitado={false} />
        {m.ilhas.filter((x) => x.caveiras).map((x) => { const c = x.casas[0]; return <g key={x.id} transform={`translate(${(c % 6) * U + 20} ${Math.floor(c / 6) * U + 20})`}><rect x={-4 - x.caveiras * 5} y="-7" width={8 + x.caveiras * 10} height="14" rx="7" fill="#7a1f18" stroke="#ffe7a6" />{vezes(x.caveiras, (k) => <circle key={k} cx={(k - (x.caveiras - 1) / 2) * 10} r="3.600" fill="#fff7e2" />)}</g>; })}
      </svg><p>Cole as faces A e B da mesma placa em papelão, costas com costas.{i > 3 ? ' Esta placa tem Ilha Mercante e fica fora do duelo.' : ''}</p></section>
  );
}

const Cartas = ({ lista, titulo }) => fatiar(lista, 16).map((f, k) => <section key={k} className="folha"><h2>{titulo}, folha {k + 1}</h2><div className="cartas">{f}</div></section>);

function Roleta({ rotulos, titulo }) {
  const n = rotulos.length;
  const pt = (a, r) => [50 + r * Math.sin(a), 50 - r * Math.cos(a)];
  return (
    <figure><svg viewBox="0 0 100 100" className="roleta"><circle cx="50" cy="50" r="48" fill="#f4e4bd" stroke="#2c1708" strokeWidth="1.500" />
      {rotulos.map((t, i) => { const a = (i / n) * 2 * Math.PI; const [x, y] = pt(a, 48); const [tx, ty] = pt(a + Math.PI / n, 38); return <g key={t}><path d={`M50 50L${x} ${y}`} stroke="#2c1708" strokeWidth=".6" /><text x={tx} y={ty + 2.500} textAnchor="middle" fontSize="7" fontWeight="700" fill="#2c1708">{t}</text></g>; })}
      <circle cx="50" cy="50" r="3" fill="#b5281f" /></svg><figcaption>{titulo}: gire um clipe preso com um lápis no centro.</figcaption></figure>
  );
}

const Regua = ({ de, ate, letras }) => <div className="regua-papel">{vezes(ate - de, (i) => <span key={i}>{letras ? LETRAS[de + i] : de + i + 1}</span>)}</div>;

const Ficha = ({ cor, tipo }) => (
  <div className={`ficha ${tipo}`} style={{ '--cor': cor }}>{tipo === 'navio' ? <Icone nome="navio" t={60} /> : <svg width="34" height="34" viewBox="0 0 24 24"><Simbolo cor="#2b1a14" /></svg>}</div>
);

const Casco = ({ cor, nome, k }) => (
  <div className="casco" style={{ '--cor': cor }}><b>Navio {k} · {nome}</b>
    <div>{[['Canhões', 'canhao', 2], ['Mastros', 'mastro', 2], ['Vidas', 'vida', 3]].map(([t, i, n]) => <span key={t}><small>{t}</small>{vezes(n, (x) => <i key={x}><Icone nome={i} t={22} /></i>)}</span>)}</div></div>
);

export default function Imprimir() {
  const { config } = useConta();
  const recursos = RECURSOS.flatMap((r) => vezes(CARTAS_RECURSO[r], (i) => <div key={r + i} className="celula"><CartaRecurso tipo={r} /></div>));
  const tesouros = TESOUROS.flatMap((t) => vezes(t.n, (i) => <div key={t.id + i} className="celula"><CartaTesouro carta={t} /></div>));
  const saques = vezes(56, (i) => <div key={i} className="celula"><CartaPonto /></div>);
  const variedades = [
    ...Object.keys(CAPITAES).map((id) => <div key={id} className="celula"><CartaCapitao id={id} /></div>),
    ...Object.keys(EVENTOS).map((id) => <div key={id} className="celula deitada"><CartaEvento evento={id} /></div>), // deitada na célula em pé: o corte é o mesmo de todas
    ...Object.keys(MISSOES).map((id) => <div key={id} className="celula"><CartaMissao missao={id} /></div>),
  ];
  const guia = (k) => (
    <div key={k} className="guia"><b>Seu turno</b><ol><li>Compre 1 carta por ilha.</li><li>Construa antes do dado, se quiser.</li><li>Role a navegação. Saiu 1: mova a Tempestade.</li><li>Navegue, ataque, cave, negocie, construa.</li></ol>
      {[['Navio', 'navio'], ['Mastro', 'mastro'], ['Canhão', 'canhao'], ['Vida', 'vida'], ['Enterrar', 'enterrar']].map(([t, i]) => <p key={i}><span>{t}</span><Custo c={CUSTOS[i]} /></p>)}<small>Empate é do atacante. 10 pontos vencem.</small></div>
  );
  return (
    <main className="kit">
      <header className="pagina nao-imprime">
        <h1>Jogo de mesa para imprimir</h1>
        <p>São 51 folhas A4 coloridas, em tamanho real (escala 100%). Use papel de 180 g nas cartas e cole as placas em papelão. Você também precisa de 3 dados comuns, 2 clipes, 2 lápis e uns 80 marcadores pequenos, como feijões, para vidas, mastros e canhões.</p>
        {!ehManual(config?.regras) && <p className="aviso">O jogo de mesa segue as regras do manual. As trocas que estão valendo no jogo digital não entram no impresso.</p>}
        {DEMO ? <p>Nesta demonstração, imprima pelo arquivo PDF que acompanha o projeto.</p>
          : <button type="button" className="forte" onClick={() => window.print()}>Imprimir ou salvar em PDF</button>}
      </header>
      {PLACAS.flatMap((_, i) => ['a', 'b'].map((f) => <Placa key={`${i}${f}`} i={i} face={f} />))}
      <section className="folha"><h2>Bordas do mapa: corte e encaixe em volta das placas</h2>
        {[0, 1].flatMap((k) => [<Regua key={`a${k}`} de={0} ate={6} />, <Regua key={`b${k}`} de={6} ate={12} />, <Regua key={`c${k}`} de={12} ate={18} />, <Regua key={`d${k}`} de={0} ate={6} letras />, <Regua key={`e${k}`} de={6} ate={12} letras />])}</section>
      <section className="folha"><h2>Roletas de bússola</h2><div className="roletas"><Roleta rotulos={[...LETRAS]} titulo="Letras" /><Roleta rotulos={vezes(18, (i) => i + 1)} titulo="Números" /></div></section>
      <section className="folha"><h2>Tempestade e marcadores X</h2><p>Recorte também o miolo da Tempestade: ela é uma moldura de 3 por 3 casas.</p>
        <div className="moldura"><span>Tempestade</span></div><div className="xises">{vezes(4, (i) => <span key={i}><Icone nome="xis" t={80} /></span>)}</div></section>
      {CORES.map((c) => <section key={c.id} className="folha"><h2>Frota {c.nome}</h2>
        <div className="fichas">{vezes(3, (i) => <Ficha key={`n${i}`} cor={c.hex} tipo="navio" />)}{vezes(6, (i) => <Ficha key={`b${i}`} cor={c.hex} tipo="bandeira" />)}</div>
        <p>Navios são os quadrados grandes, com o número escrito a lápis. Bandeiras são os redondos. Marque peças e vidas nos cascos.</p>
        {vezes(3, (i) => <Casco key={i} cor={c.hex} nome={c.nome} k={i + 1} />)}</section>)}
      <Cartas lista={recursos} titulo="Cartas de recurso" /><Cartas lista={tesouros} titulo="Cartas de Tesouro" /><Cartas lista={saques} titulo="Cartas de Ponto de Saque" />
      <Cartas lista={variedades} titulo="Variedades: capitães, eventos e missões" />
      <section className="folha"><h2>Guias de referência</h2><div className="guias">{vezes(6, guia)}</div></section>
      <section className="folha solta"><h2>Regras</h2><Regras embutida /></section>
    </main>
  );
}
