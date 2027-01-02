/**
 * Aba "Regras" do painel: o admin monta as regras, joga uma partida de teste só dele e decide se valem para todos.
 * O rascunho fica no aparelho, para continuar de onde parou depois do teste. Quem grava é o servidor.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { lembrado, lembrar } from '../core/aparelho.js';
import { useConta } from '../core/conta.jsx';
import { RECURSOS } from '../engine/data.js';
import { ehManual, FAIXAS, lerRegras, MANUAL, mudancas, NOME_PECA, OPCOES, PECAS, PRECO_MAXIMO, textoCusto } from '../engine/regras.js';
import { Icone, Janela, NOME_RECURSO } from '../game/pecas.jsx';
import ModosAdmin from './ModosAdmin.jsx';
import { jogarTeste, partidaSalva } from '../game/local.js';
import { Chances } from './Regras.jsx';

const LIMITES = [['navios', 'navio', 'Navios por frota'], ['canhoes', 'canhao', 'Canhões por navio'], ['mastros', 'mastro', 'Mastros por navio'], ['vidas', 'vida', 'Vidas de cada navio']];
const ASSUNTOS = { grade: 'Mapa', dados: 'Dados da batalha', empate: 'De quem é o empate' };
/** Combinações prontas: trocam mapa, dados, empate e o limite de canhões, sem mexer nos preços. */
const PRONTAS = [
  ['Manual', 'Como está no manual do jogo.', { grade: 'quadrada', dados: 'bonus', empate: 'ataque' }, 2],
  ['Sua ideia', 'Hexágonos, 1 dado por canhão ou caveira, até 3 canhões, empate da defesa como no War.', { grade: 'hexagonal', dados: 'porCanhao', empate: 'defesa' }, 3],
  ['Vento e pólvora', 'Criada para o jogo: hexágonos, 1 dado do navio mais 1 por canhão, e o vento decide o empate.', { grade: 'hexagonal', dados: 'soma', empate: 'vento' }, 2],
];
const ate = (de, n) => Array.from({ length: n - de + 1 }, (_, i) => <option key={i} value={de + i}>{de + i}</option>);
const conferir = (r) => { try { return [lerRegras(r), '']; } catch (e) { return [null, e.message]; } };
const Lista = ({ regras }) => { const l = mudancas(regras); return l.length ? <ul>{l.map((x) => <li key={x}>{x}</li>)}</ul> : <p>Regras do manual, sem nenhuma troca.</p>; };

