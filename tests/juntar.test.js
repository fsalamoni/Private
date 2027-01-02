import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { juntar } from '../src/game/modelos.js';

test('juntar: peças iguais viram uma malha só, no mesmo lugar, e a de material próprio fica', () => {
  const [forma, tinta] = [new BoxGeometry(), new MeshBasicMaterial()];
  const grupo = new Group(); grupo.position.set(5, 0, 0);
  [10, 20].forEach((x) => { const g = new Group(); g.position.x = x; const m = new Mesh(forma, tinta); m.position.y = 3; g.add(m); grupo.add(g); });
  const propria = new Mesh(forma, new MeshBasicMaterial()); grupo.add(propria);
  juntar(grupo);
  const malhas = []; grupo.traverse((o) => { if (o.isMesh) malhas.push(o); });
  assert.equal(malhas.length, 2);
  const junta = malhas.find((m) => m.isInstancedMesh);
  const lugar = [0, 1].map((i) => { const m = new Matrix4(); junta.getMatrixAt(i, m); return new Vector3().setFromMatrixPosition(m).toArray(); });
  assert.deepEqual(lugar, [[10, 3, 0], [20, 3, 0]]);
  assert.equal(propria.parent, grupo);
});
