import test from 'node:test';
import assert from 'node:assert/strict';
import { CAPITAES, EVENTOS, MAPAS, MISSOES, PLACAS_ARQUIPELAGO, TAMANHOS, tamanhoPara } from '../src/engine/extras.js';
import { nomePirata, nomesPiratas } from '../src/engine/nomes.js';
import {
  alcance, aplicar, casasVistas, chanceDe, desenhoDe, forcas, montarMapa, naTempestade, naviosDe, novaPartida, podeBanco, pontos, validarDesenho,
  visao, vizinhas,
} from '../src/engine/engine.js';
import { arena, dar, faces, gente, jogar, semente } from './apoio.js';

const TUDO = { capitaes: true, eventos: true, missoes: true };
const com = (capitao) => ({ capitaes: true, jogadores: gente(3).map((j, i) => ({ ...j, capitao: i ? 'navegador' : capitao })) });
const navio = (s, id) => s.navios.find((n) => n.id === id);

test('placas do Arquipélago: porto em toda ilha, ilha inicial em toda placa e mar sempre navegável', () => {
  PLACAS_ARQUIPELAGO.forEach((p, i) => ['a', 'b'].forEach((f) => {
    const m = montarMapa([{ placa: i, face: f, giro: 0 }], 6, PLACAS_ARQUIPELAGO);
    const portos = m.ilhas.flatMap((x) => x.portos);
    assert.equal(new Set(portos).size, portos.length, `porto dividido na placa ${i}${f}`);
    assert.equal(portos.length, p[f].mapa.join('').split('P').length - 1, `porto solto na placa ${i}${f}`);
    for (const x of m.ilhas) assert.equal(x.portos.length > 0, x.tipo !== 'normal', `ilha sem porto na placa ${i}${f}`);
    assert.ok(m.ilhas.some((x) => x.caveiras === 1));
    assert.equal(p[f].mapa.join('').includes('m'), i >= 4);
  }));
  const rand = semente(9);
  for (let k = 0; k < 2000; k += 1) {
    const d = [0, 1, 2, 3, 4, 5].sort(() => rand() - 0.5).map((placa) => ({ placa, face: rand() < 0.5 ? 'a' : 'b', giro: Math.floor(rand() * 4) }));
    const m = { ...montarMapa(d, 18, PLACAS_ARQUIPELAGO), navios: [] };
    const mar = m.casas.flatMap((v, i) => (v < 0 ? [i] : []));
    assert.equal(alcance(m, mar[0]).size, mar.length);
  }
});

test('partidas inteiras com tudo ligado terminam em todos os mapas', () => {
  const resumo = [];
  for (const mapa of Object.keys(MAPAS)) {
    for (const [modo, n] of [['livre', 2], ['livre', 4], ['livre', 6], ['2x2', 4]]) {
      const r = Array.from({ length: 8 }, (_, k) => jogar(k * 13 + n, n, modo, 2, { mapa, ...TUDO }));
      resumo.push(`${mapa} ${modo}/${n}: ${(r.reduce((t, x) => t + x.s.rodada, 0) / r.length).toFixed(1)} rodadas`);
    }
  }
  console.log(resumo.join('\n'));
});

test('sem opções, a partida é a do manual', () => {
  const s = novaPartida({ jogadores: gente(4) }, semente(1), 0);
  assert.equal(s.mapa, 'classico');
  assert.deepEqual([s.gelo, s.vulcao, s.evento], [[], null, null]);
  assert.ok(s.jogadores.every((j) => j.capitao === null && j.missao === null));
  assert.throws(() => novaPartida({ jogadores: gente(4), mapa: 'lua' }), /Mapa desconhecido/);
});

