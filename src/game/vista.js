/**
 * Vista 3D livre do mapa: relevo das ilhas com o mapa desenhado por cima, câmera que a pessoa
 * gira, inclina e aproxima, e o cenário em volta do tabuleiro (mar aberto, moldura, rosa dos ventos,
 * destroços, gaivotas). O mapa em SVG segue sendo a fonte de tudo o que se lê: ele é fotografado
 * e estendido sobre o relevo, então nada de informação se perde ao trocar de vista.
 */
import {
  AdditiveBlending, BackSide, IcosahedronGeometry, InstancedMesh, Object3D, BoxGeometry, Color, Path, Shape, ShapeGeometry, BufferAttribute, BufferGeometry, CanvasTexture, NormalBlending, Points, PointsMaterial, Raycaster, ConeGeometry, CylinderGeometry, DoubleSide, FrontSide, Fog, SphereGeometry, TorusGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  NoColorSpace, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, Vector4,
} from 'three';
import { linhasDe } from '../engine/engine.js';
import { criarMarDoMapa, criarOceano } from './agua.js';
import { carregar, copia, juntar, vento } from './modelos.js';
import { criarNavio } from './navio3d.js';
import { querCalma, semCena } from './som.js';
import { criarTempo } from './tempo.js';
import { paleta } from './Tema.jsx';

const U = 40; // lado da casa, igual ao do Tabuleiro
const R = 8; // pontos de relevo por casa
const ALTO = 13; // morro mais alto
const FUNDO = 11; // fundo do mar longe das ilhas
const PERTO_NITIDO = 340; // daqui para perto a foto do mapa inteiro já aparece borrada
const LADO = 6 * U; // lado do pedaço que a foto de perto cobre
const FOV = 36;
const FOLGA = 1.38; // recuo a mais, para o cenário em volta aparecer
const POUSO = 620; // onde a câmera para depois de um lance na minha vez
const PERTO = 75; // o mais perto que os dedos chegam, na medida da cena (casa = 40): um navio enche o quadro, em mar de qualquer tamanho
const FRENTE = 0.8; // inclinação da câmera quando a mesa está de frente
/** Tempo de cada mapa na vista livre: cor e distância da névoa, céu, e o que cai ou sobe no ar. */
const CLIMA = {
  classico: {},
  arquipelago: { alto: '#0b2c3f' },
  gelo: { nevoa: '#7fa6c0', alto: '#26425a', fechado: [1.2, 3.8], flocos: 420, cor: '#ffffff', tam: 10, vel: 26 },
  vulcao: { nevoa: '#3a2c3c', alto: '#1c0d12', fechado: [1.3, 4.2], flocos: 170, cor: '#ff8a3c', tam: 11, vel: 20, sobe: true },
  nevoa: { nevoa: '#8fa7a6', alto: '#3f5356', fechado: [0.95, 2.7], bruma: 12 },
};
const VERDE = new Color(paleta('classico').mata); // as plantas foram pintadas para este verde; nos outros mapas elas acompanham
const CLARO = new Color(1, 1, 1);
const acaso = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }; // sorteio fixo por índice

/**
 * Chão das ilhas: a cor vem da altura e da inclinação, ponto a ponto, e o desenho de areia, capim e rocha (`chao`, em
 * figuras.glb) rasga a divisa entre eles. Até a miniatura chegar, o desenho é liso.
 */
