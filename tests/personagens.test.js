import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const pasta = new URL('../public/modelos/personagens/', import.meta.url);
const OSSOS = ['raiz', 'quadril', 'tronco', 'cabeca', ...['braco', 'antebraco', 'coxa', 'canela'].flatMap((o) => [`${o}_e`, `${o}_d`])].sort();
const ANIMACOES = ['parado', 'andar', 'pular', 'lutar', 'comemorar', 'cavar', 'cair'].sort();

test('cada personagem cabe na mesa e traz o mesmo esqueleto e as mesmas animações', () => {
  const arquivos = readdirSync(pasta);
  assert.ok(arquivos.length >= 4);
  for (const a of arquivos) {
    assert.match(a, /^\d\d_[a-z_]+\.glb\.gz$/);
    const gz = readFileSync(new URL(a, pasta));
    assert.ok(gz.length <= 200 * 1024, `${a} pesa ${gz.length}`);
    const glb = gunzipSync(gz);
    const j = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
    assert.deepEqual(j.skins[0].joints.map((n) => j.nodes[n].name).sort(), OSSOS, a);
    assert.deepEqual(j.animations.map((x) => x.name).sort(), ANIMACOES, a);
    const tri = j.meshes.flatMap((m) => m.primitives).reduce((s, p) => s + j.accessors[p.indices].count / 3, 0);
    assert.ok(tri <= 4200, `${a} tem ${tri} triângulos`);
    assert.ok(!j.images && !j.textures, `${a} não leva textura`);
    const alto = Math.max(...j.meshes.flatMap((m) => m.primitives).map((p) => j.accessors[p.attributes.POSITION].max[1]));
    assert.ok(alto > 0.85 && alto < 1.25, `${a} mede ${alto}`);
  }
});
