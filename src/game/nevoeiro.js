/**
 * Névoa do mapa Névoa com volume: um rolo de bruma em cada casa que quem olha não enxerga, por cima
 * das miniaturas. Quando um navio chega perto, os rolos encolhem e a casa aparece.
 */
import { InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry } from 'three';

const TETO = 1300; // casas do mapa gigantesco
const acaso = (n) => { const v = Math.sin(n * 91.7 + 4.1) * 43758.5453; return v - Math.floor(v); };

export function criarNevoeiro(cena, textura, tom) {
  const geo = new PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const material = new MeshBasicMaterial({ map: textura, transparent: true, depthWrite: false, opacity: 0.27, fog: false });
  material.color = tom; // de noite a bruma escurece junto
  const malha = new InstancedMesh(geo, material, TETO);
  malha.frustumCulled = false; malha.visible = false; malha.renderOrder = 4; malha.count = 0;
  cena.add(malha);
  const no = new Object3D();
  let rolos = []; // { x, z, tam, quer }
  let parado = false;
  return {
    /** `vistas` é o conjunto de casas à vista (null = mapa sem névoa); `lugar(casa)` dá o centro dela na cena. */
    mirar(casas, vistas, lugar) {
      malha.visible = Boolean(vistas);
      if (!vistas) { rolos = []; return; }
      const novo = rolos.length !== casas; // primeira vez: a névoa já está lá
      rolos = Array.from({ length: Math.min(TETO, casas) }, (_, i) => {
        const [x, z] = lugar(i); const quer = vistas.has(i) ? 0 : 1;
        return { x, z, quer, tam: novo ? quer : rolos[i].tam };
      });
      malha.count = rolos.length; parado = false;
    },
    /** `calmo`: a bruma não anda, só abre e fecha. */
    quadro(dt, agora, calmo) {
      if (!malha.visible || (calmo && parado)) return;
      const k = calmo ? 1 : 1 - Math.exp(-dt * 1.6);
      const t = calmo ? 0 : agora;
      rolos.forEach((r, i) => {
        r.tam += (r.quer - r.tam) * k;
        const f = acaso(i) * 6.3;
        no.position.set(r.x + Math.sin(t * 0.25 + f) * 9, 13 + acaso(i + 0.5) * 12, r.z + Math.cos(t * 0.2 + f * 1.7) * 7);
        no.rotation.y = f;
        no.scale.setScalar(r.tam < 0.02 ? 0 : r.tam * (62 + acaso(i + 0.2) * 34));
        no.updateMatrix(); malha.setMatrixAt(i, no.matrix);
      });
      malha.instanceMatrix.needsUpdate = true; parado = true;
    },
    descartar() { geo.dispose(); material.dispose(); malha.dispose(); },
  };
}
