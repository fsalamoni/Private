import test from 'node:test';
import { jogar } from './apoio.js';

test('partidas inteiras entre IAs terminam em todos os modos, sem quebrar nenhuma regra', () => {
  const resumo = [];
  for (const [modo, n] of [['livre', 2], ['livre', 3], ['livre', 4], ['livre', 6], ['2x2', 4], ['3x3', 6], ['2x2x2', 6]]) {
    const r = Array.from({ length: 25 }, (_, k) => jogar(k * 31 + n, n, modo));
    resumo.push(`${modo}/${n}: ${(r.reduce((t, x) => t + x.s.rodada, 0) / r.length).toFixed(1)} rodadas, ${Math.round(r.reduce((t, x) => t + x.passos, 0) / r.length)} ações`);
  }
  console.log(resumo.join('\n'));
});
