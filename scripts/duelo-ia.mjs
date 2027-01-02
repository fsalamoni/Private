/** Mede a força dos níveis de IA: node scripts/duelo-ia.mjs [partidas] ['{"grade":"hexagonal"}']. Mesas de 4, dois de cada nível. */
import { novaPartida, aplicar, quemDecide, visao } from '../src/engine/engine.js';
import { decidir } from '../src/engine/ai.js';

const semente = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const total = Number(process.argv[2]) || 150;
const regras = JSON.parse(process.argv[3] || 'null'); // sem isto, as do manual
for (const [fraco, forte] of [[1, 2], [2, 3], [1, 3]]) {
  let v = 0;
  for (let k = 0; k < total; k += 1) {
    const rand = semente(k + 7000);
    const jogadores = ['jade', 'jade', 'jade', 'jade'].map((cor, i) => ({ id: `p${i}`, nome: `P${i}`, ia: true, cor, nivel: (i + k) % 2 ? forte : fraco }));
    let s = novaPartida({ jogadores, regras }, rand, 0);
    while (!s.fim) { const id = quemDecide(s); s = aplicar(s, id, decidir(visao(s, id), id, rand), { rand }); }
    if (s.jogadores.find((j) => j.id === s.fim.vencedores[0]).nivel === forte) v += 1;
  }
  console.log(`nível ${forte} vence nível ${fraco} em ${Math.round((v / total) * 100)}% de ${total}`);
}
