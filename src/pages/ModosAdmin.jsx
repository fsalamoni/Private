/** Parte da aba "Regras" do painel: como se vence, o que as ilhas rendem e os navios das Coroas. Nada disto é do manual. */
import { FROTAS, FROTAS_PADRAO, MAX_BONUS, MAX_FROTA, MODOS_REGIAO, NUMEROS_VITORIA, PROCURADO, REGIOES_PADRAO, VITORIA_PADRAO, VITORIAS } from '../engine/modos.js';
import { Icone } from '../game/pecas.jsx';

/** Misturas que combinam, para testar com um toque. Trocam só esta parte das regras. */
const MISTURAS = [
  ['Caça ao galeão', 'Galeão do tesouro, 1 patrulha e Procurado.', { vitoria: { modo: 'tesouro' }, frotas: { patrulha: 1, procurado: true } }],
  ['Guerra dos mares', 'Dominar 70% das ilhas, com o mapa em regiões.', { vitoria: { modo: 'dominacao', parte: 70 }, regioes: { modo: 'regioes' } }],
  ['A coroa é minha', 'Segurar a Ilha da Coroa por 5 rodadas, com 1 patrulha.', { vitoria: { modo: 'coroa' }, frotas: { patrulha: 1 } }],
  ['Mar vivo', 'Pontos como no manual, com regiões, 1 patrulha, 1 galeão e Procurado.', { regioes: { modo: 'regioes' }, frotas: { patrulha: 1, galeao: 1, procurado: true } }],
];
const numeros = (de, ate, passo = 1) => Array.from({ length: Math.floor((ate - de) / passo) + 1 }, (_, i) => de + i * passo);
const Numero = ({ rotulo, icone, valor, lista, mudar, nota }) => (
  <li><label><span>{icone && <Icone nome={icone} t={30} />}{rotulo}</span>
    <select value={valor} onChange={(e) => mudar(Number(e.target.value))}>{[...new Set([...lista, valor])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}</select></label><small>{nota}</small></li>
);
const Escolhas = ({ nome, itens, valor, mudar, trava }) => (
  <div className="escolhas" role="radiogroup" aria-label={nome}>{Object.entries(itens).map(([k, x]) => (
    <label key={k} className="marcar"><input type="radio" name={nome} checked={valor === k} disabled={Boolean(trava) && k !== valor} onChange={() => mudar(k)} /><span><b>{x.nome}</b><small>{x.resumo}</small></span></label>
  ))}</div>
);

/** `r` são as regras em rascunho; `mudar` recebe só o pedaço que mudou. */
export default function ModosAdmin({ r, mudar }) {
  const v = { ...VITORIA_PADRAO, ...r.vitoria };
  const regioes = { ...REGIOES_PADRAO, ...r.regioes };
  const frotas = { ...FROTAS_PADRAO, ...r.frotas };
  const daRegiao = v.modo === 'regioes';
  return (
    <>
      <h3>Misturas prontas</h3>
      <p className="nota">Um toque monta o rascunho. Depois ajuste o que quiser e jogue a partida de teste.</p>
      <div className="misturas">{MISTURAS.map(([nome, texto, x]) => (
        <button key={nome} type="button" onClick={() => mudar({ vitoria: { ...VITORIA_PADRAO, ...x.vitoria }, regioes: { ...REGIOES_PADRAO, ...x.regioes }, frotas: { ...FROTAS_PADRAO, ...x.frotas } })}><b>{nome}</b><small>{texto}</small></button>
      ))}</div>

      <h3>Como se vence</h3>
      <Escolhas nome="Como se vence" itens={VITORIAS} valor={v.modo} mudar={(modo) => mudar({ vitoria: { ...v, modo } })} />
      {VITORIAS[v.modo].usa.length > 0 && <ul className="precos limites">{VITORIAS[v.modo].usa.map((k) => {
        const [de, ate, nome, nota] = NUMEROS_VITORIA[k];
        return <Numero key={k} rotulo={nome} valor={v[k]} lista={numeros(de, ate, k === 'parte' || k === 'limite' ? 5 : 1)} nota={nota} mudar={(n) => mudar({ vitoria: { ...v, [k]: n } })} />;
      })}</ul>}

      <h3>O que as ilhas rendem</h3>
      {daRegiao && <p className="nota">Senhor das regiões sempre usa o mapa dividido.</p>}
      <Escolhas nome="O que as ilhas rendem" itens={MODOS_REGIAO} valor={daRegiao ? 'regioes' : regioes.modo} trava={daRegiao} mudar={(modo) => mudar({ regioes: { ...regioes, modo } })} />
      {(daRegiao || regioes.modo === 'regioes') && <ul className="precos limites">
        <Numero rotulo="Cartas a mais por região completa" icone="carta" valor={regioes.bonus} lista={numeros(0, MAX_BONUS)} nota="Por turno, do recurso da região." mudar={(bonus) => mudar({ regioes: { ...regioes, bonus } })} />
      </ul>}

      <h3>Navios das Coroas</h3>
      <ul className="precos limites">{Object.entries(FROTAS).map(([k, x]) => (
        <Numero key={k} rotulo={x.nome} icone="navio" valor={frotas[k]} lista={numeros(0, MAX_FROTA)} nota={x.resumo} mudar={(n) => mudar({ frotas: { ...frotas, [k]: n } })} />
      ))}</ul>
      <label className="marcar"><input type="checkbox" checked={frotas.procurado} onChange={(e) => mudar({ frotas: { ...frotas, procurado: e.target.checked } })} /><span><b>Procurado</b><small>{PROCURADO}</small></span></label>
    </>
  );
}
