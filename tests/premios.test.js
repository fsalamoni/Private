import { existsSync } from 'node:fs';
import test from 'node:test';
import { peleDe } from '../src/game/dados.js';
import assert from 'node:assert/strict';
import { aplicar, novaPartida, quemDecide, visao } from '../src/engine/engine.js';
import { decidir } from '../src/engine/ai.js';
import {
  BANDEIRAS, CASCOS, CONQUISTAS, DADOS, VELAS, conquistasDe, feitosDaPartida, somarFeitos, temporadaAnterior, temporadaDe, visualValido,
} from '../src/engine/premios.js';
import { NAVIOS } from '../src/game/navios.js';
import { montarFita, quadro } from '../src/engine/replay.js';
import { gente, semente } from './apoio.js';

/** Joga até o fim chamando `passo(antes, depois)` a cada ação. */
function ateOFim(seed, n, passo) {
  const rand = semente(seed);
  let s = novaPartida({ jogadores: gente(n) }, rand, 0);
  passo(null, s);
  while (!s.fim) {
    const id = quemDecide(s);
    const depois = aplicar(s, id, decidir(visao(s, id), id, rand), { rand, agora: 0 });
    passo(s, depois);
    s = depois;
  }
  return s;
}

test('fita do replay refaz a partida inteira sem revelar mão nem baralho', () => {
  const fita = [];
  const reais = [];
  ateOFim(77, 4, (a, b) => { fita.push(quadro(a, b)); const { feitos, ...r } = visao(b, null); reais.push(r); });
  const texto = JSON.stringify(fita);
  const vistas = montarFita(JSON.parse(texto));
  assert.deepEqual(vistas, JSON.parse(JSON.stringify(reais)));
  assert.ok(!texto.includes('"baralho"') && !texto.includes('"tesouros"'));
  assert.ok(vistas.every((v) => v.jogadores.every((j) => j.mao === null)));
  console.log(`fita: ${fita.length} quadros, ${Math.round(texto.length / 1024)} KB`);
});

test('feitos contam o que aconteceu, para quem fez', () => {
  let soma;
  for (let k = 0; k < 12; k += 1) {
    const visto = { afundou: 0, tesouro: 0 };
    const s = ateOFim(k + 5, 3, (a, b) => {
      for (const d of b.diario.filter((x) => x.seq > (a?.seq || 0))) {
        if (d.tipo === 'afundou' && d.por) visto.afundou += 1;
        if (d.tipo === 'tesouro') visto.tesouro += 1;
      }
    });
    const f = s.jogadores.map((j) => feitosDaPartida(s, j.id));
    assert.equal(f.reduce((t, x) => t + x.afundados, 0), visto.afundou);
    assert.equal(f.reduce((t, x) => t + x.tesouros, 0), visto.tesouro);
    assert.equal(f.reduce((t, x) => t + x.vitorias, 0), 1);
    soma = somarFeitos(soma, f[0]);
  }
  assert.equal(soma.partidas, 12);
  assert.ok(conquistasDe(soma).some((c) => c.id === 'viagem'));
});

test('o dado escolhido é livre; inventado ou em branco fica ausente', () => {
  assert.equal(visualValido({ dado: 'safira' }, {}).dado, 'safira');
  for (const dado of ['__proto__', 'diamante', '', null]) assert.ok(!('dado' in visualValido({ dado }, {})));
  const s = { jogadores: [{ id: 'a', visual: { dado: 'gelo' } }, { id: 'b' }] };
  assert.deepEqual([peleDe(s, 'a', 'atacar'), peleDe(s, 'b', 'atacar'), peleDe(s, null, 'defender')], ['gelo', 'sangue', 'obsidiana']);
  for (const id of Object.keys(DADOS)) assert.ok(existsSync(new URL(`../public/dados/${id}.webp`, import.meta.url)), id);
});

test('casco: vale de 0 a 7; o resto fica ausente e usa o lugar na mesa', () => {
  assert.equal(CASCOS, NAVIOS.length);
  for (const casco of [0, 7]) assert.equal(visualValido({ casco }, {}).casco, casco);
  for (const casco of [8, -1, 1.5, '3', null, undefined]) assert.ok(!('casco' in visualValido({ casco }, {})));
});

test('visual bloqueado ou inventado volta ao padrão; todo prêmio aponta para conquista real', () => {
  assert.deepEqual(visualValido({ vela: 'dourada', bandeira: '__proto__' }, {}), { vela: 'lona', bandeira: 'caveira' });
  assert.deepEqual(visualValido({ vela: 'dourada', bandeira: 'sabres' }, { torneios: 1, vitorias: 1 }), { vela: 'dourada', bandeira: 'sabres' });
  for (const v of [...Object.values(VELAS), ...Object.values(BANDEIRAS)]) assert.ok(!v.pede || CONQUISTAS.some((c) => c.id === v.pede), v.nome);
});

test('temporada vira no horário de Brasília', () => {
  assert.equal(temporadaDe(Date.UTC(2027, 1, 1, 2, 59)), '2027-01');
  assert.equal(temporadaDe(Date.UTC(2027, 1, 1, 3, 1)), '2027-02');
  assert.equal(temporadaAnterior('2027-01'), '2026-12');
});
