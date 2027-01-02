import test from 'node:test';
import assert from 'node:assert/strict';
import { aplicar, centro, chanceDe, distancia, emHex, empateDoAtaque, forcas, montarMapa, naTempestade, naviosDe, novaPartida, podePagar, quemDecide, visao, vizinhas } from '../src/engine/engine.js';
import { decidir } from '../src/engine/ai.js';
import { CUSTOS } from '../src/engine/data.js';
import { chance, chanceDaBatalha, custosDe, ehManual, lerRegras, limitesDe, MANUAL, mudancas } from '../src/engine/regras.js';
import { semente } from './apoio.js';

const gente = (n, ia) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, nome: `P${i}`, cor: 'jade', ia, nivel: 3 }));
const nova = (regras, mais = {}) => novaPartida({ jogadores: gente(4, true), regras, ...mais }, semente(3), 0);
/** Joga com a IA até alguém vencer, conferindo cada estado. */
function ateOFim(s, rand, olhar = () => {}) {
  for (let k = 0; !s.fim; k += 1) {
    assert.ok(k < 20000, 'a partida precisa acabar');
    const id = quemDecide(s);
    s = aplicar(s, id, decidir(visao(s, id), id, rand), { rand });
    olhar(s);
  }
  return s;
}

test('sem regras, vale o manual, e partida antiga não precisa do campo', () => {
  assert.ok(ehManual() && ehManual(null) && ehManual(nova().regras));
  assert.deepEqual(mudancas(null), []);
  assert.equal(nova().grade, undefined);
  const { regras, ...antiga } = nova();
  assert.equal(custosDe(antiga), CUSTOS);
  assert.deepEqual(limitesDe(antiga), regras.limites);
});

test('regra que veio errada é recusada com uma frase', () => {
  assert.throws(() => lerRegras({ dados: 'x' }), /desconhecida/);
  assert.throws(() => lerRegras({ grade: 'toString' }), /desconhecida/);
  assert.throws(() => lerRegras({ custos: { navio: { ouro: 10 } } }), /0 a 9/);
  assert.throws(() => lerRegras({ custos: { vida: { ouro: 0 } } }), /pelo menos 1 carta/);
  assert.throws(() => lerRegras({ limites: { navios: 0 } }), /navios vai de 1 a 6/);
  assert.throws(() => lerRegras({ limites: { canhoes: 1.5 } }), /canhões/);
  assert.throws(() => lerRegras([]), /inválidas/);
  assert.equal(lerRegras({ invasor: 1 }).invasor, undefined);
});

test('preço e limite trocados valem para pagar, construir e nascer', () => {
  const regras = { custos: { ...MANUAL.custos, mastro: { ouro: 1 } }, limites: { ...MANUAL.limites, mastros: 1, vidas: 5 } };
  let s = nova(regras);
  while (s.fase === 'escolha') s = aplicar(s, quemDecide(s), { tipo: 'escolherIlha', ilha: s.ilhas.find((i) => i.caveiras === 1 && !i.dono).id }, { rand: semente(1) });
  const id = quemDecide(s);
  const eu = s.jogadores.find((j) => j.id === id);
  const n = naviosDe(s, id)[0];
  assert.equal(n.vidas, 5);
  eu.mao = { madeira: 0, ferro: 0, rum: 0, ouro: 2 };
  assert.ok(podePagar(s, eu.mao, 'mastro') && !podePagar({}, eu.mao, 'mastro'));
  s = aplicar(s, id, { tipo: 'construir', item: 'mastro', navio: n.id });
  assert.equal(s.jogadores.find((j) => j.id === id).mao.ouro, 1);
  assert.throws(() => aplicar(s, id, { tipo: 'construir', item: 'mastro', navio: n.id }), /limite/);
  assert.deepEqual(mudancas(regras), ['Mastro custa 1 Ouro', 'Até 1 mastro por navio', 'Até 5 vidas por navio']);
});

test('chance por dados: confere com todas as rolagens possíveis', () => {
  const rolar = (n) => (n ? rolar(n - 1).flatMap((m) => [1, 2, 3, 4, 5, 6].map((d) => Math.max(m, d))) : [0]);
  for (let a = 1; a <= 3; a += 1) {
    for (let d = 1; d <= 3; d += 1) {
      const [x, y] = [rolar(a), rolar(d)];
      let ganha = 0; let empata = 0;
      for (const i of x) for (const j of y) { if (i > j) ganha += 1; else if (i === j) empata += 1; }
      assert.ok(Math.abs(chance(a, d, { dados: true, empate: false }) - ganha / (x.length * y.length)) < 1e-12);
      assert.ok(Math.abs(chance(a, d, { dados: true }) - (ganha + empata) / (x.length * y.length)) < 1e-12);
    }
  }
  assert.ok(Math.abs(chance(0, 0) - 21 / 36) < 1e-12 && Math.abs(chance(0, 0, { empate: false }) - 15 / 36) < 1e-12);
});