test('Mar de Gelo: o navio que entra no gelo encalha até o próximo turno', () => {
  const { s, a } = arena({ mapa: 'gelo' });
  assert.ok(s.gelo.length > 10);
  const n = navio(s, a);
  const gelo = vizinhas(s, n.casa).find((c) => s.casas[c] < 0 && !s.navios.some((x) => x.casa === c));
  s.gelo = [gelo];
  assert.equal(alcance(s, n.casa, { max: 6 }).get(gelo).dist, 1);
  assert.ok([...alcance(s, n.casa, { max: 6 }).values()].every((v) => v.de !== gelo), 'o caminho não segue depois do gelo');
  const t = aplicar(s, 'p0', { tipo: 'mover', navio: a, caminho: [gelo] });
  assert.equal(navio(t, a).parado, true);
  assert.throws(() => aplicar(t, 'p0', { tipo: 'mover', navio: a, caminho: [n.casa] }), /encalhou no gelo/);
});

test('Boca do Vulcão: a ilha vale 2 pontos e o 6 na navegação fere quem está encostado', () => {
  const { s, a } = arena({ mapa: 'vulcao' });
  const ilha = s.ilhas[s.vulcao];
  assert.ok(ilha.caveiras >= 2);
  const antes = pontos(s, 'p0');
  ilha.dono = 'p0';
  assert.equal(pontos(s, 'p0'), antes + 2);
  navio(s, a).casa = ilha.portos[0];
  s.fase = 'antes';
  assert.equal(navio(aplicar(s, 'p0', { tipo: 'rolar' }, { rand: faces(5) }), a).vidas, 3);
  assert.equal(navio(aplicar(s, 'p0', { tipo: 'rolar' }, { rand: faces(6) }), a).vidas, 2);
});

test('Névoa: a visão esconde navio distante, mostra o placar e para o navio que esbarra em outro', () => {
  const { s, a, b } = arena({ mapa: 'nevoa' });
  const longe = s.casas.findIndex((v, c) => v < 0 && !casasVistas(s, 'p0').has(c) && !s.navios.some((x) => x.casa === c));
  navio(s, b).casa = longe;
  const v = visao(s, 'p0');
  assert.ok(!v.navios.some((n) => n.id === b));
  assert.equal(v.jogadores[1].frota, 1);
  assert.equal(pontos(v, 'p1'), pontos(s, 'p1'));
  assert.deepEqual(visao(s, null).navios, []);
  // Caminho de dois passos com um navio no segundo: anda um e para, sem erro.
  const [p1, p2] = (() => {
    for (const x of vizinhas(s, navio(s, a).casa)) for (const y of vizinhas(s, x)) {
      if ([x, y].every((c) => s.casas[c] < 0 && !s.navios.some((n) => n.casa === c)) && y !== navio(s, a).casa) return [x, y];
    }
    return [];
  })();
  navio(s, b).casa = p2;
  const t = aplicar(s, 'p0', { tipo: 'mover', navio: a, caminho: [p1, p2] });
  assert.equal(navio(t, a).casa, p1);
  assert.throws(() => aplicar(t, 'p0', { tipo: 'mover', navio: a, caminho: [p2] }), /névoa/);
});

