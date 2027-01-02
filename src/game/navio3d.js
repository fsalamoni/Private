/**
 * Navio 3D do mapa e da abertura. Nasce de geometria simples e troca pela miniatura
 * pronta de public/modelos quando ela termina de baixar. A proa aponta para +X.
 */
import { carregar, copia } from './modelos.js';
import {
  BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group,
  Box3, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Vector3,
} from 'three';

const L = 28; // comprimento
const B = 5.2; // meia largura
const H = 4.2; // altura da borda
const D = 3; // calado

/** Meia largura, quilha e borda do casco ao longo do comprimento (t de 0, popa, a 1, proa). */
const largura = (t) => B * Math.min(1, 0.62 + 1.3 * t) * (t > 0.5 ? Math.cos(((t - 0.5) / 0.5) * Math.PI * 0.5) ** 0.75 : 1);
const quilha = (t) => -D * (1 - 0.85 * t ** 5);
const borda = (t) => H * (1 + 0.55 * (2 * t - 1) ** 2 + (t < 0.22 ? 0.45 : 0));

/** Casca entre duas alturas: cada estação vira um anel de pontos e os anéis são costurados. */
function casca(anel, estacoes = 12) {
  const pos = [];
  const aneis = [];
  for (let i = 0; i <= estacoes; i += 1) {
    const t = i / estacoes;
    aneis.push(anel(t).map(([y, z]) => [(t - 0.5) * L, y, z]));
  }
  for (let i = 0; i < estacoes; i += 1) {
    const a = aneis[i];
    const b = aneis[i + 1];
    for (let k = 0; k < a.length - 1; k += 1) pos.push(...a[k], ...b[k], ...b[k + 1], ...a[k], ...b[k + 1], ...a[k + 1]);
  }
  // espelho de popa
  const p = aneis[0];
  for (let k = 1; k < p.length - 1; k += 1) pos.push(...p[0], ...p[k], ...p[k + 1]);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const geo = {}; // geometrias são iguais para todos os navios: criadas uma vez
function geometrias() {
  if (geo.casco) return geo;
  geo.casco = casca((t) => {
    const w = largura(t); const q = quilha(t); const h = borda(t) * 0.62;
    return [[h, -w], [h * 0.3, -w * 1.04], [q * 0.55, -w * 0.62], [q, 0], [q * 0.55, w * 0.62], [h * 0.3, w * 1.04], [h, w]];
  });
  // amurada: duas faixas (bombordo e estibordo) mais o convés
  const faixa = (lado) => casca((t) => { const w = largura(t) * lado; const a = borda(t) * 0.62; return [[a, w], [borda(t), w * 0.96]]; });
  geo.bombordo = faixa(-1);
  geo.estibordo = faixa(1);
  geo.conves = casca((t) => { const w = largura(t) * 0.97; const y = borda(t) * 0.66; return [[y, -w], [y, w]]; });
  geo.castelo = new BoxGeometry(6, 2.6, 7.4);
  geo.mastro = new CylinderGeometry(0.34, 0.5, 1, 6);
  geo.verga = new CylinderGeometry(0.22, 0.22, 1, 5);
  geo.canhao = new CylinderGeometry(0.62, 0.74, 3.4, 8);
  geo.lanterna = new SphereGeometry(0.7, 8, 6);
  geo.sombra = new CircleGeometry(1, 20);
  geo.vela = (() => {
    const g = new PlaneGeometry(1, 1, 6, 4);
    const p = g.attributes.position;
    // barriga de vento: o pano avança no meio
    for (let i = 0; i < p.count; i += 1) p.setZ(i, 0.2 * Math.cos(p.getX(i) * Math.PI) * Math.cos(p.getY(i) * Math.PI * 0.8));
    g.computeVertexNormals();
    return g;
  })();
  geo.bandeira = new PlaneGeometry(4.4, 2.6, 4, 1);
  return geo;
}

const panos = new Map();
/** Textura da vela: pano com listra na cor do dono e rasgos conforme o dano. */
function pano(cor, faixa, dano, cru, glb = false) {
  const chave = `${cor}|${faixa}|${dano}|${cru}|${glb}`;
  if (panos.has(chave)) return panos.get(chave);
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = cor; x.fillRect(0, 0, 64, 64);
  if (cru) { x.fillStyle = 'rgb(70 55 30 / .2)'; x.fillRect(0, 0, 64, 64); } // sem mastro comprado: o mesmo pano, mais encardido
  if (faixa) { x.fillStyle = faixa; x.fillRect(0, 20, 64, 9); x.fillRect(0, 38, 64, 5); }
  x.strokeStyle = 'rgb(60 40 20 / .22)';
  for (let i = 1; i < 4; i += 1) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, 64); x.stroke(); }
  x.globalCompositeOperation = 'destination-out';
  [[14, 18, 6], [44, 40, 8], [30, 12, 4], [20, 50, 6], [52, 16, 5]].slice(0, dano * 2 + (dano > 1 ? 1 : 0)).forEach(([a, b, r]) => {
    x.beginPath(); x.ellipse(a, b, r, r * 0.7, a, 0, 7); x.fill();
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.flipY = !glb; // modelos prontos trazem o UV no padrão glTF
  panos.set(chave, t);
  return t;
}

const MADEIRA = new MeshStandardMaterial({ color: '#7a4a24', roughness: 0.85, flatShading: true, side: DoubleSide });
const MADEIRA_CLARA = new MeshStandardMaterial({ color: '#c79a5f', roughness: 0.9, flatShading: true, side: DoubleSide });
const MADEIRA_ESCURA = new MeshStandardMaterial({ color: '#4a2a12', roughness: 0.9, flatShading: true });
const FERRO = new MeshStandardMaterial({ color: '#20262b', roughness: 0.45, metalness: 0.6 });
const LUZ = new MeshBasicMaterial({ color: '#ffd978' });
const SOMBRA = new MeshBasicMaterial({ color: '#04121d', transparent: true, opacity: 0.38, depthWrite: false });

const peca = (g, m, x = 0, y = 0, z = 0) => { const o = new Mesh(g, m); o.position.set(x, y, z); return o; };

// Onde ficam as coisas enquanto o modelo não chega, ou quando ele não traz os pontos vazios.
const RESERVA = {
  conves: [0, 5.4, 0], amurada_b: [0, 6.2, -4.5], amurada_e: [0, 6.2, 4.5],
  boca_b1: [-4, 4.6, -6.5], boca_b2: [4, 4.6, -6.5], boca_e1: [-4, 4.6, 6.5], boca_e2: [4, 4.6, 6.5],
};

/**
 * Cria o navio. `montar({ mastros, canhoes, vidas })` refaz só o que muda durante a partida.
 * `arquivo` é o modelo de public/modelos e `reserva` o que entra se ele não baixar.
 * `pano` e `faixa` são a cor da vela e da listra; por padrão, pano claro com a cor do dono.
 */
export function criarNavio({ cor, pano: corPano = '#fffaf0', faixa = cor }, arquivo = 'navio-mapa', reserva = null) {
  const g = geometrias();
  const raiz = new Group(); // posição no mapa
  const corpo = new Group(); // balanço, adernamento e afundamento
  raiz.add(corpo);
  const tinta = new MeshStandardMaterial({ color: new Color(cor), roughness: 0.6, flatShading: true, side: DoubleSide });
  const tecido = new MeshStandardMaterial({ roughness: 1, side: DoubleSide, transparent: true, alphaTest: 0.4 });
  const flamula = new MeshStandardMaterial({ color: new Color(cor), roughness: 1, side: DoubleSide, emissive: new Color(cor), emissiveIntensity: 0.25 });

  corpo.add(peca(g.casco, MADEIRA), peca(g.bombordo, tinta), peca(g.estibordo, tinta), peca(g.conves, MADEIRA_CLARA));
  corpo.add(peca(g.castelo, MADEIRA, -L * 0.36, H * 1.1, 0), peca(g.lanterna, LUZ, -L * 0.5, H * 1.75, 0));
  const gurupes = peca(g.verga, MADEIRA_ESCURA, L * 0.52, H * 1.25, 0);
  gurupes.scale.y = 8; gurupes.rotation.z = -Math.PI / 2 + 0.35;
  corpo.add(gurupes);

  const sombra = peca(g.sombra, SOMBRA, 0, -D * 0.2, 0);
  sombra.rotation.x = -Math.PI / 2; sombra.scale.set(L * 0.56, B * 1.5, 1);
  raiz.add(sombra);

  const mutavel = new Group();
  corpo.add(mutavel);
  const bandeiras = [];
  let feito = '';

  // A miniatura pronta (public/modelos) toma o lugar deste navio quando termina de baixar; se falhar, ele fica.
  let pronto = null;
  let estado = null;
  let vivo = true;
  let meio = L / 2; // meio comprimento do casco
  const vestir = (nome) => carregar(nome).then(() => {
    if (!vivo) return;
    pronto = copia(nome);
    const { pintura, vela, velame, bandeira } = pronto.userData.materiais;
    pintura.color.set(cor); bandeira.color.set(cor);
    Object.assign(pintura, { emissive: new Color(cor), emissiveIntensity: 0.35 }); Object.assign(bandeira, { emissive: new Color(cor), emissiveIntensity: 0.35, side: DoubleSide }); // a cor do dono se lê de longe
    if (vela) Object.assign(vela, { side: DoubleSide, alphaTest: 0.4 });
    if (velame) { velame.color.set(corPano); velame.emissive.set(corPano); velame.side = DoubleSide; } // a vela escolhida tinge o pano pintado
    const c = new Box3().setFromObject(pronto.getObjectByName('casco'));
    meio = (c.max.x - c.min.x) / 2;
    corpo.clear(); corpo.add(pronto);
    feito = '';
    if (estado) montar(estado);
  });
  vestir(arquivo).catch(() => reserva && vestir(reserva)).catch(() => {});

  function montarPronto({ mastros, canhoes, vidas }) {
    const dano = 3 - Math.max(1, Math.min(3, vidas));
    const { vela } = pronto.userData.materiais;
    if (vela) { vela.map = pano(corPano, faixa, dano, !mastros, true); vela.needsUpdate = true; } // os navios das figuras já vêm pintados
    const quanto = { mastreacao: mastros, bandeira: mastros, canhoes, dano };
    bandeiras.length = 0;
    pronto.children.forEach((o) => {
      const m = /^(mastreacao|bandeira|canhoes|dano)_(\d)/.exec(o.name);
      if (!m) return;
      o.visible = Number(m[2]) === Math.min(quanto[m[1]], 2);
      if (o.visible && m[1] === 'bandeira') { bandeiras.push(o); if (!vela) o.scale.setScalar(1.5); } // casco pintado: a bandeira maior diz de quem é
    });
  }

  function montar(n) {
    const { mastros, canhoes, vidas } = n;
    estado = n;
    const chave = `${mastros}|${canhoes}|${vidas}`;
    if (chave === feito) return;
    feito = chave;
    if (pronto) { montarPronto(n); return; }
    mutavel.clear();
    bandeiras.length = 0;
    const dano = 3 - Math.max(1, Math.min(3, vidas));
    tecido.map = pano(corPano, faixa, dano, !mastros);
    tecido.needsUpdate = true;
    const xs = mastros >= 2 ? [L * 0.2, -L * 0.14] : [L * 0.04];
    xs.forEach((x, i) => {
      const alto = mastros ? (i ? 23 : 27) : 19;
      const m = peca(g.mastro, MADEIRA_ESCURA, x, H * 0.6 + alto / 2, 0);
      m.scale.y = alto;
      mutavel.add(m);
      const velas = mastros ? [[0.36, 12.5, 9.5], [0.78, 9, 6.5]] : [[0.55, 10, 8]]; // sem mastro comprado: uma vela só, de pano cru
      velas.forEach(([onde, larg, alt]) => {
        const y = H * 0.6 + alto * onde;
        const v = peca(g.vela, tecido, x + 0.6, y, 0);
        v.rotation.y = Math.PI / 2 - 0.55; v.scale.set(larg, alt, 7); // vergas braceadas: o pano aparece de qualquer lado
        const verga = peca(g.verga, MADEIRA_ESCURA, x + 0.3, y + alt / 2, 0);
        verga.rotation.order = 'YXZ'; verga.rotation.y = -0.55; verga.rotation.x = Math.PI / 2; verga.scale.y = larg + 1.5;
        mutavel.add(v, verga);
      });
      const b = peca(g.bandeira, flamula, x - 2.2, H * 0.6 + alto + 0.6, 0);
      bandeiras.push(b);
      mutavel.add(b);
    });
    for (let i = 0; i < canhoes; i += 1) {
      const x = (i - (canhoes - 1) / 2) * 6.5 + 1;
      [-1, 1].forEach((lado) => {
        const c = peca(g.canhao, FERRO, x, H * 0.5, lado * (B + 0.5));
        c.rotation.x = Math.PI / 2;
        mutavel.add(c);
      });
    }
  }

  /** Balanço do mar. `t` em segundos; `fase` tira os navios de sincronia; `vidas` aderna o navio ferido. */
  function balancar(t, fase, vidas = 3) {
    const dano = 3 - vidas;
    corpo.position.y = Math.sin(t * 1.7 + fase) * 0.55 - dano * 0.7;
    corpo.rotation.x = Math.sin(t * 1.2 + fase) * 0.06 + dano * 0.11;
    corpo.rotation.z = Math.sin(t * 1.45 + fase * 2) * 0.035;
    bandeiras.forEach((b) => { b.rotation.y = Math.sin(t * 5 + fase) * 0.35; });
  }

  /** Peça recém-comprada entrando (`k` de 0 a 1): o mastro se ergue do convés ou os canhões descem do alto. No navio de reserva nada muda. */
  function nascer(item, k) {
    pronto?.children.forEach((o) => {
      if (!o.visible) return;
      if (item === 'mastros' && o.name.startsWith('mastreacao_')) o.scale.y = Math.max(0.02, k);
      if (item === 'mastros' && o.name.startsWith('bandeira_')) o.position.y = (o.userData.y ??= o.position.y) * Math.max(0.05, k);
      if (item === 'canhoes' && o.name.startsWith('canhoes_')) o.position.y = (o.userData.y ??= o.position.y) + (1 - k) * 26;
    });
  }

  /** Velas translúcidas (`op` de 0,1 a 1), para deixar ver quem luta no convés. */
  function velar(op) {
    const { vela, velame } = pronto?.userData.materiais || {};
    const panos = [tecido, vela, velame].filter(Boolean);
    panos.forEach((m) => {
      m.transparent = op < 1 || m === tecido; m.opacity = op; m.depthWrite = op === 1;
      if (m.alphaTest) m.alphaTest = 0.4 * op; // o recorte dos rasgos acompanha, senão a vela some de vez
    });
    // pano translúcido é desenhado depois do mar; sem isso a água passa por cima e a vela some
    raiz.traverse((o) => { if (panos.includes(o.material)) o.renderOrder = op < 1 ? 5 : 0; });
  }

  /**
   * Lugar no mundo de um ponto do navio (conves, amurada_b, boca_e1...), já com o balanço do mar.
   * `ao` anda pelo comprimento do casco, de -1 (popa) a 1 (proa). b é bombordo e e é estibordo.
   */
  function ponto(nome, ao = 0) {
    const v = pronto?.getObjectByName(nome)?.position.clone() || new Vector3(...RESERVA[nome]);
    v.x += ao * meio;
    corpo.updateWorldMatrix(true, false);
    return corpo.localToWorld(v);
  }
  /** 'b' ou 'e': o bordo que está virado para o ponto `x`, `z` do mapa. */
  function bordo(x, z) {
    const perto = (l) => { const p = ponto(`amurada_${l}`); return (p.x - x) ** 2 + (p.z - z) ** 2; };
    return perto('b') < perto('e') ? 'b' : 'e';
  }

  return { raiz, corpo, sombra, montar, nascer, balancar, velar, ponto, bordo, tamanho: () => meio * 2 * raiz.scale.x, canhoes: () => Math.min(estado?.canhoes ?? 0, 2), descartar: () => {
      vivo = false;
      tinta.dispose(); tecido.dispose(); flamula.dispose();
      if (pronto) Object.values(pronto.userData.materiais).forEach((m) => m.dispose()); // a geometria é de todas as cópias
    },
  };
}
