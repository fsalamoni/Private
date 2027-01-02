/**
 * Desenho dos dados que rolam no mapa. Fica em uma cena à parte, pintada por cima da Cena3D com a mesma
 * câmera: nenhum mastro ou morro corta o dado, e a vista de cima e a Vista 3D funcionam do mesmo jeito.
 * As fotos das pedras (DADOS, em premios.js) são as do OmniDice do Flavio; o lance vem de dados.js.
 */
import {
  CanvasTexture, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Plane, PlaneGeometry, Quaternion,
  Raycaster, RingGeometry, Scene, Sprite, SpriteMaterial, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { DADOS } from '../engine/premios.js';
import { fotoDado, lancar, PAPEIS } from './dados.js';
import { tocar } from './som.js';

const PINTAS = { 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const ORDEM = [2, 5, 3, 4, 1, 6]; // número em cada lado da caixa do three: +x, -x, +y, -y, +z, -z (o mesmo de FACE em dados.js)
const T = 192;

function caveira(x, cor, furo) {
  x.save(); x.translate(T / 2, T / 2); x.scale(T / 100, T / 100);
  x.strokeStyle = cor; x.fillStyle = cor; x.lineCap = 'round'; x.lineWidth = 7;
  x.beginPath(); x.moveTo(-25, 12); x.lineTo(25, 30); x.moveTo(25, 12); x.lineTo(-25, 30); x.stroke();
  [[-27, 9], [-28, 15], [27, 9], [28, 15], [-27, 33], [-28, 27], [27, 33], [28, 27]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 4.6, 0, 7); x.fill(); });
  x.beginPath(); x.arc(0, -8, 20, 0, 7); x.fill(); x.fillRect(-10.500, 4, 21, 14);
  x.fillStyle = furo;
  x.beginPath(); x.arc(-8, -7, 5.6, 0, 7); x.arc(8, -7, 5.6, 0, 7); x.fill();
  x.beginPath(); x.moveTo(0, 0); x.lineTo(-3.500, 6); x.lineTo(3.500, 6); x.fill();
  x.fillRect(-5, 11, 1.800, 7); x.fillRect(3.200, 11, 1.800, 7);
  x.restore();
}

/** Pinta uma face: `relevo` desenha só a altura (claro = alto), para as pintas ficarem cavadas. */
function pintar(x, n, pele, foto, relevo) {
  x.globalAlpha = 1;
  x.fillStyle = relevo ? '#fff' : pele.fundo;
  x.fillRect(0, 0, T, T);
  if (foto && !relevo) { // cada face pega um pedaço da pele
    const k = foto.width / 2;
    x.drawImage(foto, (n % 2) * k, n > 3 ? k : 0, k, k, 0, 0, T, T);
    const g = x.createRadialGradient(T / 2, T / 2, T * 0.35, T / 2, T / 2, T * 0.72);
    g.addColorStop(0, 'rgb(0 0 0 / 0)'); g.addColorStop(1, 'rgb(0 0 0 / .22)');
    x.fillStyle = g; x.fillRect(0, 0, T, T);
  }
  if (n === 1) { caveira(x, relevo ? '#555' : pele.um, relevo ? '#fff' : pele.fundo); return; }
  PINTAS[n].forEach((i) => {
    const a = T * (0.26 + (i % 3) * 0.24); const b = T * (0.26 + Math.floor(i / 3) * 0.24);
    if (!relevo) { x.fillStyle = 'rgb(0 0 0 / .35)'; x.beginPath(); x.arc(a, b, T * 0.098, 0, 7); x.fill(); }
    x.fillStyle = relevo ? '#444' : pele.pinta; x.beginPath(); x.arc(a, b, T * 0.086, 0, 7); x.fill();
  });
}

const folha = (lado = T) => { const c = document.createElement('canvas'); c.width = lado; c.height = lado; return [c, c.getContext('2d')]; };

/**
 * `camera` devolve a câmera em uso; `aoBater(x, z, forca)` avisa a cena de cada batida no chão, para a água reagir.
 */
