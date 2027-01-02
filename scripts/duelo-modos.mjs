/**
 * Mede duração e equilíbrio de cada modo de vitória, divisão do mapa e frota:
 *   node scripts/duelo-modos.mjs [partidas] [filtro] [capitães]
 * Cada linha: rodadas (metade e 90% das partidas), quantas acabaram pelo objetivo (e não pelo limite), vitórias de quem
 * escolheu ilha primeiro e por último, e quanto o nível 3 vence o nível 1 em mesas de dois e dois.
 */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { novaPartida, aplicar, quemDecide, visao } from '../src/engine/engine.js';
import { decidir } from '../src/engine/ai.js';

const v = (modo, x = {}) => ({ vitoria: { modo, limite: 60, ...x } });
const CASOS = {
  'pontos (manual)': {},
  'pontos + recurso por ilha': { regioes: { modo: 'ilhas' } },
  'pontos + regiões': { regioes: { modo: 'regioes' } },
  'pontos + regiões, bônus 2': { regioes: { modo: 'regioes', bonus: 2 } },
  'pontos + patrulha': { frotas: { patrulha: 1 } },
  'pontos + patrulha + procurado': { frotas: { patrulha: 1, procurado: true } },
  'pontos + galeão': { frotas: { galeao: 1 } },
  'pontos + tudo': { regioes: { modo: 'regioes' }, frotas: { patrulha: 1, galeao: 1, procurado: true } },
  'ilhas 5': v('ilhas', { ilhas: 5 }),
  'ilhas 6': v('ilhas', { ilhas: 6 }),
  'ilhas 7': v('ilhas', { ilhas: 7 }),
  'coroa 5': v('coroa', { rodadas: 5 }),
  'coroa 6': v('coroa', { rodadas: 6 }),
  'coroa 8': v('coroa', { rodadas: 8 }),
  'dominação 100': v('dominacao', { parte: 100 }),
  'dominação 70': v('dominacao', { parte: 70 }),
  'dominação 60': v('dominacao', { parte: 60 }),
  eliminação: v('eliminacao'),
  'regiões 1': { ...v('regioes', { regioes: 1 }), regioes: { modo: 'regioes' } },
  'regiões 2': { ...v('regioes', { regioes: 2 }), regioes: { modo: 'regioes' } },
  'galeão 1': v('tesouro', { cargas: 1 }),
  'galeão 2': v('tesouro', { cargas: 2 }),
  'galeão 3': v('tesouro', { cargas: 3 }),
};
const semente = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };

function jogar(regras, k, nivel, n) {
  const rand = semente(k * 7919 + 11);
  let s = novaPartida({ jogadores: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, nome: `P${i}`, ia: true, cor: 'jade', nivel: nivel(i) })), regras }, rand, 0);
  const ordem = [...s.ordemEscolha];
  let passos = 0;
  while (!s.fim) {
    const id = quemDecide(s);
    s = aplicar(s, id, decidir(visao(s, id), id, rand), { rand, agora: 0 });
    passos += 1;
    if (passos > 40000) return { rodada: s.rodada, travou: true };
  }
  return { rodada: s.rodada, motivo: s.fim.motivo, lugar: ordem.indexOf(s.fim.vencedores[0]), nivel: s.jogadores.find((j) => j.id === s.fim.vencedores[0]).nivel, foras: s.jogadores.filter((j) => j.fora).length };
}

if (!isMainThread) {
  const { total, n } = workerData;
  parentPort.on('message', (nome) => {
    const r = CASOS[nome];
    const a = Array.from({ length: total }, (_, k) => jogar(r, k, () => 3, n));
    const b = Array.from({ length: total }, (_, k) => jogar(r, k + 5000, (i) => ((i + k) % 2 ? 3 : 1), n));
    const rod = a.map((x) => x.rodada).sort((x, y) => x - y);
    const pct = (l, f) => `${Math.round((l.filter(f).length / l.length) * 100)}%`.padStart(5);
    parentPort.postMessage([nome, `${nome.padEnd(32)} rodadas ${String(rod[Math.floor(total / 2)]).padStart(3)} (90%: ${rod[Math.floor(total * 0.9)]})  objetivo ${pct(a, (x) => x.motivo !== 'limite' && !x.travou)}  1º a escolher ${pct(a, (x) => x.lugar === 0)}  último ${pct(a, (x) => x.lugar === n - 1)}  nível 3 vence 1 em ${pct(b, (x) => x.nivel === 3)}`]);
  });
} else {
  const total = Number(process.argv[2]) || 60;
  const fila = Object.keys(CASOS).filter((n) => n.includes(process.argv[3] || ''));
  const ordem = [...fila];
  const linhas = {};
  for (let i = 0; i < Math.min(availableParallelism(), ordem.length); i += 1) {
    const w = new Worker(new URL(import.meta.url), { workerData: { total, n: Number(process.argv[4]) || 4 } });
    const mais = () => (fila.length ? w.postMessage(fila.shift()) : w.terminate());
    w.on('message', ([nome, linha]) => { linhas[nome] = linha; mais(); });
    w.on('error', (e) => { console.error(e); process.exitCode = 1; });
    mais();
  }
  process.on('exit', () => ordem.forEach((n) => console.log(linhas[n] || `${n}: falhou`)));
}
