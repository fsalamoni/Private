import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { PERSONAGENS } from '../src/game/personagens.js';

const pasta = new URL('../public/modelos/personagens/', import.meta.url);
const OSSOS = ['raiz', 'quadril', 'tronco', 'cabeca', ...['braco', 'antebraco', 'coxa', 'canela'].flatMap((o) => [`${o}_e`, `${o}_d`])].sort();
const ANIMACOES = ['parado', 'andar', 'pular', 'lutar', 'comemorar', 'cavar', 'cair'].sort();
// versão → [sufixo, triângulos, KB, lado da textura]
const VERSOES = [['', 12000, 700, 1024], ['.leve', 2500, 200, 512]];

test('cada personagem tem a versão detalhada e a leve, com o mesmo esqueleto e as mesmas animações', () => {
  assert.equal(readdirSync(pasta).length, PERSONAGENS.length * 2);
  for (const nome of PERSONAGENS) for (const [sufixo, maxTri, maxKb, lado] of VERSOES) {
    const a = `${nome}${sufixo}.glb.gz`;
    const gz = readFileSync(new URL(a, pasta));
    assert.ok(gz.length <= maxKb * 1024, `${a} pesa ${gz.length}`);
    const glb = gunzipSync(gz);
    const n = glb.readUInt32LE(12);
    const j = JSON.parse(glb.subarray(20, 20 + n));
    assert.deepEqual(j.skins[0].joints.map((i) => j.nodes[i].name).sort(), OSSOS, a);
    assert.deepEqual(j.animations.map((x) => x.name).sort(), ANIMACOES, a);
    const partes = j.meshes.flatMap((m) => m.primitives);
    assert.ok(partes.reduce((s, p) => s + j.accessors[p.indices].count / 3, 0) <= maxTri + 10, `${a} tem triângulos demais`);
    assert.equal(j.materials.length, 1, a);
    assert.equal(j.images.length, 1, a);
    assert.notEqual(j.materials[0].alphaMode, 'BLEND', a);
    // largura e altura da textura, lidas do cabeçalho VP8 do WebP embutido
    const v = j.bufferViews[j.images[0].bufferView];
    const img = glb.subarray(20 + n + 8 + (v.byteOffset || 0));
    assert.equal(img.toString('latin1', 8, 15), 'WEBPVP8', a);
    assert.equal(img.readUInt16LE(26) & 0x3fff, lado, a);
    const alto = Math.max(...partes.map((p) => j.accessors[p.attributes.POSITION].max[1]));
    assert.ok(Math.abs(alto - 1) < 0.02, `${a} mede ${alto}`);
  }
});
