import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const pasta = new URL('../public/modelos/navios/', import.meta.url);
const NAVIOS = ['01_chalupa', '02_escuna', '03_brigue', '04_fragata', '05_galeao', '06_fantasma', '07_junco', '08_couracado'];
const NOS = ['casco', 'friso', 'conves', 'tombadilho', 'popa', 'bombordo', 'estibordo', 'amurada_b', 'amurada_e', 'boca_b1', 'boca_b2', 'boca_e1', 'boca_e2',
  ...[0, 1, 2].flatMap((n) => [`mastreacao_${n}`, `bandeira_${n}_0`]), 'canhoes_1', 'canhoes_2', 'dano_1', 'dano_2'];
// versão → [sufixo, triângulos com tudo comprado e avariado, KB, lado da textura]
const VERSOES = [['', 14500, 600, 1024], ['.leve', 8500, 230, 512]];

test('cada navio tem a versão detalhada e a leve, com as peças das melhorias e os pontos do combate', () => {
  assert.equal(readdirSync(pasta).length, NAVIOS.length * 2);
  for (const nome of NAVIOS) {
    assert.ok(existsSync(new URL(`../public/navios/${nome}.webp`, import.meta.url)), nome);
    for (const [sufixo, maxTri, maxKb, lado] of VERSOES) {
      const a = `${nome}${sufixo}.glb.gz`;
      const gz = readFileSync(new URL(a, pasta));
      assert.ok(gz.length <= maxKb * 1024, `${a} pesa ${gz.length}`);
      const glb = gunzipSync(gz);
      const n = glb.readUInt32LE(12);
      const j = JSON.parse(glb.subarray(20, 20 + n));
      const no = Object.fromEntries(j.nodes.map((x) => [x.name, x]));
      for (const x of NOS) assert.ok(no[x], `${a} sem ${x}`);

      const tri = (x) => (x.mesh == null ? 0 : j.meshes[x.mesh].primitives.reduce((s, p) => s + j.accessors[p.indices].count / 3, 0))
        + (x.children || []).reduce((s, i) => s + tri(j.nodes[i]), 0);
      // cada mastro comprado acrescenta velas, e as malhas repetidas não pesam de novo
      assert.ok(tri(no.mastreacao_0) < tri(no.mastreacao_1) && tri(no.mastreacao_1) < tri(no.mastreacao_2), a);
      assert.equal(tri(no.canhoes_2), 2 * tri(no.canhoes_1), a);
      const fora = new Set([no.mastreacao_0, no.mastreacao_1, no.canhoes_1, no.dano_1, no.bandeira_0_0, no.bandeira_1_0]);
      const total = j.scenes[0].nodes.map((i) => j.nodes[i]).filter((x) => !fora.has(x)).reduce((s, x) => s + tri(x), 0);
      assert.ok(total <= maxTri, `${a} tem ${total} triângulos`);

      const materiais = new Set(j.materials.map((m) => m.name));
      for (const m of ['figura', 'velame', 'pintura', 'bandeira', 'solido']) assert.ok(materiais.has(m), `${a} sem ${m}`);
      assert.equal(j.images.length, 1, a);
      const v = j.bufferViews[j.images[0].bufferView];
      const img = glb.subarray(20 + n + 8 + (v.byteOffset || 0));
      assert.equal(img.readUInt16LE(26) & 0x3fff, lado, a);

      // o tiro sai para fora do casco, dos dois lados, e o convés fica entre a água e a amurada (Y para cima, bombordo em -Z)
      const p = (x) => no[x].translation || [0, 0, 0];
      assert.ok(p('boca_b1')[2] < p('amurada_b')[2] && p('boca_e1')[2] > p('amurada_e')[2], a);
      assert.ok(p('conves')[1] > 0 && p('conves')[1] < p('amurada_b')[1] + 1.5, `${a} convés em ${p('conves')[1]}, amurada em ${p('amurada_b')[1]}`);
    }
  }
});

test('cada capitão tem o seu casco, escolhido ou pelo lugar na mesa', async () => {
  const { NAVIOS, cascoDe } = await import('../src/game/navios.js');
  const s = { jogadores: [{}, { visual: { casco: 6 } }, { visual: {} }] };
  assert.equal(NAVIOS.length, 8);
  assert.deepEqual(s.jogadores.map((j) => cascoDe(s, j)), [0, 6, 2]);
});
