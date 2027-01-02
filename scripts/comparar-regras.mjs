/**
 * Compara as regras em teste com a do manual: node scripts/comparar-regras.mjs [partidas] [jogadores] [filtro].
 * `filtro` é uma expressão regular sobre o nome: serve para dividir o trabalho entre vários processos.
 * Mesa só de IA nível 3, com as mesmas sementes em todas as variantes.
 */
import { novaPartida, aplicar, quemDecide, visao } from '../src/engine/engine.js';
import { decidir } from '../src/engine/ai.js';

const semente = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const total = Number(process.argv[2]) || 200;
const mesa = Number(process.argv[3]) || 4;
const tres = { canhoes: 3 };
const VARIANTES = {
  'Manual': {},
  'Manual, empate da defesa': { empate: 'defesa' },
  'Soma, empate do ataque': { dados: 'soma' },
  'Soma, empate da defesa': { dados: 'soma', empate: 'defesa' },
  'Soma, vento': { dados: 'soma', empate: 'vento' },
  'Por canhão, ataque': { dados: 'porCanhao', limites: tres },
  'Por canhão, defesa': { dados: 'porCanhao', empate: 'defesa', limites: tres },
  'Por canhão, vento': { dados: 'porCanhao', empate: 'vento', limites: tres },
  'Hexágono, manual': { grade: 'hexagonal' },
  'Hexágono, soma, ataque': { grade: 'hexagonal', dados: 'soma' },
  'Hexágono, soma, defesa': { grade: 'hexagonal', dados: 'soma', empate: 'defesa' },
  'Hexágono, soma, vento': { grade: 'hexagonal', dados: 'soma', empate: 'vento' },
  'Hexágono, por canhão, ataque': { grade: 'hexagonal', dados: 'porCanhao', limites: tres },
  'Hexágono, por canhão, defesa': { grade: 'hexagonal', dados: 'porCanhao', empate: 'defesa', limites: tres },
  'Hexágono, por canhão, vento': { grade: 'hexagonal', dados: 'porCanhao', empate: 'vento', limites: tres },
};
const filtro = new RegExp(process.argv[4] || '');
const pct = (a, b) => `${((a / b) * 100).toFixed(0)}%`.padStart(5);

console.log(`${total} partidas de ${mesa} capitães, IA nível 3`);
console.log('regra'.padEnd(30), 'rodadas', 'batalhas', 'ataque', 'navio', 'ilha 1/2/3'.padStart(16), 'afund.', '1º joga');
for (const [nome, regras] of Object.entries(VARIANTES).filter(([n]) => filtro.test(n))) {
  const t = { rodadas: 0, batalhas: 0, ganhou: 0, navio: [0, 0], ilha: { 1: [0, 0], 2: [0, 0], 3: [0, 0] }, afundou: 0, primeiro: 0, presas: 0 };
  for (let k = 0; k < total; k += 1) {
    const rand = semente(k + 7000);
    let s = novaPartida({ jogadores: Array.from({ length: mesa }, (_, i) => ({ id: `p${i}`, nome: `P${i}`, ia: true, cor: 'jade', nivel: 3 })), regras }, rand, 0);
    let visto = 0;
    let passos = 0;
    while (!s.fim && passos < 20000) {
      const id = quemDecide(s);
      s = aplicar(s, id, decidir(visao(s, id), id, rand), { rand });
      for (const d of s.diario.filter((x) => x.seq > visto)) {
        if (d.tipo === 'batalha') {
          const conta = d.ilha == null ? t.navio : t.ilha[s.ilhas[d.ilha].caveiras];
          t.batalhas += 1; t.ganhou += d.venceu; conta[0] += d.venceu; conta[1] += 1;
        }
        if (d.tipo === 'afundou') t.afundou += 1;
      }
      visto = s.seq;
      passos += 1;
    }
    if (!s.fim) { t.presas += 1; continue; }
    t.rodadas += s.rodada;
    if (s.fim.vencedores[0] === s.primeiro) t.primeiro += 1;
  }
  console.log(nome.padEnd(30), (t.rodadas / total).toFixed(1).padStart(7), (t.batalhas / total).toFixed(1).padStart(8), pct(t.ganhou, t.batalhas).padStart(6), pct(...t.navio),
    [1, 2, 3].map((c) => pct(...t.ilha[c])).join(' ').padStart(16), (t.afundou / total).toFixed(1).padStart(6), pct(t.primeiro, total).padStart(7), t.presas ? `${t.presas} sem fim` : '');
}