test('capitães: cada poder muda só o que promete', () => {
  let { s, a, b } = arena(com('artilheira'));
  assert.deepEqual(forcas(s, navio(s, a), { navio: b }), [1, 0]);
  const ilha = s.ilhas.find((i) => i.dono === 'p1');
  assert.deepEqual(forcas(s, navio(s, a), { ilha: ilha.id }), [0, 1], 'a Artilheira não soma contra ilhas');

  ({ s, a } = arena(com('guardia')));
  const minha = s.ilhas.find((i) => i.dono === 'p0');
  assert.deepEqual(forcas(s, naviosDe(s, 'p1')[0], { ilha: minha.id }), [0, minha.caveiras + 1]);

  ({ s, a } = arena(com('navegador')));
  s.fase = 'antes';
  assert.equal(aplicar(s, 'p0', { tipo: 'rolar' }, { rand: faces(4) }).turno.pontos, 5);

  ({ s, a } = arena(com('carpinteiro')));
  assert.equal(navio(s, a).mastros, 1);

  ({ s, a, b } = arena(com('abordadora')));
  dar(s, 'p1', { ouro: 1 });
  let t = aplicar(s, 'p0', { tipo: 'atacar', navio: a, alvo: { navio: b } });
  t = aplicar(t, 'p1', { tipo: 'responder', da: {} }, { rand: faces(6, 1, 1) });
  assert.equal(t.jogadores[0].mao.ouro, 1);

  ({ s, a } = arena(com('tempestade')));
  const n = navio(s, a);
  const alvo = vizinhas(s, n.casa).find((c) => s.casas[c] < 0 && !s.navios.some((x) => x.casa === c));
  s.tempestade = s.casas.findIndex((_, c) => { const q = { ...s, tempestade: c }; return naTempestade(q, alvo) && !naTempestade(q, n.casa); });
  assert.equal(navio(aplicar(s, 'p0', { tipo: 'mover', navio: a, caminho: [alvo] }), a).casa, alvo, 'cruza sem cartas');

  ({ s, a } = arena(com('mercador')));
  assert.equal(podeBanco(s, 'p0'), false);
  navio(s, a).casa = s.ilhas.find((i) => i.dono === 'p0').portos[0];
  assert.equal(podeBanco(s, 'p0'), true);
  assert.equal(podeBanco(s, 'p1'), false);

  ({ s, a } = arena(com('cacadora')));
  s.xs = [navio(s, a).casa];
  s.tesouros = ['casco', ...s.tesouros.filter((x, i) => i !== s.tesouros.indexOf('casco'))];
  assert.equal(navio(aplicar(s, 'p0', { tipo: 'cavar', navio: a, x: 0 }), a).vidas, 3);
});

test('eventos: um por rodada a partir da segunda, e os que duram mudam as regras', () => {
  const { s: fim } = jogar(3, 3, 'livre', 2, { eventos: true });
  const vistos = fim.diario.filter((d) => d.tipo === 'evento');
  assert.ok(fim.evento && Object.hasOwn(EVENTOS, fim.evento.id) && vistos.length > 0);

  const { s, a, b } = arena();
  navio(s, a).canhoes = 2;
  s.evento = { id: 'polvora', rodada: 1 };
  assert.equal(chanceDe(s, navio(s, a), { navio: b }), chanceDe({ ...s, evento: null }, { ...navio(s, a), canhoes: 0 }, { navio: b }));
  s.evento = { id: 'patrulha', rodada: 1 };
  const ilha = s.ilhas.find((i) => i.dono === 'p1');
  navio(s, a).casa = ilha.portos[0];
  assert.throws(() => aplicar(s, 'p0', { tipo: 'atacar', navio: a, alvo: { ilha: ilha.id } }), /não pode ser atacado/);
  s.evento = { id: 'calmaria', rodada: 1 };
  s.fase = 'antes';
  assert.equal(aplicar(s, 'p0', { tipo: 'rolar' }, { rand: faces(1, 3, 3) }).turno.pontos, 1);
  s.evento = { id: 'feira', rodada: 1 };
  assert.equal(podeBanco(s, 'p0'), true);
});

test('missões: são secretas, valem 1 ponto e cada capitão faz no máximo duas', () => {
  const nova = novaPartida({ jogadores: gente(3), missoes: true }, semente(2), 0);
  assert.ok(nova.jogadores.every((j) => Object.hasOwn(MISSOES, j.missao.id)));
  const v = visao(nova, 'p0');
  assert.ok(v.jogadores[0].missao && v.jogadores[1].missao === null);

  const { s } = arena({ missoes: true });
  s.jogadores[0].missao = { id: 'fartura', n: 0 };
  dar(s, 'p0', { madeira: 2, ferro: 2, rum: 2, ouro: 7 });
  let t = aplicar(s, 'p0', { tipo: 'enterrar' });
  assert.equal(t.jogadores[0].saque, 2, 'um ponto do ouro enterrado e um da missão');
  assert.deepEqual(t.jogadores[0].missoes, ['fartura']);
  assert.ok(t.jogadores[0].missao && t.jogadores[0].missao.id !== 'fartura');
  t.jogadores[0].missao = { id: 'cacador', n: 2 };
  t = aplicar(t, 'p0', { tipo: 'passar' });
  assert.equal(t.jogadores[0].saque, 3);
  assert.equal(t.jogadores[0].missao, null);
});