function tintaDoChao(cores, desenho) {
  const m = new MeshStandardMaterial({ roughness: 0.96 });
  if (desenho) m.defines = { ...m.defines, DESENHO: 1 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { desenho: { value: desenho } }, Object.fromEntries(Object.entries(cores).map(([k, v]) => [k, { value: new Color(v) }])));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLugar; varying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLugar = position; vFace = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vLugar; varying vec3 vFace; uniform sampler2D desenho; uniform vec3 areia, mata, rocha, lodo;
      vec3 risco(vec2 p) {
        #ifdef DESENHO
          return texture2D(desenho, p).rgb;
        #else
          return vec3(0.5);
        #endif
      }`).replace('#include <color_fragment>', `
        vec3 perto = risco(vLugar.xz / 21.), longe = risco(vLugar.zx / 97. + 0.37) - 0.5;
        float lasca = risco(vec2((vLugar.x + vLugar.z) / 34., vLugar.y / 20.)).b; // a parede é vista de lado
        float y = vLugar.y, ingreme = 1. - normalize(vFace).y;
        vec3 tom = areia * (0.78 + 0.22 * smoothstep(0.1, 1.1, y)) * (0.84 + 0.12 * smoothstep(0.4, 0.46, perto.r) + 0.16 * smoothstep(0.6, 0.66, perto.r) + 0.2 * longe.r);
        float verde = smoothstep(1.5, 2.3, y + (perto.g - 0.5) * 2.2 + longe.g * 2.6);
        vec3 capim = mata * mix(1.08, 0.74, smoothstep(5., 12., y + longe.g * 5.)) * (0.68 + 0.3 * smoothstep(0.4, 0.46, perto.g) + 0.34 * smoothstep(0.58, 0.64, perto.g) + 0.5 * longe.r); // luz em degraus, como nas figuras
        tom = mix(tom * (1. - 0.25 * smoothstep(0.6, 1.5, y + (perto.g - 0.5) * 2.2 + longe.g * 2.6)), capim, verde); // terra sombreada ao pé do capim
        float pedra = smoothstep(0.2, 0.3, ingreme + longe.b * 0.16 + (lasca - 0.5) * 0.1) * smoothstep(0.8, 2., y);
        tom = mix(tom, rocha * (0.35 + 1.3 * lasca), pedra);
        // o traço das figuras: fenda e divisa de rocha e capim saem a tinta
        float fenda = pedra * smoothstep(0.3, 0.17, lasca), divisa = smoothstep(0.34, 0.5, pedra) * smoothstep(0.72, 0.5, pedra) + smoothstep(0.3, 0.5, verde) * smoothstep(0.75, 0.5, verde) * (1. - pedra);
        float tufo = verde * (1. - pedra) * smoothstep(0.3, 0.22, perto.g);
        tom = mix(tom, vec3(0.05, 0.03, 0.018), clamp(fenda * 0.85 + divisa * 0.5 + tufo * 0.55, 0., 0.85) * step(0., y));
        tom = mix(tom, mix(areia, lodo, min(1., -y / ${FUNDO.toFixed(1)}) * 0.85) * (0.8 + 0.3 * perto.r), step(y, 0.));
        diffuseColor.rgb *= tom;`);
  };
  return m;
}

/** Bandeira pirata desenhada: caveira e ossos cruzados. */
function bandeiraPirata() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = '#14161a'; x.fillRect(0, 0, 256, 160);
  x.strokeStyle = '#f2ecdc'; x.fillStyle = '#f2ecdc'; x.lineWidth = 12; x.lineCap = 'round';
  x.beginPath(); x.moveTo(78, 112); x.lineTo(178, 138); x.moveTo(178, 112); x.lineTo(78, 138); x.stroke();
  x.beginPath(); x.arc(128, 66, 38, 0, 7); x.fill(); x.fillRect(106, 90, 44, 24);
  x.fillStyle = '#14161a';
  x.beginPath(); x.arc(113, 64, 10, 0, 7); x.arc(143, 64, 10, 0, 7); x.fill();
  x.beginPath(); x.moveTo(128, 76); x.lineTo(122, 88); x.lineTo(134, 88); x.fill();
  [116, 128, 140].forEach((a) => x.fillRect(a - 1.5, 98, 3, 16));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Rosa dos ventos desenhada, até a miniatura chegar. */
function rosa() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const x = c.getContext('2d');
  x.translate(256, 256);
  x.strokeStyle = '#f0c75e'; x.fillStyle = '#f0c75e'; x.lineWidth = 5;
  [236, 196, 70].forEach((r) => { x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); });
  for (let i = 0; i < 32; i += 1) { x.rotate(Math.PI / 16); x.fillRect(-1.5, -236, 3, i % 2 ? 14 : 26); }
  const ponta = (comp, larg, claro, escuro) => { // losango de duas cores
    x.fillStyle = claro; x.beginPath(); x.moveTo(0, -comp); x.lineTo(larg, 0); x.lineTo(0, 0); x.fill();
    x.fillStyle = escuro; x.beginPath(); x.moveTo(0, -comp); x.lineTo(-larg, 0); x.lineTo(0, 0); x.fill();
  };
  for (let i = 0; i < 8; i += 1) { x.save(); x.rotate(i * Math.PI / 4 + Math.PI / 8); ponta(120, 16, '#c79a5f', '#7a4a24'); x.restore(); }
  for (let i = 0; i < 4; i += 1) { x.save(); x.rotate(i * Math.PI / 2 + Math.PI / 4); ponta(160, 24, '#f6eedb', '#b0432f'); x.restore(); }
  for (let i = 0; i < 4; i += 1) { x.save(); x.rotate(i * Math.PI / 2); ponta(i ? 196 : 226, 30, '#fff6dc', i ? '#1a3a50' : '#c8322a'); x.restore(); }
  x.fillStyle = '#f0c75e'; x.beginPath(); x.arc(0, 0, 14, 0, 7); x.fill();
  x.font = '800 46px Georgia, serif'; x.textAlign = 'center'; x.fillStyle = '#fff6dc';
  x.fillText('N', 0, -168);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Silhueta de gaivota para os sprites. */
function gaivota() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const x = c.getContext('2d');
  x.strokeStyle = '#f4f7f8'; x.lineWidth = 4; x.lineCap = 'round';
  x.beginPath(); x.moveTo(4, 20); x.quadraticCurveTo(18, 2, 32, 16); x.quadraticCurveTo(46, 2, 60, 20); x.stroke();
  return new CanvasTexture(c);
}

/** `navios()` devolve pares [objeto 3D, casa] dos navios em cena, para o toque acertar o navio. */
export function criarVista(cena, render, canvas, aoCasa, navios = () => []) {
  const camera = new PerspectiveCamera(FOV, 1, 8, 5000);
  const mundo = new Group();
  mundo.visible = false;
  cena.add(mundo);
  let ligada = false;
  let estado = null;
  let deitado = false;
  let vb = { x: 0, y: 0, w: 1, h: 1 };
  let campo = null; // { nx, ny, h }
  let feito = '';
  let nevoa = null;
  let ceus = null; // cores do céu deste mapa, sem a hora do dia
  const dia = criarTempo(cena, canvas, matchMedia('(pointer: coarse)').matches);

  // ---------------------------------------------------------------- mapa fotografado
  const tela = document.createElement('canvas');
  const foto = new CanvasTexture(tela);
  foto.colorSpace = SRGBColorSpace;
  foto.anisotropy = render.capabilities.getMaxAnisotropy();
  const chao = new MeshBasicMaterial({ map: foto, transparent: true, depthWrite: false }); // só a informação; o chão e a água são de verdade
  // de perto, o pedaço em volta da câmera ganha uma segunda foto, bem mais nítida
  const telaPerto = document.createElement('canvas');
  const fotoPerto = new CanvasTexture(telaPerto);
  fotoPerto.colorSpace = SRGBColorSpace; fotoPerto.anisotropy = foto.anisotropy;
  const janela = new Vector4(0, 0, 0, 0); // canto e tamanho dela no mapa; z = 0 desliga
  chao.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { perto: { value: fotoPerto }, janela: { value: janela } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D perto; uniform vec4 janela;')
      .replace('#include <map_fragment>', `vec2 q = (vMapUv - janela.xy) / max(janela.zw, vec2(1e-5));
        float dentro = janela.z > 0. && q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1. ? 1. : 0.;
        vec4 nitida = texture2D(perto, q);
        diffuseColor *= mix(texture2D(map, vMapUv), nitida, dentro);`);
  };
  chao.color = dia.claro; // anoitece junto com o resto
  let folhas = null; // CSS da página, para o SVG fotografado sair igual
  let ultimo = '';
  let ocupada = false;
  let pendente = null;
  let visto = '';
  let copiada = null; // o último mapa fotografado, para a foto de perto
  let chavePerto = '';
  const proxima = () => { ocupada = false; if (pendente) { const p = pendente; pendente = null; pintar(p); } };
  function pintar(svg) {
    if (!ligada || !svg) return;
    if (ocupada) { pendente = svg; return; } // a foto em curso termina e esta vem em seguida
    const cru = svg.outerHTML + vb.w + vb.h; // barato: a maioria dos desenhos não muda o mapa
    if (cru === visto) return;
    visto = cru;
    const copiaSvg = svg.cloneNode(true);
    const larg = 2048;
    const alt = Math.round((larg * vb.h) / vb.w);
    copiaSvg.removeAttribute('class');
    copiaSvg.querySelectorAll('.base, .toque').forEach((e) => e.remove()); // mar e terra desenhados: aqui são de verdade
    copiaSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copiaSvg.setAttribute('width', larg); copiaSvg.setAttribute('height', alt);
    folhas ??= [...document.styleSheets].map((f) => { try { return [...f.cssRules].map((r) => r.cssText).join('\n'); } catch { return ''; } }).join('\n');
    const estilo = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    estilo.textContent = folhas;
    copiaSvg.insertBefore(estilo, copiaSvg.firstChild);
    // as cores do tema vêm de variáveis herdadas da página; a foto é um documento à parte e precisa delas
    const vivo = getComputedStyle(svg);
    for (const p of vivo) if (p.startsWith('--')) copiaSvg.style.setProperty(p, vivo.getPropertyValue(p));
    copiaSvg.style.background = 'none'; // na foto o SVG é o :root, e o fundo da página taparia o relevo e a água
    copiaSvg.style.color = vivo.color; copiaSvg.style.fontFamily = vivo.fontFamily;
    const texto = new XMLSerializer().serializeToString(copiaSvg);
    if (texto === ultimo) return;
    ultimo = texto;
    copiada = copiaSvg; chavePerto = '';
    revelar(texto, tela, foto, larg, alt);
  }
  /** Desenha o SVG em uma tela e manda a textura para a placa de vídeo. */
  function revelar(texto, destino, textura, larg, alt, pronta) {
    ocupada = true;
    const img = new Image();
    img.onload = () => {
      if (destino.width !== larg || destino.height !== alt) { destino.width = larg; destino.height = alt; textura.dispose(); }
      const tinta = destino.getContext('2d');
      tinta.clearRect(0, 0, larg, alt);
      tinta.drawImage(img, 0, 0, larg, alt);
      textura.needsUpdate = true;
      pronta?.();
      proxima();
    };
    img.onerror = proxima;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(texto)}`;
  }
  /** Refaz a foto de perto quando a câmera mudou de lugar ou o mapa mudou. Em um lance passageiro não vale o trabalho. */
  function detalhar() {
    if (!copiada || volta || alvo.dist > PERTO_NITIDO) { janela.z = 0; chavePerto = ''; return; }
    if (ocupada || dedos.size) return;
    const [x, z] = [alvo.x, alvo.z].map((v) => Math.round(v / (2 * U)) * 2 * U - LADO / 2);
    const chave = `${x}|${z}`;
    if (chave === chavePerto) return;
    chavePerto = chave;
    const lado = leve ? 1024 : 2048;
    const c = copiada.cloneNode(true);
    c.setAttribute('viewBox', `${x} ${z} ${LADO} ${LADO}`); c.setAttribute('width', lado); c.setAttribute('height', lado);
    revelar(new XMLSerializer().serializeToString(c), telaPerto, fotoPerto, lado, lado,
      () => janela.set((x - vb.x) / vb.w, 1 - (z + LADO - vb.y) / vb.h, LADO / vb.w, LADO / vb.h));
  }

  // ---------------------------------------------------------------- relevo
  /** Altura do chão em um ponto do mapa (0 no mar). */
  function altura(x, z) {
    if (!campo) return 0;
    const [a, b] = [(x / U) * R, (z / U) * R];
    const [i, j] = [Math.floor(a), Math.floor(b)];
    if (i < 0 || j < 0 || i >= campo.nx - 1 || j >= campo.ny - 1) return 0;
    const [p, q, k] = [a - i, b - j, j * campo.nx + i];
    const { h, nx } = campo;
    return Math.max(0, (h[k] * (1 - p) + h[k + 1] * p) * (1 - q) + (h[k + nx] * (1 - p) + h[k + nx + 1] * p) * q); // no mar, o que boia fica na linha d'água
  }

  const madeira = new MeshStandardMaterial({ color: '#4a2d18', roughness: 0.8 });
  const friso = new MeshStandardMaterial({ color: '#d9a441', roughness: 0.5, metalness: 0.3 });
  const texRosa = rosa();
  const texAve = gaivota();
  const texBandeira = bandeiraPirata();
  const texHalo = (() => { // brilho redondo das lanternas
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,214,130,.95)'); g.addColorStop(1, 'rgba(255,150,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new CanvasTexture(c);
  })();
  const aves = [];
  let oceano = null; let marMapa = null; let agulha = null; let pano = null; let barbatana = null;
  let chamas = []; let juntas = []; let boias = []; let tentaculos = [];
  let flocos = null; let brumas = []; let fechado = [1.5, 5];
  let leve = false; // aparelho simples: menos partículas e mar mais calmo
  let quadros = 0;
  const texFloco = (() => { // ponto branco macio: neve, brasa e bruma tingem por cima
    const c = document.createElement('canvas'); c.width = 32; c.height = 32;
    const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 1, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    return new CanvasTexture(c);
  })();
  let volta = null; let fimFoco = 0; let relogio = 0; // câmera de antes de um destaque e quando ele acaba
  let cen = false; // miniaturas do cenário já baixadas; até lá valem as peças desenhadas aqui
  let pecas = false;
  carregar('cenario').then(() => { cen = true; feito = ''; if (estado && ligada) montar(estado, deitado, vb, pecas); }, () => {});
  // navio fantasma rondando ao longe
  const fantasma = criarNavio({ cor: '#1f5f55', pano: '#ffffff' }, 'navios/06_fantasma.leve');
  fantasma.montar({ mastros: 2, canhoes: 2, vidas: 3 });
  fantasma.raiz.scale.setScalar(2.6);
  mundo.add(fantasma.raiz);
  let terreno = new Group();
  let marcasX = new Group();
  mundo.add(terreno, marcasX);
  let chaveX = '';
  let marcas = new Group(); let chaveM = ''; let tromba = null; let tintas = {};
  // formas e tintas das marcas: feitas uma vez e divididas entre todas as cópias
  const FORMA = {
    caixa: new BoxGeometry(1, 1, 1), estaca: new CylinderGeometry(1.5, 1.8, 7, 6), pano: new PlaneGeometry(14, 9),
    cranio: new SphereGeometry(3.7, 8, 6), olho: new SphereGeometry(1, 6, 5), moita: new IcosahedronGeometry(1, 1),
    funil: new CylinderGeometry(9, 2, 48, 12, 12, true), jorro: new TorusGeometry(5, 1.7, 6, 14),
    raio: new ShapeGeometry(new Shape().moveTo(2, 22).lineTo(-5, 2).lineTo(0, 2).lineTo(-4, -22).lineTo(6, -3).lineTo(1, -3).lineTo(5, 22)),
  };
  { // o funil torce e serpenteia
    const p = FORMA.funil.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const y = p.getY(i); const a = y * 0.09; const x = p.getX(i); const z = p.getZ(i);
      p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a) + Math.sin(y * 0.13) * 2.2, y, x * Math.sin(a) + z * Math.cos(a));
    }
    FORMA.funil.computeVertexNormals();
  }
  const potes = new Map();
  const tinta3 = (cor, dupla = false) => {
    const k = `${cor}${dupla}`;
    if (!potes.has(k)) potes.set(k, new MeshStandardMaterial({ color: cor, flatShading: true, roughness: 0.8, side: dupla ? DoubleSide : FrontSide }));
    return potes.get(k);
  };
  const caveira3 = () => { // crânio com o rosto virado para cima e para a frente, para contar de qualquer ângulo
    const g = new Group();
    const queixo = new Mesh(FORMA.caixa, tinta3('#f1e6cc')); queixo.scale.set(3.6, 2.2, 3); queixo.position.set(0, -2.9, 1.4);
    g.add(new Mesh(FORMA.cranio, tinta3('#f1e6cc')), queixo);
    [-1.4, 1.4].forEach((x) => { const o = new Mesh(FORMA.olho, tinta3('#1b1410')); o.position.set(x, 0.2, 3.1); g.add(o); });
    g.rotation.x = -0.75;
    return g;
  };

  function montar(s, emPe, caixa, prontas, cores) {
    estado = s; deitado = emPe; vb = caixa; pecas = prontas; tintas = cores ?? tintas;
    const chave = `${cen}|${leve}|${s.mapa}|${emPe}|${s.casas.join('')}|${prontas}`;
    if (chave !== feito) {
      feito = chave;
      const cols = emPe ? linhasDe(s) : s.colunas;
      const lins = emPe ? s.colunas : linhasDe(s);
      const nx = cols * R + 1;
      const ny = lins * R + 1;
      const terra = (cx, cy) => cx >= 0 && cy >= 0 && cx < cols && cy < lins && s.casas[emPe ? cx * s.colunas + cy : cy * s.colunas + cx] >= 0;
      let f = new Float32Array(nx * ny);
      for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
        // vértice na divisa de casas conta a média das vizinhas
        const a = Math.floor((i - 0.5) / R); const b = Math.floor((i + 0.5) / R);
        const c = Math.floor((j - 0.5) / R); const d = Math.floor((j + 0.5) / R);
        f[j * nx + i] = (terra(a, c) + terra(b, c) + terra(a, d) + terra(b, d)) / 4;
      }
      for (let passo = 0; passo < 14; passo += 1) { // borra para a encosta ficar suave
        const g = new Float32Array(nx * ny);
        for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
          let soma = 0; let n = 0;
          for (let dj = -1; dj <= 1; dj += 1) for (let di = -1; di <= 1; di += 1) {
            const a = i + di; const b = j + dj;
            if (a >= 0 && b >= 0 && a < nx && b < ny) { soma += f[b * nx + a]; n += 1; }
          }
          g[j * nx + i] = soma / n;
        }
        f = g;
      }
      const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      // acima de 0,5 é ilha e sobe; abaixo é o fundo do mar, que desce devagar a partir da praia
      // morros: um desenho largo de cristas e vales faz cada ilha ter o seu pico; a praia não muda
      const morro = (i, j) => 0.55 + 0.5 * Math.sin(i * 0.21 + 1.3) * Math.cos(j * 0.25 + 0.7) + 0.45 * (0.5 + 0.5 * Math.sin((i + j) * 0.11 + 2.1));
      // no meio de cada casa o morro vira um platô, para a ficha de caveira não deitar na encosta
      const pico = (i, j) => {
        const ci = (Math.floor(i / R) + 0.5) * R; const cj = (Math.floor(j / R) + 0.5) * R;
        const perto = 1 - suave(0.22, 0.46, Math.hypot(i - ci, j - cj) / R);
        return morro(i, j) * (1 - perto) + morro(ci, cj) * perto;
      };
      const h = f.map((v, k) => (v >= 0.5
        ? suave(0.5, 0.8, v) * ALTO * (0.3 + 0.7 * pico(k % nx, Math.floor(k / nx)) * suave(0.56, 0.8, v)) * (0.9 + 0.1 * acaso(k * 0.013))
        : -(1 - suave(0.05, 0.5, v)) * FUNDO));
      campo = { nx, ny, h };

      mundo.remove(terreno);
      terreno.traverse((o) => { // as miniaturas dividem a geometria entre as cópias: essas ficam
        if (o.isInstancedMesh) o.dispose();
        if (!o.geometry || o.userData.fixo) return;
        for (let pai = o; pai; pai = pai.parent) if (pai.userData.materiais) return;
        o.geometry.dispose();
      });
      terreno = new Group();
      const W = cols * U; const H = lins * U;
      const geo = new PlaneGeometry(W, H, cols * R, lins * R);
      geo.rotateX(-Math.PI / 2); geo.translate(W / 2, 0, H / 2);
      const pos = geo.attributes.position;
      // chão de verdade: areia no fundo e na praia, mata no alto, rocha onde é íngreme
      const tinta = paleta(s.mapa);
      const verde = new Color(tinta.mata);
      for (let k = 0; k < pos.count; k += 1) pos.setY(k, h[k]);
      geo.computeVertexNormals();
      const desenho = prontas ? copia('chao').children[0].material.map : null;
      if (desenho && desenho.colorSpace !== NoColorSpace) { desenho.colorSpace = NoColorSpace; desenho.anisotropy = foto.anisotropy; desenho.needsUpdate = true; } // são três desenhos, e não uma cor
      const solo = new Mesh(geo, tintaDoChao({ areia: tinta.areia, mata: tinta.mata, rocha: ({ gelo: '#a9c2d0', vulcao: '#75655f' })[s.mapa] || '#aaa08e', lodo: tinta.mar[2] }, desenho));
      solo.userData.proprio = true;
      // por cima, só a informação do mapa desenhado (grade, fichas, marcas), colada no relevo e na água
      const cobertura = geo.clone();
      const pp = cobertura.attributes.position; const uv = cobertura.attributes.uv;
      for (let k = 0; k < pp.count; k += 1) {
        pp.setY(k, Math.max(0, h[k]) + 0.5);
        uv.setXY(k, (pp.getX(k) - caixa.x) / caixa.w, 1 - (pp.getZ(k) - caixa.y) / caixa.h);
      }
      const folha = new Mesh(cobertura, chao); folha.renderOrder = 2;
      // a margem com as réguas fica num aro de madeira em volta do mar
      const contorno = new Shape().moveTo(caixa.x, caixa.y).lineTo(caixa.x + caixa.w, caixa.y).lineTo(caixa.x + caixa.w, caixa.y + caixa.h).lineTo(caixa.x, caixa.y + caixa.h);
      contorno.holes.push(new Path().moveTo(0, 0).lineTo(0, H).lineTo(W, H).lineTo(W, 0));
      const geoAro = new ShapeGeometry(contorno); geoAro.rotateX(Math.PI / 2);
      const margem = new Mesh(geoAro, new MeshStandardMaterial({ color: '#4a2d18', roughness: 0.85, side: DoubleSide })); margem.position.y = -0.3;
      const reguas = new PlaneGeometry(caixa.w, caixa.h);
      reguas.rotateX(-Math.PI / 2); reguas.translate(caixa.x + caixa.w / 2, -0.15, caixa.y + caixa.h / 2);
      const regua = new Mesh(reguas, chao); regua.renderOrder = 2;
      // paredes do aquário: fecham o fundo do mar por baixo da moldura
      const parede = new Mesh(new BoxGeometry(W + 2, FUNDO + 2, H + 2), new MeshBasicMaterial({ color: tinta.mar[2], side: BackSide }));
      parede.position.set(W / 2, -FUNDO / 2 - 1.2, H / 2);
      marMapa?.descartar();
      marMapa = criarMarDoMapa({ terra: f, nx, ny, larg: W, alt: H, fundo: tinta.mar[1], raso: tinta.raso, ceu: (CLIMA[s.mapa] || {}).nevoa || '#9fd3e6', hora: dia.hora });
      // plantas e pedras soltas, longe do meio da casa, onde ficam as fichas: capim e moitas no alto, pedrinhas na praia
      const mudas = {};
      const placas = new Set(s.ilhas.filter((i) => i.tipo === 'recurso').map((i) => i.casas[0])); // a placa das caveiras vai de lado a lado
      const gelo = s.mapa === 'gelo';
      if (prontas) for (let k = 0; k < h.length; k += 1) {
        const i = k % nx; const j = Math.floor(k / nx);
        const [ci, cj, dz] = [Math.floor(i / R), Math.floor(j / R), ((j / R) % 1) - 0.5];
        if (h[k] < 0.5 || Math.hypot(((i / R) % 1) - 0.5, dz) < 0.3) continue;
        if (Math.abs(dz) < 0.32 && placas.has(emPe ? ci * s.colunas + cj : cj * s.colunas + ci)) continue;
        const sorte = acaso(k * 1.37) * (leve ? 1.4 : 1);
        const nome = h[k] < 2.4 || gelo ? (sorte < 0.07 ? 'pedrinha' : h[k] > 1.5 && !gelo && sorte < 0.3 ? 'capim' : null)
          : sorte < 0.42 ? 'capim' : sorte < 0.53 ? 'samambaia' : sorte < 0.62 ? 'moita' : sorte < 0.64 ? 'bananeira' : sorte < 0.67 ? 'pedrinha' : null;
        if (nome) (mudas[nome] ||= []).push(k);
      }
      const verdura = gelo ? new Color(1.5, 1.6, 1.7) : verde.clone().multiply(new Color(1 / VERDE.r, 1 / VERDE.g, 1 / VERDE.b)).lerp(new Color(1, 1, 1), 0.35);
      Object.entries(mudas).forEach(([nome, lista]) => {
        const { geometry, material } = copia(nome).children[0];
        const grupo = new InstancedMesh(geometry, material, lista.length);
        grupo.userData.fixo = true; // a geometria é da miniatura
        const peca = new Object3D(); const tom = new Color();
        lista.forEach((k, n) => {
          const x = ((k % nx) + (acaso(k * 5.1) - 0.5) * 0.9) * (U / R); const z = (Math.floor(k / nx) + (acaso(k * 6.7) - 0.5) * 0.9) * (U / R);
          peca.position.set(x, altura(x, z) - 0.1, z); peca.rotation.y = acaso(k * 9.1) * 6.3; peca.scale.setScalar(0.75 + acaso(k * 3.3) * 0.6);
          peca.updateMatrix(); grupo.setMatrixAt(n, peca.matrix);
          grupo.setColorAt(n, tom.copy(nome === 'pedrinha' && !gelo ? CLARO : verdura).multiplyScalar(0.85 + acaso(k * 4.3) * 0.3));
        });
        terreno.add(grupo);
      });
      terreno.add(solo, parede, margem, marMapa.malha, regua, folha);

      // moldura de madeira em volta, como mesa de navegação
      const cx = caixa.x + caixa.w / 2; const cz = caixa.y + caixa.h / 2;
      if (cen) {
        const moldura = new Group();
        const lado = (n, passo, fx, fz, giro, aoLongoX) => {
          for (let i = 0; i < n; i += 1) {
            const t = copia('moldura_trecho');
            t.scale.x = passo / 40; t.rotation.y = giro;
            t.position.set(aoLongoX ? caixa.x + (i + 0.5) * passo : fx, 0, aoLongoX ? fz : caixa.y + (i + 0.5) * passo);
            moldura.add(t);
          }
        };
        const nx2 = Math.round(caixa.w / 40); const nz2 = Math.round(caixa.h / 40);
        lado(nx2, caixa.w / nx2, 0, caixa.y - 9, 0, true);
        lado(nx2, caixa.w / nx2, 0, caixa.y + caixa.h + 9, Math.PI, true);
        lado(nz2, caixa.h / nz2, caixa.x - 9, 0, Math.PI / 2, false);
        lado(nz2, caixa.h / nz2, caixa.x + caixa.w + 9, 0, -Math.PI / 2, false);
        [[-9, -9, 0], [-9, caixa.h + 9, Math.PI / 2], [caixa.w + 9, caixa.h + 9, Math.PI], [caixa.w + 9, -9, -Math.PI / 2]].forEach(([x, z, giro]) => {
          const c = copia('moldura_canto'); c.position.set(caixa.x + x, 0, caixa.y + z); c.rotation.y = giro; moldura.add(c);
        });
        terreno.add(juntar(moldura));
      }
      if (!cen) [[caixa.w + 28, 14, cx, caixa.y - 7], [caixa.w + 28, 14, cx, caixa.y + caixa.h + 7], [14, caixa.h, caixa.x - 7, cz], [14, caixa.h, caixa.x + caixa.w + 7, cz]].forEach(([w, d, x, z]) => {
        const tabua = new Mesh(new BoxGeometry(w, 9, d), madeira); tabua.position.set(x, 0.5, z);
        const fio = new Mesh(new BoxGeometry(w - 4, 1, d - 8), friso); fio.position.set(x, 5.2, z);
        terreno.add(tabua, fio);
      });
      if (!cen) [[-7, -7], [caixa.w + 7, -7], [-7, caixa.h + 7], [caixa.w + 7, caixa.h + 7]].forEach(([x, z]) => {
        const canto = new Mesh(new BoxGeometry(20, 13, 20), madeira); canto.position.set(caixa.x + x, 1.5, caixa.y + z);
        const tacha = new Mesh(new BoxGeometry(9, 2, 9), friso); tacha.position.set(caixa.x + x, 8.4, caixa.y + z);
        terreno.add(canto, tacha);
      });

      // mar aberto até o horizonte
      const cor = paleta(s.mapa);
      oceano?.descartar();
      oceano = criarOceano({ fundo: cor.mar[2], raso: cor.mar[0], ceu: (CLIMA[s.mapa] || {}).nevoa || cor.mar[1], centro: { x: cx, z: cz }, caixa, leve, hora: dia.hora });
      oceano.malhas.forEach((m) => { m.userData.fixo = true; terreno.add(m); });
      marMapa.malha.userData.fixo = true;

      // rosa dos ventos em relevo: aro dourado e agulha que treme
      const E = caixa.x; const D = caixa.x + caixa.w; const T = caixa.y; const B = caixa.y + caixa.h;
      const aro = new Mesh(new TorusGeometry(73, 3, 8, 48), friso);
      aro.rotation.x = Math.PI / 2; aro.position.set(D + 105, 1.5, B - 60);
      agulha = new Group();
      const norte = new Mesh(new ConeGeometry(7, 70, 4), new MeshStandardMaterial({ color: '#c8322a', roughness: 0.5 }));
      norte.rotation.x = -Math.PI / 2; norte.position.z = -35;
      const sul = new Mesh(new ConeGeometry(7, 70, 4), new MeshStandardMaterial({ color: '#f6eedb', roughness: 0.5 }));
      sul.rotation.x = Math.PI / 2; sul.position.z = 35;
      const pino = new Mesh(new SphereGeometry(6, 12, 8), friso);
      agulha.add(norte, sul, pino); agulha.scale.setScalar(0.8); agulha.position.set(D + 105, 3, B - 60);
      if (cen) {
        const r = copia('rosa_ventos'); r.position.set(D + 105, 1.2, B - 60); r.scale.setScalar(1.25);
        agulha = r.getObjectByName('rosa_agulha');
        terreno.add(r);
      } else terreno.add(aro, agulha);

      // bandeira pirata num mastro no canto da mesa e lanternas acesas nos quatro cantos
      const mastro = new Mesh(new CylinderGeometry(1.4, 1.8, 84, 8), madeira); mastro.position.set(E - 7, 42, T - 7);
      pano = new Mesh(new PlaneGeometry(46, 29, 12, 4), new MeshStandardMaterial({ map: texBandeira, side: DoubleSide, roughness: 0.9 }));
      pano.position.set(E - 7 + 23, 68, T - 7);
      pano.userData.base = Float32Array.from(pano.geometry.attributes.position.array);
      terreno.add(mastro, pano);
      const fc = cen ? 9 : 7;
      chamas = [[D + fc, T - fc], [E - fc, B + fc], [D + fc, B + fc]].map(([x, z]) => {
        const halo = new Sprite(new SpriteMaterial({ map: texHalo, transparent: true, depthWrite: false, opacity: 0.7 })); halo.position.set(x, cen ? 27 : 24, z); halo.scale.setScalar(34);
        if (cen) { const l = copia('lanterna'); l.position.set(x, 14, z); terreno.add(l, halo); return halo; }
        const haste = new Mesh(new CylinderGeometry(1, 1, 14, 6), madeira); haste.position.set(x, 15, z);
        const luz = new Mesh(new SphereGeometry(3.6, 10, 8), new MeshBasicMaterial({ color: '#ffb84a' })); luz.position.set(x, 24, z);
        terreno.add(haste, luz, halo);
        return halo;
      });
      boias = []; tentaculos = [];
      if (cen) {
        const por = (nome, x, z, escala, giro = 0, y = 0, boia = false) => {
          const o = copia(nome); o.position.set(x, y, z); o.scale.setScalar(escala); o.rotation.y = giro; terreno.add(o);
          if (boia) { o.userData.y0 = y; o.userData.fase = x * 0.13; boias.push(o); }
          return o;
        };
        [[E - 150, cz + 50, 2.2, 'a'], [E - 190, cz + 95, 1.8, 'b'], [E - 118, cz + 112, 1.5, 'a'], [E - 170, cz + 10, 1.4, 'b']].forEach(([x, z, tam, qual], n) => {
          const o = por(`kraken_tentaculo_${qual}`, x, z, tam, n * 1.9, -4);
          o.userData.n = n; tentaculos.push(o);
        });
        por('rocha_caveira', E - 150, T + 10, 1.5, 0.5, -4);
        por('recife_a', cx - 170, B + 95, 1.6, 0.3, -2);
        por('recife_b', cx + 150, B + 120, 1.8, 2.2, -2);
        por('canhao_mesa', cx + 150, B + 120, 1.3, Math.PI / 2, 18);
        por('recife_b', D + 150, cz - 90, 1.5, 1, -2);
        por('bote', cx - 40, B + 70, 1.8, 0.5, 0.5, true);
        por('boia_barril', E - 50, B + 55, 2, 0, 0, true);
        por('boia_barril', D + 40, T - 60, 2, 1.4, 0, true);
        por('garrafa', cx + 40, B + 45, 2.2, 0.7, 0, true);
        por('garrafa', E - 40, cz - 70, 2.2, 2.7, 0, true);
        // jangada com as coisas do navegador: mapa, luneta e moedas
        const jangada = new Group(); jangada.position.set(cx - 150, 0.5, T - 75); jangada.rotation.y = 0.25;
        jangada.userData = { y0: 0.5, fase: 2 }; boias.push(jangada);
        const tabuas = new Mesh(new BoxGeometry(96, 4, 74), madeira); tabuas.position.y = -1;
        const mapa = copia('mapa_pergaminho'); mapa.position.set(-8, 1, 0); mapa.scale.setScalar(1.3);
        const luneta = copia('luneta'); luneta.position.set(14, 4, 22); luneta.rotation.y = 0.5;
        const moedas = copia('moedas'); moedas.position.set(36, 1, -22); moedas.scale.setScalar(1.4);
        const moedas2 = copia('moedas'); moedas2.position.set(28, 1, -12);
        jangada.add(tabuas, mapa, luneta, moedas, moedas2);
        terreno.add(jangada);
      }

      // kraken: tentáculos articulados saindo do mar
      const pele = new MeshStandardMaterial({ color: s.mapa === 'gelo' ? '#5d6f8f' : '#8a2f4a', roughness: 0.45, flatShading: true });
      juntas = [];
      if (!cen) [[E - 150, cz + 50, 1], [E - 185, cz + 95, 0.8], [E - 120, cz + 110, 0.65]].forEach(([x, z, tam], n) => {
        let pai = new Group(); pai.position.set(x, -6, z); pai.rotation.y = n * 2.1; pai.scale.setScalar(tam);
        terreno.add(pai);
        for (let i = 0; i < 8; i += 1) {
          const raio = 9 - i; const comp = 16;
          const gomo = new Mesh(new CylinderGeometry(raio - 1, raio, comp, 7), pele); gomo.position.y = comp / 2;
          const junta = new Group(); junta.position.y = i ? comp : 0; junta.add(gomo);
          junta.userData = { i, n };
          pai.add(junta); juntas.push(junta); pai = junta;
        }
      });

      // barbatana rondando
      if (cen) { barbatana = copia('barbatana'); barbatana.scale.setScalar(2.2); } else {
        barbatana = new Mesh(new ConeGeometry(6, 15, 3), new MeshStandardMaterial({ color: '#39424c', roughness: 0.6, flatShading: true }));
        barbatana.scale.z = 0.35;
      }
      terreno.add(barbatana);
      // clima de cada mapa: neve no gelo, brasas no vulcão, bruma baixa na névoa
      const tempo = CLIMA[s.mapa] || CLIMA.classico;
      fechado = tempo.fechado || [1.5, 5];
      nevoa = new Fog(tempo.nevoa || cor.mar[1], recuo * fechado[0], recuo * fechado[1]);
      ceus = { nevoa: tempo.nevoa || cor.mar[1], alto: tempo.alto || '#071421' };
      dia.refazer();
      flocos = null; brumas = [];
      if (tempo.flocos) {
        const n = Math.round(tempo.flocos * (leve ? 0.4 : 1));
        const p = new Float32Array(n * 3);
        for (let i = 0; i < n; i += 1) { p[i * 3] = cx + (acaso(i) - 0.5) * (caixa.w + 360); p[i * 3 + 1] = acaso(i + 0.3) * 230; p[i * 3 + 2] = cz + (acaso(i + 0.7) - 0.5) * (caixa.h + 360); }
        const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3));
        flocos = new Points(g, new PointsMaterial({ map: texFloco, color: tempo.cor, size: tempo.tam, transparent: true, depthWrite: false, opacity: 0.9, blending: tempo.sobe ? AdditiveBlending : NormalBlending }));
        flocos.userData = { sobe: tempo.sobe, vel: tempo.vel, largo: caixa.w + 360, fundo: caixa.h + 360 };
        flocos.frustumCulled = false;
        terreno.add(flocos);
      }
      for (let i = 0; i < (tempo.bruma || 0) * (leve ? 0.5 : 1); i += 1) {
        const b = new Sprite(new SpriteMaterial({ map: texFloco, color: '#dfe9e6', transparent: true, depthWrite: false, opacity: 0.16 }));
        b.scale.set(330, 120, 1);
        b.userData = { x: cx + (acaso(i + 0.1) - 0.5) * (caixa.w + 200), z: cz + (acaso(i + 0.5) - 0.5) * (caixa.h + 200), fase: i * 1.3 };
        brumas.push(b); terreno.add(b);
      }
      if (ligada) cena.fog = nevoa;

      // rosa dos ventos boiando ao lado do tabuleiro
      const disco = new Mesh(new PlaneGeometry(150, 150), new MeshBasicMaterial({ map: texRosa, transparent: true, depthWrite: false }));
      disco.rotation.x = -Math.PI / 2; disco.position.set(D + 105, 0.6, B - 60);
      disco.userData.fixo = true;
      if (!cen) terreno.add(disco);

      // cenário pirata fora do tabuleiro
      if (prontas) {
        const por = (nome, x, z, escala, giro = 0, y = -2.5) => { const o = copia(nome); o.position.set(x, y, z); o.scale.setScalar(escala); o.rotation.y = giro; terreno.add(o); };
        por('bau', D + 60, cz + 40, 2.6, -0.7, 0);
        por('ouro', D + 74, cz + 52, 2.2, 0.4, 0);
        por(gelo ? 'iceberg_a' : 'pedra_a', D + 64, cz + 44, 3.4, 1.3, -9);
        por('rum', D + 48, cz + 58, 2, 0.2, 0);
        if (!cen) por(gelo ? 'iceberg_a' : 'pedra_a', E - 120, T + 60, 6, 0.4);
        if (!cen) por('caveira', E - 118, T + 58, 2.2, 0.9, gelo ? 18 : 12);
        por('destrocos', E - 90, B - 40, 2.4, 1.2);
        por('barril', E - 60, B + 50, 1.4, 0.3, -3.5);
        por(gelo ? 'iceberg_b' : 'pedra_b', D + 90, T - 70, 5, 2.1);
        por('farol', D + 92, T - 72, 2.6, 0, gelo ? 10 : 6);
        por(gelo ? 'iceberg_a' : 'pedra_b', cx - 60, T - 150, 7, 1.1);
        por(gelo ? 'pinheiro_neve' : 'palmeira_a', cx - 58, T - 148, 3, 0.5, 8);
        por('ancora', D + 50, B + 60, 2, 0.8, -1);
        por('destrocos', cx + 120, T - 110, 2, 2.6);
        por(gelo ? 'iceberg_b' : 'pedra_a', cx + 40, B + 130, 4, 0.2);
        por('cabana', cx + 42, B + 128, 1.6, -0.6, gelo ? 9 : 5);
        por('barril', D + 150, cz - 90, 1.2, 1.9, -3.5);
      }
      mundo.add(terreno);

      if (cen && aves[0]?.isSprite) { aves.forEach((a) => { mundo.remove(a); a.material.dispose(); }); aves.length = 0; }
      while (aves.length < 6) {
        const a = cen ? copia('gaivota') : new Sprite(new SpriteMaterial({ map: texAve, transparent: true, depthWrite: false }));
        if (cen) a.scale.setScalar(3);
        a.userData = { raio: 120 + aves.length * 55, vel: 0.16 + aves.length * 0.03, fase: aves.length * 1.9, alto: 70 + aves.length * 9 };
        aves.push(a); mundo.add(a);
      }
      const mudou = !alvo.dist || centro.x !== cx || centro.z !== cz; // mapa novo ou celular girado: enquadra de novo
      centro.set(cx, 0, cz);
      medir(caixa.w, caixa.h);
      if (mudou) { Object.assign(alvo, { dist: mesa, az: deLado, x: cx, z: cz }); volta = null; delete canvas.dataset.mexida; }
      nevoa.near = recuo * fechado[0]; nevoa.far = recuo * fechado[1];
      oceano.nevoa(nevoa.color, nevoa.near, nevoa.far);
    }
    // X do tesouro em pé sobre o mapa
    const kx = `${prontas}|${s.xs}|${emPe}|${feito}`;
    if (kx !== chaveX) {
      chaveX = kx;
      mundo.remove(marcasX);
      marcasX = new Group();
      if (prontas) s.xs.forEach((c, i) => {
        const r = Math.floor(c / s.colunas); const k = c % s.colunas;
        const x = (emPe ? r : k) * U + U / 2 + (i % 3) * 4; const z = (emPe ? k : r) * U + U / 2;
        const o = copia('x_marca');
        o.position.set(x, altura(x, z) + 0.6, z); o.scale.setScalar(1.25); o.rotation.y = 0.3 + i;
        marcasX.add(o);
      });
      mundo.add(marcasX);
    }

    // fichas de caveira, barreiras e a tromba d'água da tempestade, em volume
    const meio = (c) => { const r = Math.floor(c / s.colunas); const k = c % s.colunas; return [(emPe ? r : k) * U + U / 2, (emPe ? k : r) * U + U / 2]; };
    const km = `${feito}|${s.muros}|${s.tempestade != null}|${s.ilhas.map((i) => (i.tipo === 'recurso' ? `${tintas[i.dono] ?? ''}${i.caveiras}` : '')).join(',')}`;
    if (km !== chaveM) {
      chaveM = km;
      mundo.remove(marcas);
      marcas = new Group(); tromba = null;
      s.ilhas.filter((i) => i.tipo === 'recurso').forEach((i) => {
        const [x, z] = meio(i.casas[0]);
        const cor = tintas[i.dono];
        const larg = 8 + i.caveiras * 10;
        const ficha = new Group();
        const aro = new Mesh(FORMA.caixa, tinta3(cor || '#ffe7a6')); aro.scale.set(larg + 2.4, 1.6, 14.4); aro.position.y = 0.8;
        const base = prontas ? copia('placa') : new Mesh(FORMA.caixa, tinta3('#7a1f18')); if (prontas) base.scale.x = larg / 10; else { base.scale.set(larg, 3, 12); base.position.y = 1.6; }
        ficha.add(aro, base);
        for (let k = 0; k < i.caveiras; k += 1) { const c = prontas ? copia('cranio') : caveira3(); c.position.set((k - (i.caveiras - 1) / 2) * 10, prontas ? 5.5 : 6.2, 0.5); ficha.add(c); }
        if (cor) { // bandeira do dono
          const mastro = new Mesh(FORMA.estaca, tinta3('#2c1708')); mastro.scale.set(0.45, 3, 0.45); mastro.position.set(-larg / 2 + 1, 13.5, -5);
          const pano3 = new Mesh(FORMA.pano, tinta3(cor, true)); pano3.position.set(-larg / 2 + 8.5, 22, -5);
          ficha.add(mastro, pano3);
        }
        ficha.position.set(x, altura(x, z), z);
        marcas.add(ficha);
      });
      s.muros.forEach((m) => {
        const [[ax, az], [bx, bz]] = m.split('|').map((c) => meio(Number(c)));
        const cerca = prontas ? copia('cerca') : new Group();
        if (!prontas) [-14, 0, 14].forEach((d, n) => {
          const e = new Mesh(FORMA.estaca, tinta3('#7a5a3a')); e.scale.set(1, 1.2 + (n % 2) * 0.25, 1); e.position.set(d, 3.5, 0); e.rotation.z = (n - 1) * 0.07;
          cerca.add(e);
        });
        if (!prontas) [3.2, 6.6].forEach((y) => { const t = new Mesh(FORMA.caixa, tinta3('#e2c78a')); t.scale.set(32, 1.5, 1.5); t.position.y = y; cerca.add(t); });
        cerca.position.set((ax + bx) / 2, 0, (az + bz) / 2);
        if (ax !== bx) cerca.rotation.y = Math.PI / 2;
        marcas.add(cerca);
      });
      juntar(marcas); // dezenas de caveiras e estacas iguais; a tromba gira e fica de fora
      if (s.tempestade != null) {
        tromba = new Group();
        const funil = new Mesh(FORMA.funil, new MeshStandardMaterial({ color: '#d6e8f2', transparent: true, opacity: 0.6, flatShading: true, side: DoubleSide, depthWrite: false }));
        funil.position.y = 24;
        const jorro = new Mesh(FORMA.jorro, new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }));
        jorro.rotation.x = Math.PI / 2; jorro.position.y = 0.8;
        const nuvem = new Group(); nuvem.position.y = 50;
        for (let n = 0; n < 7; n += 1) {
          const p = new Mesh(FORMA.moita, tinta3('#3d4656')); const a = n * 0.9;
          p.position.set(Math.cos(a) * (n ? 11 : 0), acaso(n * 3.1) * 4, Math.sin(a) * (n ? 11 : 0)); p.scale.set(9 + acaso(n) * 4, 6, 9 + acaso(n * 2) * 4);
          nuvem.add(p);
        }
        const raio = new Mesh(FORMA.raio, new MeshBasicMaterial({ color: '#ffe27a', side: DoubleSide }));
        raio.position.y = 26; raio.visible = false;
        tromba.add(funil, jorro, nuvem, raio);
        tromba.userData = { funil, jorro, nuvem, raio };
        const [x, z] = meio(s.tempestade); tromba.position.set(x, 0, z);
        marcas.add(tromba);
      }
      mundo.add(marcas);
    }
    dia.mirar(s, semCena());
    if (tromba && s.tempestade != null) { const [x, z] = meio(s.tempestade); tromba.userData.x = x; tromba.userData.z = z; }
    sombrear();
  }

  // Sombra de verdade só na vista livre e em aparelho que aguenta: morros, árvores, pedras, cercas e
  // marcas escurecem o chão. Ali o sol desce um pouco, para a sombra ficar comprida e dar para ver.
  function sombrear() {
    const sol = cena.getObjectByName('sol');
    if (!sol) return;
    const forcar = import.meta.env.DEV && sessionStorage.getItem('mare:sombra'); // para conferir em máquina sem placa de vídeo
    sol.castShadow = ligada && (!leve || Boolean(forcar)) && vb.w > 1;
    if (!sol.castShadow) { sol.position.set(-60, 120, 90); sol.target.position.set(0, 0, 0); return; }
    const m = Math.max(vb.w, vb.h) * 0.62;
    const cx = vb.x + vb.w / 2; const cz = vb.y + vb.h / 2;
    sol.target.position.set(cx, 0, cz);
    sol.position.set(cx - m * 2, m * 1.8, cz + m * 1.4);
    Object.assign(sol.shadow.camera, { left: -m, right: m, top: m, bottom: -m, near: 1, far: m * 6 });
    sol.shadow.camera.updateProjectionMatrix();
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.6;
    mundo.traverse((o) => {
      if (!o.isMesh) return;
      o.receiveShadow = true;
      o.castShadow = Boolean(o.material.isMeshStandardMaterial && !o.material.transparent);
    });
  }


  // ---------------------------------------------------------------- câmera e toques
  const centro = new Vector3();
  let recuo = 600; // medida do mar inteiro: limites de zoom e névoa
  let deLado = 0;
  let pousou = false; // a câmera parou sozinha perto do navio da pessoa
  const pouso = () => canvas.closest('.palco')?.dataset.pouso; // a casa dele, só na vez dela
  let mesa = 600; // distância em que a moldura enche o quadro, com a câmera de frente
  const medir = (w, h) => {
    const t = Math.tan((FOV * Math.PI) / 360);
    recuo = Math.max(h / 2 / t, w / 2 / t / camera.aspect) * FOLGA;
    // a borda de baixo é a mais perto da câmera: se os cantos dela cabem, o resto cabe
    // mapa largo em quadro alto (celular com as ações recolhidas): a mesa vira de lado e enche a tela
    deLado = camera.aspect < 1 && w > h && canvas.closest('.recolhida') ? Math.PI / 2 : 0;
    if (deLado) [w, h] = [h, w];
    mesa = (h / 2) * Math.cos(FRENTE) + Math.max((w / 2 + 18) / camera.aspect, (h / 2) * Math.sin(FRENTE) + 18) / t / 0.94;
  };
  const alvo = { az: 0, el: FRENTE, dist: 0, x: 0, z: 0 }; // para onde a câmera vai
  const atual = { az: 0.9, el: 0.5, dist: 0, x: 0, z: 0 }; // onde ela está
  const limitar = () => { // só o gesto da pessoa passa aqui
    pousou = false;
    canvas.dataset.mexida = ''; // mostra o botão Centralizar
    alvo.dist = Math.min(recuo * 1.7, Math.max(PERTO, alvo.dist));
    alvo.el = Math.min(1.45, Math.max(alvo.dist < 160 ? 0.45 : 0.3, alvo.el)); // rente ao navio a câmera não desce até as árvores
    alvo.x = Math.min(vb.x + vb.w, Math.max(vb.x, alvo.x));
    alvo.z = Math.min(vb.y + vb.h, Math.max(vb.y, alvo.z));
  };
  const dedos = new Map();
  let arrasto = 0;
  let inicio = 0;
  let pinca = 0;
  let meio = null;
  const raio = new Raycaster();
  const noChao = (e) => { // ponto do mapa sob o toque
    const r = canvas.getBoundingClientRect();
    const v = new Vector3(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, 0.5).unproject(camera).sub(camera.position);
    if (v.y >= 0) return null;
    // navio primeiro: quem toca na vela quer o navio, não a casa que fica atrás dele
    raio.set(camera.position, v.clone().normalize());
    let perto = null;
    navios().forEach(([raiz, casa]) => { const d = raio.intersectObject(raiz, true)[0]?.distance; if (d != null && (!perto || d < perto[0])) perto = [d, casa]; });
    if (perto) return { casa: perto[1] };
    let p = camera.position.clone().addScaledVector(v, -camera.position.y / v.y);
    for (let i = 0; i < 4; i += 1) p = camera.position.clone().addScaledVector(v, (altura(p.x, p.z) - camera.position.y) / v.y); // sobe até o relevo
    return p;
  };
  const desce = (e) => {
    if (!ligada) return;
    canvas.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
    volta = null; // quem mexe na câmera fica com ela
    if (dedos.size === 1) { arrasto = 0; inicio = performance.now(); } else arrasto = 99; // dois dedos nunca são jogada
    pinca = 0; meio = null;
  };
  const move = (e) => {
    const antes = dedos.get(e.pointerId);
    if (!ligada || !antes) return;
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
    const dx = e.clientX - antes[0]; const dy = e.clientY - antes[1];
    if (dedos.size === 1) {
      arrasto += Math.abs(dx) + Math.abs(dy);
      if (arrasto < 8) return;
      if (e.shiftKey || e.buttons === 2) mover(dx, dy); else { alvo.az -= dx * 0.006; alvo.el += dy * 0.005; }
    } else if (dedos.size === 2) {
      const [a, b] = [...dedos.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (pinca) alvo.dist *= pinca / d;
      if (meio) mover(m[0] - meio[0], m[1] - meio[1]);
      pinca = d; meio = m; arrasto = 99;
    }
    limitar();
  };
  function mover(dx, dy) { // arrasta o mapa no plano do chão
    const k = alvo.dist / canvas.clientHeight;
    alvo.x -= (Math.cos(alvo.az) * dx + Math.sin(alvo.az) * dy) * k;
    alvo.z -= (-Math.sin(alvo.az) * dx + Math.cos(alvo.az) * dy) * k;
  }
  const sobe = (e) => {
    if (!dedos.delete(e.pointerId) || !ligada) return;
    pinca = 0; meio = null;
    if (e.button !== 0 || dedos.size || arrasto >= 8 || performance.now() - inicio > 600 || !estado) return;
    const p = noChao(e);
    if (!p) return;
    if (p.casa != null) { aoCasa(p.casa); return; }
    const a = Math.floor(p.x / U); const b = Math.floor(p.z / U);
    const [lin, col] = deitado ? [a, b] : [b, a];
    if (lin >= 0 && col >= 0 && col < estado.colunas && lin < linhasDe(estado)) aoCasa(lin * estado.colunas + col);
  };
  const roda = (e) => { if (!ligada) return; e.preventDefault(); volta = null; alvo.dist *= Math.exp(e.deltaY * 0.0012); limitar(); };
  const duplo = () => { volta = null; pousou = false; delete canvas.dataset.mexida; if (ligada) Object.assign(alvo, { az: deLado, el: FRENTE, dist: mesa, x: centro.x, z: centro.z }); };
  canvas.addEventListener('pointerdown', desce);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', sobe);
  canvas.addEventListener('pointercancel', (e) => dedos.delete(e.pointerId));
  canvas.addEventListener('wheel', roda, { passive: false });
  // botão Ampliar da mesa: chega ao navio da pessoa e o segue; com a câmera em um lance, vale para quando ela voltar
  canvas.addEventListener('aproximar', ({ detail: { casa, zoom, mudou } }) => {
    if (!ligada || !estado) return;
    if (zoom <= 1) { duplo(); return; }
    if (mudou) volta = null;
    const r = Math.floor(casa / estado.colunas); const c = casa % estado.colunas;
    Object.assign(volta || alvo, { x: (deitado ? r : c) * U + U / 2, z: (deitado ? c : r) * U + U / 2 }, mudou && { dist: 520 / zoom, el: 0.65 });
    canvas.dataset.mexida = '';
  });
  canvas.addEventListener('recentrar', duplo); // botão do Tabuleiro; toque duplo não serve, porque o primeiro toque já joga
  canvas.addEventListener('contextmenu', (e) => { if (ligada) e.preventDefault(); });

  function quadro(dt, agora) {
    if (!ligada) return;
    const k = 1 - Math.exp(-dt * 6);
    ['az', 'el', 'dist', 'x', 'z'].forEach((c) => { atual[c] += (alvo[c] - atual[c]) * k; });
    const chaoDist = Math.cos(atual.el) * atual.dist;
    camera.position.set(atual.x + Math.sin(atual.az) * chaoDist, Math.sin(atual.el) * atual.dist, atual.z + Math.cos(atual.az) * chaoDist);
    camera.lookAt(atual.x, 0, atual.z);
    relogio = agora; quadros += 1;
    if (!querCalma()) vento.value = agora;
    if (volta && agora > fimFoco) {
      Object.assign(alvo, volta); volta = null;
      if (pouso() && canvas.dataset.mexida == null && alvo.dist > POUSO) { // quem via o mar todo volta para perto do próprio navio, com os passos dele à vista
        const casa = Number(pouso()); const r = Math.floor(casa / estado.colunas); const c = casa % estado.colunas;
        Object.assign(alvo, { dist: POUSO, x: (deitado ? r : c) * U + U / 2, z: (deitado ? c : r) * U + U / 2 });
        pousou = true; canvas.dataset.mexida = '';
      }
    }
    if (pousou && !pouso()) duplo();
    detalhar();
    if (flocos) {
      const p = flocos.geometry.attributes.position; const { sobe, vel, largo } = flocos.userData;
      for (let i = 0; i < p.count; i += 1) {
        let y = p.getY(i) + (sobe ? vel : -vel) * dt * (0.6 + acaso(i) * 0.8);
        if (y < 0) y += 230; else if (y > 230) y -= 230;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(agora * 0.8 + i) * dt * 6 + (p.getX(i) > centro.x + largo / 2 ? -largo : dt * 5));
      }
      p.needsUpdate = true;
    }
    brumas.forEach((b) => { const { x, z, fase } = b.userData; b.position.set(x + Math.sin(agora * 0.07 + fase) * 90, 16 + Math.sin(agora * 0.2 + fase) * 6, z + Math.cos(agora * 0.05 + fase) * 60); });
    oceano?.tique(agora); marMapa?.tique(agora);
    if (oceano) dia.quadro(dt, agora, { tromba: tromba?.position, caixa: vb, ceus, nevoa, oceano });
    if (tromba) {
      const { funil, jorro, nuvem, raio, x, z } = tromba.userData;
      const passo = Math.min(1, dt * 2.5);
      tromba.position.x += (x - tromba.position.x) * passo; tromba.position.z += (z - tromba.position.z) * passo;
      funil.rotation.y = agora * 2.4; nuvem.rotation.y = -agora * 0.35;
      jorro.scale.setScalar(1 + 0.25 * Math.sin(agora * 5));
      raio.visible = !querCalma() && (agora % 3.7) < 0.14;
      raio.quaternion.copy(camera.quaternion);
    }
    if (agulha) agulha.rotation.y = Math.sin(agora * 0.7) * 0.12 + Math.sin(agora * 5.3) * 0.015;
    if (pano) {
      const p = pano.geometry.attributes.position; const b = pano.userData.base;
      for (let i = 0; i < p.count; i += 1) { const solto = (b[i * 3] + 23) / 46; p.setZ(i, Math.sin(b[i * 3] * 0.22 - agora * 5) * 3.2 * solto); }
      p.needsUpdate = true;
    }
    chamas.forEach((h, i) => { h.scale.setScalar(32 * (1 + dia.hora.quanto.value * 1.1) + Math.sin(agora * 9 + i * 2) * 3 + Math.sin(agora * 23 + i) * 1.5); });
    juntas.forEach((j) => {
      const { i, n } = j.userData;
      j.rotation.z = 0.1 + i * 0.045 + Math.sin(agora * 0.9 + n * 1.7 - i * 0.55) * 0.16;
      j.rotation.x = Math.cos(agora * 0.7 + n - i * 0.4) * 0.09;
    });
    if (barbatana) {
      const t = agora * 0.35;
      barbatana.position.set(centro.x + Math.cos(t) * (vb.w / 2 + 70), -1 + Math.sin(agora * 2) * 0.8, centro.z + vb.h / 2 + 90 + Math.sin(t * 2) * 30);
      barbatana.rotation.y = Math.atan2(-Math.cos(t * 2) * 60, -Math.sin(t) * (vb.w / 2 + 70));
    }
    boias.forEach((o) => { o.position.y = o.userData.y0 + Math.sin(agora * 1.3 + o.userData.fase) * 0.9; o.rotation.z = Math.sin(agora * 0.9 + o.userData.fase) * 0.06; });
    tentaculos.forEach((o) => {
      const { n } = o.userData;
      o.rotation.z = Math.sin(agora * 0.8 + n * 1.7) * 0.14; o.rotation.x = Math.cos(agora * 0.6 + n) * 0.1;
      o.position.y = -6 + Math.sin(agora * 0.35 + n * 2.1) * 5;
    });
    {
      const t = agora * 0.05 + 2; const rx = vb.w / 2 + 210; const rz = vb.h / 2 + 190;
      fantasma.raiz.position.set(centro.x + Math.cos(t) * rx, 0, centro.z + Math.sin(t) * rz);
      fantasma.raiz.rotation.y = Math.atan2(-Math.cos(t) * rz, -Math.sin(t) * rx);
      fantasma.balancar(agora, 1.3, 3);
    }
    aves.forEach((a) => {
      const { raio, vel, fase, alto } = a.userData;
      const t = agora * vel + fase;
      a.position.set(centro.x + Math.cos(t) * raio * 1.5, alto + Math.sin(t * 2.3) * 6, centro.z + Math.sin(t) * raio);
      a.visible = a.position.distanceTo(camera.position) > 190; // de perto a gaivota passava na frente da câmera como um papel enorme
      if (a.isSprite) { a.scale.set(16, 8 * (0.55 + 0.45 * Math.sin(agora * 7 + fase)), 1); return; } // bater de asas
      a.rotation.y = Math.atan2(-Math.cos(t) * raio, -Math.sin(t) * raio * 1.5);
      const bate = Math.sin(agora * 7 + fase) * 0.6;
      a.getObjectByName('asa_e').rotation.x = bate; a.getObjectByName('asa_d').rotation.x = -bate;
    });
  }

  return {
    camera, montar, pintar, altura, quadro, claro: dia.claro,
    get ligada() { return ligada; },
    /** Distância da câmera ao ponto que ela olha. */
    get dist() { return atual.dist; },
    /** A câmera está em movimento (dedo na tela ou ainda chegando ao destino). */
    get mexendo() { return dedos.size > 0 || Math.abs(alvo.dist - atual.dist) > 2 || Math.abs(alvo.az - atual.az) + Math.abs(alvo.el - atual.el) > 0.01 || Math.abs(alvo.x - atual.x) + Math.abs(alvo.z - atual.z) > 2; },
    /** Chega perto de um ponto do mapa por alguns segundos (batalha, tesouro) e volta sozinha. */
    /** Aproxima a câmera de um ponto por `seg` segundos. `perto` é a fração do recuo; `rumo` é o ângulo da linha entre dois navios, para a câmera pegar os dois de lado. */
    /** Aproxima a câmera de um lance. `perto` é a distância na medida da cena (casa = 40), igual em mar pequeno e gigantesco. */
    focar(x, z, seg = 2.6, perto = 200, rumo = null) {
      if (!ligada || dedos.size || querCalma()) return;
      volta ??= { ...alvo };
      Object.assign(alvo, { x, z, dist: Math.min(recuo, perto / Math.min(1, camera.aspect)), el: 0.6 });
      if (rumo != null) { // o giro mais curto até um dos quatro ângulos de três quartos
        const giros = [0.8, -0.8, Math.PI + 0.8, Math.PI - 0.8].map((a) => { const d = rumo + Math.PI / 2 + a - alvo.az; return Math.atan2(Math.sin(d), Math.cos(d)); });
        alvo.az += giros.reduce((m, d) => (Math.abs(d) < Math.abs(m) ? d : m));
        alvo.el = 0.5;
      }
      fimFoco = relogio + seg;
    },
    aliviar() { if (leve) return; leve = true; feito = ''; if (estado && ligada) montar(estado, deitado, vb, pecas); },
    ligar(on) {
      ligada = on;
      mundo.visible = on;
      cena.fog = on ? nevoa : null;
      if (!on) dia.desligar();
      ultimo = ''; visto = '';
      sombrear();
      if (on && querCalma()) Object.assign(atual, alvo, { dist: alvo.dist || mesa });
      else if (on) Object.assign(atual, { az: alvo.az + 0.9, el: 0.45, dist: (alvo.dist || mesa) * 1.5, x: alvo.x, z: alvo.z }); // chega voando
    },
    ajustar(larg, alt) {
      camera.aspect = larg / alt;
      camera.updateProjectionMatrix();
      if (vb.w > 1) { const antes = mesa; medir(vb.w, vb.h); [alvo, volta].forEach((v) => { if (v && (v.dist === antes || !v.dist)) Object.assign(v, { dist: mesa, az: deLado }); }); if (nevoa) { nevoa.near = recuo * fechado[0]; nevoa.far = recuo * fechado[1]; oceano?.nevoa(nevoa.color, nevoa.near, nevoa.far); } }
    },
    fechar() { ligada = false; estado = null; oceano?.descartar(); marMapa?.descartar(); dia.descartar(); fantasma.descartar(); texBandeira.dispose(); texHalo.dispose(); texFloco.dispose(); fotoPerto.dispose(); foto.dispose(); texRosa.dispose(); texAve.dispose(); chao.dispose(); },
  };
}
