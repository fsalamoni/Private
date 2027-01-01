import test from 'node:test';
import assert from 'node:assert/strict';
import { alcance, caminho, naviosDe, pontos, quemDecide, totalCartas, visao } from '../src/engine/engine.js';
import { decidir } from '../src/engine/ai.js';
import { EU, PASSOS, cenaInicial, jogarLicao, jogarRival, vezDoRival } from '../src/game/tutorial.js';
import { conferir, semente } from './apoio.js';

/** Faz o tutorial inteiro como a tela faz: mesmo cálculo de caminho, uma lição por vez. */
function percorrer(ilha) {
  let s = cenaInicial({});
  const acao = {
    escolherIlha: () => ({ tipo: 'escolherIlha', ilha }),
    rolar: () => ({ tipo: 'rolar' }),
    mover: (p) => {
      const n = naviosDe(s, EU)[0];
      const eu = s.jogadores.find((j) => j.id === EU);
      const m = alcance(s, n.casa, { max: s.turno.pontos + n.vento, cartas: totalCartas(eu.mao) });
      assert.ok(m.has(p.guia(s)), `${p.id}: destino fora do alcance`);
      return { tipo: 'mover', navio: n.id, caminho: caminho(m, p.guia(s)) };
    },
    cavar: () => ({ tipo: 'cavar', navio: naviosDe(s, EU)[0].id, x: 0 }),
    atacar: () => ({ tipo: 'atacar', navio: naviosDe(s, EU)[0].id, alvo: { ilha: s.licao.ilha } }),
    construir: () => ({ tipo: 'construir', item: 'canhao', navio: naviosDe(s, EU)[0].id }),
    enterrar: () => ({ tipo: 'enterrar' }),
    passar: () => ({ tipo: 'passar' }),
  };
  PASSOS.forEach((p, i) => {
    assert.ok(p.texto(s).length > 20);
    if (!p.pronto) return;
    if (p.id === 'rival') {
      const rand = semente(ilha + 1);
      for (let k = 0; k < 200 && !p.pronto(s); k += 1) s = vezDoRival(s) ? jogarRival(s) : jogarLicao(s, i, decidir(visao(s, EU), EU, rand));
    } else {
      assert.throws(() => jogarLicao(s, i, { tipo: 'banco' }), /lição/);
      s = jogarLicao(s, i, acao[p.permite[0]](p));
    }
    assert.ok(p.pronto(s), `lição ${p.id} não terminou`);
    conferir(s);
    if (p.id === 'enterrar') assert.equal(pontos(s, EU), 4);
  });
  assert.equal(quemDecide(s), EU);
}

test('tutorial funciona do começo ao fim em qualquer ilha inicial', () => {
  const ilhas = cenaInicial({}).ilhas.filter((i) => i.caveiras === 1 && !i.dono);
  assert.ok(ilhas.length >= 2);
  ilhas.forEach((i) => percorrer(i.id));
  console.log(`${ilhas.length} ilhas iniciais, ${PASSOS.length} lições`);
});