test('névoa: o diário não conta o que os navios fazem longe dos seus olhos', () => {
  const { s } = arena({ mapa: 'nevoa' });
  const [eu, rival] = s.jogadores;
  const longe = s.casas.findIndex((v, c) => v < 0 && !casasVistas(s, eu.id).has(c));
  s.diario.push({ seq: 900, tipo: 'construiu', texto: 'x', quem: rival.id, casa: longe }, { seq: 901, tipo: 'construiu', texto: 'y', quem: eu.id, casa: longe });
  const seqs = (id) => visao(s, id).diario.map((d) => d.seq);
  assert.ok(!seqs(eu.id).includes(900) && seqs(eu.id).includes(901));
  assert.ok(seqs(rival.id).includes(900));
});

test('tamanhos: do pequeno ao gigantesco, o mapa sai navegável e a partida termina', () => {
  for (const [t, T] of Object.entries(TAMANHOS)) {
    for (const n of T.capitaes) {
      const { s } = jogar(n + 3, n, 'livre', 2, { tamanho: t, ...TUDO, mapa: n % 2 ? 'gelo' : 'nevoa' });
      assert.equal(s.casas.length, T.placas[0] * T.placas[1] * 36, t);
      assert.equal(s.colunas, T.placas[0] * 6);
      assert.ok(s.fim, `${t} com ${n} termina`);
      assert.equal(new Set(s.ilhas.map((i) => i.nome)).size, s.ilhas.length, `${t}: nenhuma ilha repete nome`);
    }
  }
  assert.throws(() => novaPartida({ jogadores: gente(3), tamanho: 'oceano' }, semente(1), 0), /Tamanho/);
  assert.deepEqual([2, 3, 4, 5, 6].map(tamanhoPara), ['pequeno', 'medio', 'medio', 'grande', 'enorme']);
  // no mapa de 18 linhas, a última linha tem coordenada e vizinhas
  const s = novaPartida({ jogadores: gente(4), tamanho: 'grande' }, semente(2), 0);
  assert.equal(vizinhas(s, 17 * 18).includes(16 * 18), true);
});

test('nomes piratas: cabem no limite, não se repetem e saem iguais com a mesma semente', () => {
  const nomes = nomesPiratas(200, semente(9));
  assert.equal(new Set(nomes).size, 200);
  assert.ok(nomes.every((n) => n.length >= 5 && n.length <= 24), 'de 5 a 24 letras');
  assert.equal(nomePirata(semente(3)), nomePirata(semente(3)));
  assert.ok(!nomesPiratas(3, semente(9), [nomes[0]]).includes(nomes[0]), 'não repete quem já está na mesa');
});

test('editor: o desenho é conferido com frases que apontam o problema', () => {
  const exemplo = desenhoDe(montarMapa([0, 1, 2, 3, 4, 5].map((placa) => ({ placa, face: 'a', giro: 0 })), 18, PLACAS_ARQUIPELAGO));
  assert.equal(validarDesenho(exemplo).vagas, 6);
  const s = novaPartida({ jogadores: gente(4), desenho: exemplo, mapa: 'gelo' }, semente(4), 0);
  assert.equal(s.colunas, 18);
  const troca = (l, c, ch) => exemplo.map((x, i) => (i === l ? x.slice(0, c) + ch + x.slice(c + 1) : x));
  assert.throws(() => validarDesenho(exemplo.slice(1)), /12 linhas/);
  assert.throws(() => validarDesenho(troca(0, 0, 'X')), /letras da legenda/);
  assert.throws(() => validarDesenho(troca(0, 4, 'P')), /não encosta/);
  assert.throws(() => validarDesenho(troca(0, 1, '.')), /sem porto/);
  const vazio = Array(12).fill('.'.repeat(12));
  assert.throws(() => validarDesenho(vazio), /duas ilhas de 1 caveira/);
  assert.throws(() => novaPartida({ jogadores: gente(4), desenho: ['.1P......P1.', ...vazio.slice(1)] }), /para todos os capitães/);
  assert.equal(Object.keys(CAPITAES).length, 8);
});