test('quantos dados cada lado rola', () => {
  const caso = (dados, canhoes, caveiras) => {
    const s = nova({ dados });
    const ilha = s.ilhas.find((i) => i.caveiras === caveiras);
    return forcas(s, { dono: 'p0', canhoes }, { ilha: ilha.id });
  };
  assert.deepEqual([0, 1, 2].map((c) => caso('soma', c, 3)), [[1, 3], [2, 3], [3, 3]]);
  assert.deepEqual([0, 1, 2, 3].map((c) => caso('porCanhao', c, 1)), [[1, 1], [1, 1], [2, 1], [3, 1]]);
  assert.deepEqual(caso('bonus', 2, 3), [2, 3]);
});

test('hexágono: vizinhança de mão dupla, distância certa e Tempestade de 7 casas', () => {
  const s = nova({ grade: 'hexagonal' });
  assert.ok(emHex(s));
  s.casas.forEach((_, a) => {
    for (const b of vizinhas(s, a)) {
      assert.ok(vizinhas(s, b).includes(a));
      const [[x, y], [u, v]] = [centro(s, a), centro(s, b)];
      assert.ok(Math.abs(Math.hypot(x - u, y - v) - 1) < 1e-9, 'vizinha fica a 1 passo do centro');
      assert.equal(distancia(s, a, b), 1);
    }
  });
  const meio = 5 * s.colunas + 5;
  assert.equal(vizinhas(s, meio).length, 6);
  s.tempestade = meio;
  assert.equal(s.casas.filter((_, c) => naTempestade(s, c)).length, 7);
  // distância conferida por busca casa a casa
  let onda = [meio]; const passos = new Map([[meio, 0]]);
  while (onda.length) onda = onda.flatMap((a) => vizinhas(s, a).filter((b) => !passos.has(b) && passos.set(b, passos.get(a) + 1)));
  for (const [c, d] of passos) assert.equal(distancia(s, meio, c), d);
});

test('hexágono: a barreira de baixo fecha os dois lados da casa', () => {
  const m = montarMapa([{ placa: 0, face: 'a', giro: 0 }], 6, undefined, undefined, 'hexagonal');
  assert.equal(m.muros.length, 4); // duas barreiras na placa, dois lados cada
});

test('vento: metade das direções leva o empate, e a chance mostrada acompanha', () => {
  const s = nova({ grade: 'hexagonal', dados: 'soma', empate: 'vento' });
  const meio = 5 * s.colunas + 5;
  s.navios = [{ id: 1, dono: 'p0', casa: meio, canhoes: 0 }, { id: 2, dono: 'p1', casa: 0, canhoes: 0 }];
  for (let dado = 1; dado <= 6; dado += 1) {
    s.turno.dado = dado;
    const favor = vizinhas(s, meio).filter((c) => { s.navios[1].casa = c; return empateDoAtaque(s, s.navios[0], { navio: 2 }); });
    assert.equal(favor.length, 3);
    s.navios[1].casa = favor[0];
    assert.equal(chanceDe(s, s.navios[0], { navio: 2 }), chance(1, 1, { dados: true }));
  }
});

test('todas as combinações chegam ao fim, e o diário conta a batalha como ela foi', () => {
  for (const grade of ['quadrada', 'hexagonal']) {
    for (const [dados, empate] of [['bonus', 'defesa'], ['soma', 'vento'], ['porCanhao', 'defesa'], ['soma', 'ataque']]) {
      const regras = { grade, dados, empate, limites: { ...MANUAL.limites, canhoes: 3 } };
      const rand = semente(11);
      let batalhas = 0; let visto = 0;
      ateOFim(novaPartida({ jogadores: gente(4, true), regras, capitaes: true, eventos: true, missoes: true }, rand, 0), rand, (s) => {
        for (const d of s.diario.filter((x) => x.seq > visto && x.tipo === 'batalha')) {
          batalhas += 1;
          const [a, b] = [d.ataque[0] + d.ataque[1], d.defesa[0] + d.defesa[1]];
          assert.equal(d.venceu, a > b || (a === b && d.empate === 'ataque'));
          assert.equal(Boolean(d.rolagem), dados !== 'bonus');
          if (d.rolagem) assert.deepEqual(d.rolagem.map((l) => Math.max(...l)), [a, b]);
          assert.ok(chanceDaBatalha(d) > 0 && chanceDaBatalha(d) < 1);
        }
        visto = s.seq;
      });
      assert.ok(batalhas > 3);
    }
  }
});
