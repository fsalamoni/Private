/** Confere o combinado entre os modelos prontos e a cena: nomes, medidas e peso. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { abrir, copia } from '../src/game/modelos.js';

globalThis.self ??= globalThis; // o leitor de figuras do three.js procura a janela do navegador
const TETO_KB = { navio: 350, 'navio-mapa': 200, figuras: 600, ilhas: 320, pecas: 130, cenario: 500 };
for (const [nome, teto] of Object.entries(TETO_KB)) {
  const b = await readFile(new URL(`../public/modelos/${nome}.glb.gz`, import.meta.url));
  test(`${nome} cabe em ${teto} KB`, () => assert.ok(b.length < teto * 1024, `${Math.round(b.length / 1024)} KB`));
  await abrir(nome, b);
}
const triangulos = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += m.geometry.index.count / 3; }); return n; };

test('navios têm as peças que a cena liga e desliga', () => {
  for (const nome of ['navio', 'navio-mapa']) {
    const n = copia(nome);
    const nomes = n.children.map((o) => o.name);
    for (const p of ['casco', 'mastreacao_0', 'mastreacao_1', 'mastreacao_2', 'canhoes_1', 'canhoes_2', 'dano_1', 'dano_2',
      'bandeira_0_0', 'bandeira_1_0', 'bandeira_2_0', 'bandeira_2_1', 'popa', 'bombordo', 'estibordo']) assert.ok(nomes.includes(p), `${nome}: falta ${p}`);
    assert.deepEqual(Object.keys(n.userData.materiais).sort(), ['bandeira', 'pintura', 'vela']);
    const c = new Box3().setFromObject(n.getObjectByName('casco'));
    assert.ok(c.min.y < -2.5 && c.min.y > -3.6, `quilha em ${c.min.y}`);
    const tudo = new Box3().setFromObject(n);
    assert.ok(tudo.max.y > 28 && tudo.max.y < 33, `topo em ${tudo.max.y}`);
    assert.ok(n.getObjectByName('bombordo').position.z < 0 && n.getObjectByName('estibordo').position.z > 0);
  }
  assert.ok(triangulos(copia('navio-mapa')) < 15000);
});

test('ilhas e peças existem, apoiam no chão e cabem na casa', () => {
  const grandes = { vulcao: 62, caveira: 40 };
  for (const nome of ['palmeira_a', 'palmeira_b', 'arbusto', 'pedra_a', 'pedra_b', 'pinheiro_neve', 'forte', 'cais', 'mercado', 'cabana', 'farol',
    'vulcao', 'iceberg_a', 'iceberg_b', 'destrocos', 'bau', 'ouro', 'x_marca', 'bala', 'barril', 'rum', 'madeira', 'ferro', 'ancora', 'caveira',
    'cranio', 'placa', 'cerca', 'moita', 'capim', 'samambaia', 'bananeira', 'pedrinha']) {
    const c = new Box3().setFromObject(copia(nome));
    assert.ok(Math.max(c.max.x - c.min.x, c.max.z - c.min.z) <= (grandes[nome] || 40), `${nome} passa da casa`);
    assert.ok(c.min.y > -3 && c.min.y < 2, `${nome} começa em ${c.min.y}`);
  }
  assert.ok(copia('bau').getObjectByName('bau_tampa').position.y > 4, 'a tampa gira na dobradiça');
  assert.ok(copia('forte').getObjectByName('forte_bandeira'));
});

test('o cenário tem as peças, as medidas e as partes que se mexem', () => {
  // nome: [maior lado no chão, altura], em unidades da cena (1 casa = 40)
  const medidas = { rosa_ventos: [120.1, 4.1], kraken_tentaculo_a: [40, 45], kraken_tentaculo_b: [40, 35], rocha_caveira: [100, 72], navio_fantasma: [90, 50],
    recife_a: [60, 13], recife_b: [60, 16], moldura_canto: [36.1, 14.1], moldura_trecho: [40.1, 10.1], canhao_mesa: [40, 16], luneta: [40, 5.5],
    mapa_pergaminho: [60, 6.5], moedas: [12, 12], lanterna: [12, 21], gaivota: [8.1, 1], barbatana: [13, 6.1], bote: [20, 4.5], boia_barril: [12, 5], garrafa: [6, 5] };
  for (const [nome, [lado, alto]] of Object.entries(medidas)) {
    const c = new Box3().setFromObject(copia(nome));
    const t = c.getSize(new Vector3());
    assert.ok(Math.max(t.x, t.z) <= lado, `${nome} tem ${Math.max(t.x, t.z)} de lado`);
    assert.ok(c.max.y <= alto && c.max.y > alto * 0.8, `${nome} tem ${c.max.y} de altura`);
    assert.ok(triangulos(copia(nome)) < 6000, `${nome} pesa ${triangulos(copia(nome))} triângulos`);
  }
  const trecho = new Box3().setFromObject(copia('moldura_trecho'));
  assert.ok(Math.abs(trecho.max.x - trecho.min.x - 40) < 0.1, 'o trecho emenda de 40 em 40');
  for (const [dono, parte] of [['rosa_ventos', 'rosa_agulha'], ['gaivota', 'asa_e'], ['gaivota', 'asa_d']]) assert.ok(copia(dono).getObjectByName(parte), `${dono}: falta ${parte}`);
  const luzes = [];
  copia('lanterna').traverse((o) => { if (o.isMesh) luzes.push(o.material.name); });
  assert.ok(luzes.includes('luz'));
});

test('o cenário usa as figuras a tinta, uma vez só para todos os arquivos', () => {
  const deles = ['forte', 'bau', 'rosa_ventos'].map((n) => { let m; copia(n).traverse((o) => { if (o.material?.name === 'traco') { m = o.material; assert.ok(o.geometry.attributes.uv, `${n} sem figura`); } }); return m; });
  assert.ok(deles[0] && deles.every((m) => m === deles[0]));
});

test('tingir uma cópia não muda a outra', () => {
  const [a, b] = [copia('navio-mapa'), copia('navio-mapa')];
  a.userData.materiais.pintura.color.set('#ff0000');
  assert.notEqual(a.userData.materiais.pintura.color.getHex(), b.userData.materiais.pintura.color.getHex());
});
