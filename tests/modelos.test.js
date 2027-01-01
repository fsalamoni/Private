/** Confere o combinado entre os modelos prontos e a cena: nomes, medidas e peso. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Box3 } from 'three';
import { abrir, copia } from '../src/game/modelos.js';

const TETO_KB = { navio: 350, 'navio-mapa': 130, ilhas: 400, pecas: 180 };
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
  assert.ok(triangulos(copia('navio-mapa')) < 9000);
});

test('ilhas e peças existem, apoiam no chão e cabem na casa', () => {
  const grandes = { vulcao: 62, caveira: 40 };
  for (const nome of ['palmeira_a', 'palmeira_b', 'arbusto', 'pedra_a', 'pedra_b', 'pinheiro_neve', 'forte', 'cais', 'mercado', 'cabana', 'farol',
    'vulcao', 'iceberg_a', 'iceberg_b', 'destrocos', 'bau', 'ouro', 'x_marca', 'bala', 'barril', 'rum', 'madeira', 'ferro', 'ancora', 'caveira']) {
    const c = new Box3().setFromObject(copia(nome));
    assert.ok(Math.max(c.max.x - c.min.x, c.max.z - c.min.z) <= (grandes[nome] || 40), `${nome} passa da casa`);
    assert.ok(c.min.y > -3 && c.min.y < 2, `${nome} começa em ${c.min.y}`);
  }
  assert.ok(copia('bau').getObjectByName('bau_tampa').position.y > 4, 'a tampa gira na dobradiça');
  assert.ok(copia('forte').getObjectByName('forte_bandeira'));
});

test('tingir uma cópia não muda a outra', () => {
  const [a, b] = [copia('navio-mapa'), copia('navio-mapa')];
  a.userData.materiais.pintura.color.set('#ff0000');
  assert.notEqual(a.userData.materiais.pintura.color.getHex(), b.userData.materiais.pintura.color.getHex());
});