export default function RegrasAdmin() {
  const { config, fb, perfil } = useConta();
  const ir = useNavigate();
  const [mexido, setMexido] = useState(() => lembrado('rascunhoRegras')); // null: mostra o que está valendo
  const [pergunta, setPergunta] = useState(null); // 'valer' | 'teste'
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const valendo = lerRegras(config.regras);
  const r = mexido || valendo;
  const [prontas, falta] = conferir(r);
  const igual = prontas && JSON.stringify(prontas) === JSON.stringify(valendo);
  const rascunhar = (x) => { setMexido(x); lembrar('rascunhoRegras', x); setMsg(''); setErro(''); };
  const mudar = (x) => rascunhar({ ...r, ...x });
  const testar = () => { jogarTeste(perfil, prontas); ir('/partida', { state: { nova: Date.now() } }); };
  const valer = async () => {
    setOcupado(true); setErro('');
    try { await fb.admin({ op: 'regras', regras: ehManual(prontas) ? null : prontas }); rascunhar(null); setMsg('Pronto. As próximas partidas usam estas regras.'); } catch (x) { setErro(x.message); }
    setOcupado(false); setPergunta(null);
  };
  return (
    <div className="regras-admin">
      <p>Monte as regras, jogue uma partida de teste só sua e decida se valem para todos. Partida que já começou termina com as regras que tinha.</p>
      <section className="valendo"><h3>Valendo agora</h3><Lista regras={valendo} /></section>

      <h3>Combinações prontas</h3>
      <div className="escolhas" role="radiogroup" aria-label="Combinações prontas">{PRONTAS.map(([nome, texto, x, canhoes]) => {
        const usa = Object.keys(x).every((k) => r[k] === x[k]) && r.limites.canhoes === canhoes;
        return <button key={nome} type="button" role="radio" aria-checked={usa} onClick={() => mudar({ ...x, limites: { ...r.limites, canhoes } })}><b>{nome}</b><small>{texto}</small></button>;
      })}</div>

      {Object.entries(OPCOES).map(([k, lista]) => (
        <section key={k}><h3>{ASSUNTOS[k]}</h3>
          <div className="escolhas" role="radiogroup" aria-label={ASSUNTOS[k]}>{Object.entries(lista).map(([v, [nome, texto]]) => (
            <button key={v} type="button" role="radio" aria-checked={r[k] === v} onClick={() => mudar({ [k]: v })}><b>{nome}</b><small>{texto}</small></button>
          ))}</div></section>
      ))}
      <details className="chances"><summary>Chance de quem ataca com estas escolhas</summary><Chances regras={r} />
        <p className="nota">{r.dados === 'bonus' ? 'Conforme a diferença entre os canhões e as caveiras dos dois lados.' : 'Dados do ataque contra dados da defesa.'}</p></details>

      <h3>Quanto custa cada peça</h3>
      <p className="nota">Cartas que o capitão paga. Enterrar tesouro continua custando 5 Ouro.</p>
      <ul className="precos">{PECAS.map((p) => (
        <li key={p}><b><Icone nome={p} t={36} />{NOME_PECA[p]}</b>
          <span>{RECURSOS.map((c) => (
            <label key={c}><Icone nome={c} t={22} /><span className="sr">{NOME_RECURSO[c]} do {NOME_PECA[p]}</span>
              <select value={r.custos[p][c]} onChange={(e) => mudar({ custos: { ...r.custos, [p]: { ...r.custos[p], [c]: Number(e.target.value) } } })}>{ate(0, PRECO_MAXIMO)}</select></label>
          ))}</span>
          <small>No manual: {textoCusto(MANUAL.custos[p])}</small></li>
      ))}</ul>

      <h3>Quantas peças cabem</h3>
      <ul className="precos limites">{LIMITES.map(([k, icone, t]) => (
        <li key={k}><label><span><Icone nome={icone} t={30} />{t}</span><select value={r.limites[k]} onChange={(e) => mudar({ limites: { ...r.limites, [k]: Number(e.target.value) } })}>{ate(...FAIXAS[k])}</select></label><small>No manual: {MANUAL.limites[k]}</small></li>
      ))}</ul>

      <ModosAdmin r={r} mudar={mudar} />

      {(falta || erro) && <p className="aviso" role="alert">{falta || erro}</p>}{msg && <p role="status">{msg}</p>}
      <div className="fileira">
        <button type="button" disabled={!prontas} onClick={() => (partidaSalva() ? setPergunta('teste') : testar())}>Jogar partida de teste</button>
        <button type="button" className="forte" disabled={!prontas || igual} onClick={() => setPergunta('valer')}>Valer para todos</button>
        {mexido && !igual && <button type="button" onClick={() => rascunhar(null)}>Desfazer o que mexi</button>}
        {!(prontas && ehManual(prontas)) && <button type="button" onClick={() => rascunhar(lerRegras())}>Voltar aos valores do manual</button>}
      </div>
      <p className="nota">O teste é contra três capitães da IA, neste aparelho, e não muda nada para os outros.</p>

      {pergunta === 'teste' && (
        <Janela titulo="Começar o teste?" fechar={() => setPergunta(null)}><p>Você tem uma partida pela metade neste aparelho. O teste apaga essa.</p>
          <div className="botoes"><button type="button" onClick={() => setPergunta(null)}>Voltar</button><button type="button" className="forte" onClick={testar}>Começar o teste</button></div></Janela>
      )}
      {pergunta === 'valer' && (
        <Janela titulo="Valer para todos?" fechar={() => setPergunta(null)}><p>Salas, torneios e partidas contra a IA que começarem daqui em diante usam:</p><Lista regras={prontas} />
          <div className="botoes"><button type="button" onClick={() => setPergunta(null)}>Voltar</button><button type="button" className="forte" disabled={ocupado} onClick={valer}>Valer para todos</button></div></Janela>
      )}
    </div>
  );
}