test('Névoa: mover só revela navio na casa vizinha, nunca em casa distante', () => {
  const { s, a, b } = arena({ mapa: 'nevoa' });
  const aqui = navio(s, a).casa;
  const longe = s.casas.findIndex((v, c) => v < 0 && !casasVistas(s, 'p0').has(c) && !s.navios.some((x) => x.casa === c));
  navio(s, b).casa = longe;
  const ir = (caminho) => () => aplicar(s, 'p0', { tipo: 'mover', navio: a, caminho });
  // Mesma frase com ou sem navio na casa distante, e o caminho que salta para lá não é aceito pela metade.
  assert.throws(ir([longe]), /não passa por aí/);
  const perto = vizinhas(s, aqui).find((c) => s.casas[c] < 0 && !s.navios.some((n) => n.casa === c));
  assert.throws(ir([perto, longe]), /não passa por aí/);
  navio(s, b).casa = perto;
  assert.throws(ir([perto]), /surgiu da névoa/);
});

test('névoa: naufrágio longe dos olhos não chega ao diário, mas quem afundou fica sabendo', () => {
  const { s } = arena({ mapa: 'nevoa' });
  const [eu, rival, outro] = s.jogadores;
  const longe = s.casas.findIndex((v, c) => v < 0 && !casasVistas(s, eu.id).has(c));
  s.diario.push({ seq: 900, tipo: 'afundou', texto: 'x', quem: rival.id, por: outro.id, casa: longe }, { seq: 901, tipo: 'afundou', texto: 'y', quem: rival.id, por: eu.id, casa: longe });
  const seqs = visao(s, eu.id).diario.map((d) => d.seq);
  assert.ok(!seqs.includes(900) && seqs.includes(901));
  assert.ok(!visao(s, null).diario.some((d) => d.seq === 900));
});

test('proposta tem teto por turno', () => {
  let { s } = arena();
  dar(s, 'p0', { madeira: 1 });
  const propor = () => aplicar(s, 'p0', { tipo: 'propor', para: 'p1', da: { madeira: 1 }, quer: {} });
  for (let i = 0; i < 6; i += 1) s = aplicar(propor(), 'p1', { tipo: 'responder' });
  assert.throws(propor, /propostas demais/);
});

test('tempo esgotado durante a escolha de ilhas diz por que a partida não acaba', () => {
  const s = novaPartida({ jogadores: gente(3), minutos: 1 }, semente(5), 0);
  const fim = (agora) => () => aplicar(s, 'p0', { tipo: 'tempoEsgotado' }, { agora });
  assert.throws(fim(59000), /ainda não acabou/);
  assert.throws(fim(61000), /depois da escolha/);
});

test('X de tesouro nunca cai no miolo de ilha desenhada no editor', () => {
  const mar = '.'.repeat(12);
  const ilha = '...nnnnn....';
  const desenho = ['.1P......P1.', mar, mar, ilha, ilha, ilha, ilha, ilha, mar, mar, mar, mar];
  for (let seed = 1; seed <= 150; seed += 1) {
    const s = novaPartida({ jogadores: gente(2), desenho }, semente(seed), 0);
    for (const x of s.xs) assert.ok(s.casas[x] < 0 || vizinhas(s, x).some((v) => s.casas[v] < 0), `X preso em terra (semente ${seed})`);
  }
});

test('ilha cedida por aliado muda de dono mas não conta como ilha conquistada', () => {
  let { s, a } = arena();
  s.equipes = 2;
  s.jogadores[1].equipe = s.jogadores[0].equipe;
  const ilha = s.ilhas.find((i) => i.dono === 'p1' && i.portos.length);
  navio(s, a).casa = ilha.portos[0];
  s = aplicar(s, 'p0', { tipo: 'pedirIlha', ilha: ilha.id });
  s = aplicar(s, 'p1', { tipo: 'responder', aceita: true });
  assert.equal(s.ilhas[ilha.id].dono, 'p0');
  assert.equal(s.diario.at(-1).tipo, 'conquista');
  assert.ok(!s.feitos.p0?.ilhas);
});