export function criarDados(render, canvas, camera, aoBater = () => {}) {
  const cena = new Scene();
  cena.add(new HemisphereLight('#f4fbff', '#3a4a58', 1.9));
  const sol = new DirectionalLight('#fff4dc', 2.6); sol.position.set(-60, 120, 70);
  const contra = new DirectionalLight('#9fd6ff', 1.1); contra.position.set(80, 50, -90);
  cena.add(sol, contra);
  const geo = new RoundedBoxGeometry(1, 1, 1, 4, 0.14);
  const lixo = [geo];

  const peles = {};
  const pele = (nome) => (peles[nome] ??= (() => {
    const p = DADOS[nome];
    const faces = ORDEM.map((n) => {
      const [c, x] = folha(); const [r, y] = folha();
      const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
      pintar(x, n, p); pintar(y, n, p, null, true);
      const bumpMap = new CanvasTexture(r);
      const m = new MeshPhysicalMaterial({ map, bumpMap, bumpScale: 2.5, roughness: p.aspero, metalness: p.metal, clearcoat: 0.7, clearcoatRoughness: 0.22 });
      lixo.push(map, bumpMap, m);
      return { n, x, map, m };
    });
    const foto = new Image();
    foto.onload = () => faces.forEach((f) => { pintar(f.x, f.n, p, foto); f.map.needsUpdate = true; });
    foto.src = fotoDado(nome); // sem a foto vale a cor lisa
    return faces.map((f) => f.m);
  })());
  /** Deixa as peles desta mesa prontas na placa de vídeo, para o primeiro lance não engasgar. */
  function preparar(nomes) {
    const novas = nomes.filter((n) => !peles[n]);
    if (!novas.length) return;
    const mostra = new Group().add(...novas.map((n) => new Mesh(geo, pele(n))));
    cena.add(mostra); render.compile(cena, camera()); cena.remove(mostra);
  }

  const geoSombra = new PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2);
  const geoAro = new RingGeometry(0.84, 0.98, 40).rotateX(-Math.PI / 2);
  const [cs, xs] = folha(64);
  const gs = xs.createRadialGradient(32, 32, 6, 32, 32, 31);
  gs.addColorStop(0, 'rgb(0 8 14 / .75)'); gs.addColorStop(0.5, 'rgb(0 8 14 / .5)'); gs.addColorStop(1, 'rgb(0 8 14 / 0)');
  xs.fillStyle = gs; xs.fillRect(0, 0, 64, 64);
  const texSombra = new CanvasTexture(cs);
  lixo.push(geoSombra, geoAro, texSombra);

  const placas = {};
  const placa = (n, papel) => (placas[papel + n] ??= (() => { // plaquinha com a função e o número, para quem não quer contar pintas
    const [c, x] = folha(160); c.height = 96;
    const { cor, d } = PAPEIS[papel];
    x.fillStyle = '#0a1822'; x.strokeStyle = cor; x.lineWidth = 6;
    x.beginPath(); x.roundRect(5, 5, 150, 86, 43); x.fill(); x.stroke();
    x.fillStyle = '#fff3d6'; x.font = '800 62px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 112, 52);
    x.translate(24, 22); x.scale(2.2, 2.2); x.fillStyle = cor; x.fill(new Path2D(d), 'evenodd');
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; lixo.push(t);
    return t;
  })());

  // ---------------------------------------------------------------- onde cai
  const raio = new Raycaster(); const plano = new Plane(new Vector3(0, 1, 0), 0);
  /** Ponto do chão sob um ponto do canvas, em pixels. */
  function chao(x, y) {
    const cam = camera();
    raio.setFromCamera(new Vector2((x / canvas.clientWidth) * 2 - 1, 1 - (y / canvas.clientHeight) * 2), cam);
    return raio.ray.intersectPlane(plano, new Vector3());
  }
  const naTela = (x, z) => { const v = new Vector3(x, 0, z).project(camera()); return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight]; };
  /** Pedaço do canvas que a pessoa está vendo: com o mapa ampliado, o resto está rolado para fora. */
  function visivel() {
    const c = canvas.getBoundingClientRect();
    const p = canvas.closest('.palco')?.getBoundingClientRect() || c;
    return [Math.max(0, p.left - c.left), Math.max(0, p.top - c.top), Math.min(c.width, p.right - c.left), Math.min(c.height, p.bottom - c.top)];
  }
  /** Lugar mais vazio à vista: longe dos pontos de `evitar` ([x, z, peso], quanto maior o peso mais longe). */
  function vaga([x0, y0, x1, y1], lado, evitar, dentro, borda) {
    const pontos = evitar.map(([x, z, peso]) => [...naTela(x, z), peso]);
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const m = lado * borda;
    let melhor = null;
    for (let i = 0; i < 9; i += 1) for (let k = 0; k < 9; k += 1) {
      const x = x0 + m + ((x1 - x0 - 2 * m) * i) / 8; const y = y0 + m + ((y1 - y0 - 2 * m) * k) / 8;
      const folga = Math.min(3 * lado, ...pontos.map(([a, b, peso]) => Math.hypot(a - x, b - y) / peso));
      const o = chao(x, y);
      const nota = folga - Math.hypot(x - cx, y - cy) * 0.12 - (o && dentro(o.x, o.z) ? 0 : 1e4);
      if (!melhor || nota > melhor.nota) melhor = { nota, x, y };
    }
    return [melhor.x, melhor.y];
  }

  // ---------------------------------------------------------------- lance
  let lance = null;
  const q = new Quaternion();
  function limpar() {
    if (!lance) return;
    cena.remove(lance.grupo);
    lance.dados.forEach((d) => { d.sombra.material.dispose(); d.aro.material.dispose(); d.ficha.material.dispose(); });
    lance = null;
  }
  /** Prende o conjunto ao ponto escolhido da tela, com o lado do dado sempre no mesmo tamanho em pixels. */
  function assentar() {
    const { grupo, x, y, lado, rumo } = lance;
    const o = chao(x, y); const d = chao(x + lado, y); const c = chao(x, y - lado);
    if (!o || !d || !c) return;
    grupo.position.copy(o);
    grupo.scale.setScalar(o.distanceTo(d));
    c.sub(o);
    grupo.rotation.y = Math.atan2(-c.z, c.x) + rumo;
  }
  /**
   * Rola os dados `[{ n, pele, papel, vale }]`. Com vários de um lado, só o que tem `vale` ganha plaquinha e aro. `deCima` lança do alto da tela (rival) e não da mão de quem joga;
   * `preso` mantém os dados no lugar da tela enquanto a câmera se aproxima da batalha; `fica` é quanto
   * tempo eles esperam depois de parar; `dentro(x, z)` diz se o ponto é do tabuleiro; `embaixo` deixa livre
   * a metade de cima, onde abre o cartão da batalha. Devolve quantos segundos a rolagem dura.
   */
  function rolar(pedidos, { evitar = [], deCima = false, preso = false, embaixo = false, fica = 1.1, dentro = () => true } = {}) {
    limpar();
    const tela = visivel();
    const [larg, alt] = [tela[2] - tela[0], tela[3] - tela[1]];
    if (larg < 60 || alt < 60) return 0;
    const canto = preso && Math.min(larg, alt) < 420; // tela pequena: não sobra chão embaixo da batalha, e os dados entram pelo lado, menores, no canto
    const aperto = Math.min(1, 3 / pedidos.length + 0.25); // muitos dados: cada um menor, para caberem todos
    const lado = (canto ? 26 : Math.max(30, Math.min(58, Math.min(larg, alt) * 0.13))) * aperto;
    // preso: a batalha vai para o meio da tela, então os dados ficam embaixo dela
    const onde = preso && (([x0, y0, x1, y1]) => (canto ? [x0 + lado * Math.max(1.9, pedidos.length * 0.8), y1 - lado * 1.4] : [(x0 + x1) / 2, y0 + (y1 - y0) * 0.87]));
    const [x, y] = onde ? onde(tela) : vaga(embaixo ? [tela[0], tela[1] + alt * 0.5, tela[2], tela[3]] : tela, lado, evitar, dentro, pedidos.length > 1 ? 2.3 : 1.6);
    const grupo = new Group();
    const dados = lancar(pedidos.map((p) => p.n)).map((d, i) => {
      const corpo = new Mesh(geo, pele(pedidos[i].pele));
      const sombra = new Mesh(geoSombra, new MeshBasicMaterial({ map: texSombra, transparent: true, depthWrite: false }));
      const ficha = new Sprite(new SpriteMaterial({ map: placa(d.numero, pedidos[i].papel), transparent: true, depthTest: false }));
      const aro = new Mesh(geoAro, new MeshBasicMaterial({ color: PAPEIS[pedidos[i].papel].cor, transparent: true, depthWrite: false }));
      ficha.renderOrder = 2; ficha.scale.setScalar(0.01);
      grupo.add(sombra, aro, corpo, ficha);
      if (pedidos[i].vale === false) { aro.visible = false; ficha.visible = false; }
      return { ...d, corpo, sombra, aro, ficha, bateu: 0 };
    });
    lance = { grupo, dados, x, y, lado, onde, rumo: (canto ? -Math.PI / 2 : deCima ? Math.PI : 0) + (Math.random() - 0.5) * (canto ? 0.3 : 0.7), inicio: 0, t: 0, acaba: Math.max(...dados.map((d) => d.fim)) + fica };
    assentar();
    cena.add(grupo);
    return lance.acaba - fica;
  }

  const mundo = new Vector3();
  function quadro() {
    if (!lance) return;
    // relógio de verdade, não o da cena: o cartão da batalha espera o dado parar e os dois não podem se desencontrar em aparelho lento
    lance.inicio ||= performance.now();
    lance.t = (performance.now() - lance.inicio) / 1000;
    const { t, grupo, acaba } = lance;
    if (lance.onde) { [lance.x, lance.y] = lance.onde(visivel()); assentar(); } // o mapa pode mudar de tamanho durante o lance
    const some = Math.max(0, (t - acaba) / 0.3); // no fim o dado afunda na água
    if (some >= 1) { limpar(); return; }
    lance.dados.forEach((d) => {
      const k = Math.min(d.passos.length - 1, t * 60); const i = Math.floor(k); const j = Math.min(d.passos.length - 1, i + 1);
      const a = d.passos[i]; const b = d.passos[j];
      d.corpo.position.set(...a.p.map((v, c) => v + (b.p[c] - v) * (k - i)));
      d.corpo.quaternion.set(...a.q).slerp(q.set(...b.q), k - i);
      const tam = Math.min(1, 0.3 + t * 8) * (1 - some * some);
      d.corpo.scale.setScalar(Math.max(0.01, tam));
      const alto = Math.max(0, d.corpo.position.y - 0.5);
      d.sombra.position.set(d.corpo.position.x + alto * 0.25, 0.01, d.corpo.position.z + alto * 0.1);
      d.sombra.scale.setScalar(1 + alto * 0.25);
      d.sombra.material.opacity = (1 - some) / (1 + alto * 0.9);
      const sobe = Math.max(0, Math.min(1, (t - d.fim) / 0.18)) * (1 - some);
      d.ficha.scale.set(Math.max(0.01, 1.2 * sobe), Math.max(0.01, 0.72 * sobe), 1);
      d.aro.position.set(d.corpo.position.x, 0.02, d.corpo.position.z); d.aro.scale.setScalar(Math.max(0.01, sobe));
      d.ficha.position.set(d.corpo.position.x, 1.75 + 0.35 * sobe, d.corpo.position.z);
      while (d.bateu < d.batidas.length && d.batidas[d.bateu].t <= t) {
        const { forca } = d.batidas[d.bateu]; d.bateu += 1;
        tocar('quique', 0, forca);
        d.corpo.getWorldPosition(mundo);
        aoBater(mundo.x, mundo.z, forca, grupo.scale.x);
      }
    });
    if (some && !lance.caiu) { lance.caiu = true; lance.dados.forEach((d) => { d.corpo.getWorldPosition(mundo); aoBater(mundo.x, mundo.z, 1, grupo.scale.x); }); }
  }

  return {
    rolar, quadro, limpar, preparar,
    /** Há dado na tela: a cena não pode pular quadros. */
    get rolando() { return !!lance; },
    desenhar() {
      if (!lance) return;
      render.autoClear = false;
      render.clearDepth();
      render.render(cena, camera());
      render.autoClear = true;
    },
    fechar() { limpar(); lixo.forEach((x) => x.dispose()); },
  };
}
