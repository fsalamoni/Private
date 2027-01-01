/**
 * Camada 3D sobre o mapa: navios, tiros, fumaça, naufrágios e baús.
 * É só enfeite: lê o estado e o diário, nunca decide nada nem recebe toques.
 * Carregada sob demanda; se o WebGL falhar, o mapa segue com os navios desenhados em SVG.
 */
import { useEffect, useRef } from 'react';
import {
  AdditiveBlending, AmbientLight, BoxGeometry, CanvasTexture, Color, ConeGeometry, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, RingGeometry, Scene, SphereGeometry, Sprite, SpriteMaterial, WebGLRenderer,
} from 'three';
import { TESOUROS } from '../engine/data.js';
import { carregar, copia } from './modelos.js';
import { criarNavio } from './navio3d.js';
import { projetar, U } from './Tabuleiro.jsx';
import { paleta } from './Tema.jsx';
import { criarVista } from './vista.js';
import { velaDe } from './visuais.jsx';

const ELEV = (52 * Math.PI) / 180; // inclinação da câmera: de cima, mas vendo o costado
const SEN = Math.sin(ELEV);
const COS = Math.cos(ELEV);
const ESCALA = 1.3; // miniatura um pouco maior que a casa, para ler bem no celular

/** Cores do navio de um jogador: a vela que ele escolheu e, sem listra própria, a listra na cor do dono. */
const visualDe = (jogador, cor) => { const v = velaDe(jogador?.visual); return { cor, pano: v.cor, faixa: v.faixa || cor }; };

const TONS = { bom: ['#ffd65a', '#fff3b0'], rival: ['#7fe3d0', '#d9fff6'], ruim: ['#8b6bb0', '#3a2a4a'] };

function bolha() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, '#fff'); g.addColorStop(0.45, 'rgb(255 255 255 / .55)'); g.addColorStop(1, 'rgb(255 255 255 / 0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

function criarCena(canvas, aoMata, aoCasa) {
  const render = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const cena = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
  cena.add(new HemisphereLight('#dff3ff', '#274a5e', 1.5), new AmbientLight('#ffffff', 0.35));
  const sol = new DirectionalLight('#fff1d0', 2.2);
  sol.position.set(-60, 120, 90);
  cena.add(sol);
  const contra = new DirectionalLight('#8fd0ff', 0.9); // contraluz fria: recorta velas e casco contra o mar
  contra.position.set(90, 60, -80);
  cena.add(contra);
  let qualidade = 1; // cai para 0.5 se o aparelho não mantiver o ritmo

  const navios = new Map(); // id → { modelo, alvo, yaw, fase, dono, vidas, afunda }
  const agenda = []; // [quando, fn]
  const vivos = []; // partículas e objetos temporários com `passo(dt)` → false quando acabam
  let estado = null;
  let caixa = { x: 0, y: 0, w: 1, h: 1 };
  let deitado = false;
  let agora = 0;
  let clarao = 0;
  let est = SEN; // na vista de cima o Z é esticado; na vista livre as casas são quadradas (1)
  const vista = criarVista(cena, render, canvas, (c) => aoCasa(c),
    () => (estado ? estado.navios.map((n) => [navios.get(n.id)?.modelo.raiz, n.casa]).filter(([raiz, casa]) => raiz && casa != null) : []));

  /** Centro da casa no chão 3D. O eixo Z é esticado para a projeção cair exatamente sobre o SVG. */
  const chao = (casa) => { const [x, y] = projetar(estado, casa, deitado); return [x + U / 2, (y + U / 2 + 3 * (est < 1)) / est]; };
  const depois = (ms, fn) => agenda.push([agora + ms / 1000, fn]);

  // ---------------------------------------------------------------- partículas
  const textura = bolha();
  const reserva = [];
  function faisca(x, y, z, { cor = '#fff', n = 8, forca = 14, sobe = 10, vida = 0.8, tam = 5, cresce = 2, peso = 0, soma = false } = {}) {
    for (let i = 0; i < Math.ceil(n * qualidade); i += 1) {
      const s = reserva.pop() || new Sprite(new SpriteMaterial({ map: textura, transparent: true, depthWrite: false }));
      s.material.color.set(cor);
      s.material.blending = soma ? AdditiveBlending : 1;
      s.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const f = forca * (0.4 + Math.random() * 0.6);
      const v = [Math.cos(a) * f, sobe * (0.5 + Math.random()), Math.sin(a) * f];
      const dura = vida * (0.7 + Math.random() * 0.6);
      let t = 0;
      cena.add(s);
      vivos.push((dt) => {
        t += dt;
        v[1] -= peso * dt;
        s.position.x += v[0] * dt; s.position.y += v[1] * dt; s.position.z += v[2] * dt;
        const k = t / dura;
        s.scale.setScalar(tam * (1 + cresce * k));
        s.material.opacity = Math.max(0, 1 - k * k);
        if (k < 1) return true;
        cena.remove(s); reserva.push(s);
        return false;
      });
    }
  }
  const fumaca = (x, y, z, n = 6) => faisca(x, y, z, { cor: '#d9d4cc', n, forca: 5, sobe: 9, vida: 1.1, tam: 5, cresce: 2.5 });
  // Anel que se abre na água: onda de choque do tiro, da queda e do naufrágio.
  const geoAnel = new RingGeometry(0.82, 1, 28);
  geoAnel.rotateX(-Math.PI / 2);
  function anel(x, z, { cor = '#e8fbff', raio = 16, vida = 0.8 } = {}) {
    const m = new Mesh(geoAnel, new MeshBasicMaterial({ color: cor, transparent: true, depthWrite: false }));
    m.position.set(x, 0.5, z);
    cena.add(m);
    let t = 0;
    vivos.push((dt) => {
      t += dt / vida;
      m.scale.setScalar(2 + raio * (1 - (1 - t) ** 2));
      m.material.opacity = 0.8 * (1 - t);
      if (t < 1) return true;
      cena.remove(m); m.material.dispose();
      return false;
    });
  }
  const fogo = (x, y, z) => {
    faisca(x, y, z, { cor: '#ffb43a', n: 10, forca: 12, sobe: 12, vida: 0.45, tam: 6, soma: true });
    faisca(x, y, z, { cor: '#fff6d0', n: 1, forca: 0, sobe: 0, vida: 0.18, tam: 16, cresce: 0.6, soma: true }); // clarão
    faisca(x, y, z, { cor: '#3a2412', n: 6, forca: 18, sobe: 20, vida: 0.8, tam: 1.6, cresce: 0, peso: 70 }); // lascas
    fumaca(x, y + 2, z, 8);
  };
  const espirro = (x, z) => { faisca(x, 0, z, { cor: '#e8fbff', n: 12, forca: 9, sobe: 22, vida: 0.7, tam: 3.5, cresce: 0.6, peso: 60 }); anel(x, z); };

  // Sombras de nuvem passando devagar: dão profundidade ao mapa sem custar quase nada.
  const nuvens = [0, 1, 2].map((i) => {
    const s = new Sprite(new SpriteMaterial({ map: textura, color: '#020b12', transparent: true, opacity: 0.16, depthWrite: false, depthTest: false }));
    s.renderOrder = -1; // por baixo dos navios
    s.userData = { fase: i * 0.37, faixa: 0.2 + i * 0.3, vel: 0.012 + i * 0.004 };
    cena.add(s);
    return s;
  });

  // ---------------------------------------------------------------- tiros
  const geoBala = new SphereGeometry(1.1, 8, 6);
  const matBala = new MeshStandardMaterial({ color: '#15181b', roughness: 0.4, metalness: 0.5 });
  function salva(de, para, acerta) {
    const [ax, az] = de;
    fogo(ax, 6, az);
    for (let i = 0; i < 3; i += 1) {
      depois(i * 90, () => {
        const erro = acerta ? 3 : 16;
        const bx = para[0] + (Math.random() - 0.5) * erro + (acerta ? 0 : (para[0] - ax) * 0.25);
        const bz = para[1] + (Math.random() - 0.5) * erro + (acerta ? 0 : (para[1] - az) * 0.25);
        const bala = new Mesh(geoBala, matBala);
        cena.add(bala);
        let t = 0;
        vivos.push((dt) => {
          t += dt / 0.42;
          bala.position.set(ax + (bx - ax) * t, 6 + Math.sin(Math.PI * t) * 16 - 6 * t, az + (bz - az) * t);
          if (t < 1) return true;
          cena.remove(bala);
          if (acerta) { fogo(bx, 5, bz); anel(bx, bz, { cor: '#ffd9a0', raio: 22, vida: 0.5 }); } else espirro(bx, bz);
          return false;
        });
      });
    }
  }

  // ---------------------------------------------------------------- baú
  const geoBau = new BoxGeometry(11, 6, 7);
  const geoTampa = new BoxGeometry(11.4, 2.4, 7.4);
  const geoFeixe = new ConeGeometry(9, 34, 14, 1, true);
  function bau(x, z, tom) {
    const [brilho, claro] = TONS[tom] || TONS.bom;
    const g = new Group();
    const madeira = new MeshStandardMaterial({ color: '#8a4f23', roughness: 0.8, flatShading: true });
    const ouro = new MeshStandardMaterial({ color: '#f2b632', roughness: 0.35, metalness: 0.7 });
    const caixa3 = new Mesh(geoBau, madeira);
    caixa3.position.y = 3;
    const cinta = new Mesh(new BoxGeometry(2.2, 6.3, 7.3), ouro);
    cinta.position.y = 3;
    const eixo = new Group(); // dobradiça no fundo da tampa
    eixo.position.set(0, 6, -3.5);
    const tampa = new Mesh(geoTampa, madeira);
    tampa.position.set(0, 1.2, 3.5);
    const fecho = new Mesh(new BoxGeometry(2.2, 2.7, 7.6), ouro);
    fecho.position.set(0, 1.2, 3.5);
    eixo.add(tampa, fecho);
    const feixe = new Mesh(geoFeixe, new MeshBasicMaterial({ color: new Color(brilho), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: 2 }));
    feixe.position.y = 22; feixe.rotation.x = Math.PI;
    g.add(feixe);
    let tampa3 = eixo; // o que gira para abrir
    let giro = -1.9;
    let tesouro = null;
    if (prontas) { // miniatura pronta no lugar das caixas
      const m = copia('bau');
      m.scale.setScalar(0.55);
      tampa3 = m.getObjectByName('bau_tampa'); giro = -1.7;
      tesouro = copia('ouro'); tesouro.visible = false; m.add(tesouro);
      g.add(m);
    } else g.add(caixa3, cinta, eixo);
    g.position.set(x, 0, z);
    g.rotation.y = -0.45;
    cena.add(g);
    let t = 0;
    let abriu = false;
    vivos.push((dt) => {
      t += dt;
      const sobe = Math.min(1, t / 0.45);
      const some = Math.max(0, (t - 2.5) / 0.4);
      g.scale.setScalar(1.25 * (1 - (1 - sobe) ** 3) * (1 - some));
      g.position.y = -7 * (1 - sobe) + Math.sin(Math.min(1, t / 0.6) * Math.PI) * 3;
      const abre = Math.min(1, Math.max(0, (t - 0.6) / 0.35));
      tampa3.rotation.x = giro * (1 - (1 - abre) ** 2);
      if (tesouro) tesouro.visible = abre > 0.2 && tom !== 'ruim';
      feixe.material.opacity = abre * 0.42 * (1 - some);
      if (abre > 0.3 && !abriu) {
        abriu = true;
        anel(x, z, { cor: brilho, raio: 26, vida: 0.9 });
        faisca(x, 8, z, { cor: brilho, n: 22, forca: 16, sobe: 34, vida: 1.1, tam: 2.8, cresce: 0.3, peso: 70, soma: tom !== 'ruim' });
        faisca(x, 9, z, { cor: claro, n: 8, forca: 6, sobe: 12, vida: 1.2, tam: 6, cresce: 2, soma: tom !== 'ruim' });
      }
      if (t < 2.9) return true;
      cena.remove(g); madeira.dispose(); ouro.dispose(); feixe.material.dispose();
      return false;
    });
  }

  // ---------------------------------------------------------------- mata das ilhas (miniaturas prontas)
  let prontas = false; // 'ilhas' e 'pecas' já baixaram
  let mata = null;
  let plantado = '';
  let tintas = {};
  function plantar() {
    if (!prontas || !estado) return;
    const chave = `${vista.ligada}|${estado.mapa}|${deitado}|${estado.casas.join('')}|${estado.gelo || ''}|${estado.ilhas.map((i) => i.dono || '')}`;
    if (chave === plantado) return;
    plantado = chave;
    if (mata) { cena.remove(mata); mata.children.forEach((o) => Object.values(o.userData.materiais || {}).forEach((m) => m.dispose())); }
    mata = new Group();
    const por = (nome, x, z, escala, giro = 0) => {
      const o = copia(nome);
      o.position.set(x, vista.ligada ? vista.altura(x, z) : 0, z); o.scale.setScalar(escala); o.rotation.y = giro;
      mata.add(o);
      return o;
    };
    // Construções ocupam a segunda casa da ilha: a primeira guarda caveiras, barril e bandeira.
    const obra = new Map(); // casa → [miniatura, ilha], ou null para deixar vazia
    let maior = null;
    estado.ilhas.forEach((ilha, i) => {
      const vaga = ilha.casas[1];
      if (i === estado.vulcao) ilha.casas.forEach((c) => obra.set(c, null)); // o vulcão toma a ilha toda
      else if (vaga == null) return;
      else if (ilha.tipo === 'recurso' && ilha.dono) obra.set(vaga, ['forte', ilha]);
      else if (ilha.tipo === 'mercante') obra.set(vaga, ['mercado', ilha]);
      else if (ilha.tipo === 'normal' && ilha.casas.length > (maior?.casas.length || 1)) maior = ilha;
    });
    if (maior) obra.set(maior.casas[0], ['farol', maior]);
    const pinheiro = paleta(estado.mapa).pinheiro;
    estado.casas.forEach((v, c) => {
      if (v < 0) return;
      const ilha = estado.ilhas[v];
      if (obra.has(c)) {
        if (!obra.get(c)) return;
        const [nome] = obra.get(c);
        const o = por(nome, ...chao(c), nome === 'farol' ? 1.5 : 1.3, -0.5);
        if (nome === 'forte') Object.values(o.userData.materiais).forEach((m) => m.color.set(tintas[ilha.dono] || '#fff'));
        return;
      }
      if (ilha.tipo !== 'normal' && ilha.casas.indexOf(c) === 0) return; // ali ficam caveiras, barril e bandeira
      const [x, y] = projetar(estado, c, deitado);
      // mesmo lugar da palmeira desenhada
      por(pinheiro ? 'pinheiro_neve' : c % 2 ? 'palmeira_a' : 'palmeira_b', x + 13 + ((c * 7) % 14), (y + 24 + ((c * 5) % 7)) / est, 1.5 + ((c * 3) % 5) * 0.08, c * 1.7);
      if (c % 3 === 0) por(c % 2 ? 'pedra_a' : 'arbusto', x + 30 - ((c * 5) % 9), (y + 12 + ((c * 7) % 8)) / est, 1);
    });
    // Cais na beira do porto, apontando para a ilha.
    estado.ilhas.forEach((ilha) => ilha.portos.forEach((c) => {
      const terra = [1, -1, estado.colunas, -estado.colunas].map((d) => c + d)
        .find((n) => ilha.casas.includes(n) && Math.abs((n % estado.colunas) - (c % estado.colunas)) < 2);
      if (terra == null) return;
      const [ax, az] = chao(c);
      const [bx, bz] = chao(terra);
      por('cais', ax + (bx - ax) * 0.42, az + (bz - az) * 0.42, 0.9, Math.atan2(-(bz - az), bx - ax));
    }));
    if (estado.vulcao != null) {
      const casas = estado.ilhas[estado.vulcao].casas.map(chao);
      por('vulcao', casas.reduce((a, p) => a + p[0], 0) / casas.length, casas.reduce((a, p) => a + p[1], 0) / casas.length, casas.length > 1 ? 0.8 : 0.5);
    }
    estado.gelo?.forEach((c) => por(c % 2 ? 'iceberg_a' : 'iceberg_b', ...chao(c), 1.5, c * 2.1));
    cena.add(mata);
    aoMata(true);
  }
  let fechada = false;
  carregar('ilhas', 'pecas').then(() => { if (fechada) return; prontas = true; if (estado && vista.ligada) vista.montar(estado, deitado, caixa, prontas, tintas); plantar(); }, () => {});

  // ---------------------------------------------------------------- estado → cena
  const maisPerto = (dono, alvo) => {
    let melhor = null;
    navios.forEach((n) => {
      if (n.dono !== dono || n.afunda) return;
      const d = (n.modelo.raiz.position.x - alvo[0]) ** 2 + (n.modelo.raiz.position.z - alvo[1]) ** 2;
      if (!melhor || d < melhor.d) melhor = { n, d };
    });
    return melhor?.n;
  };

  function acontecer(d, antes, s) {
    if (d.tipo === 'batalha') {
      const alvo = chao(d.casa);
      const atacante = maisPerto(d.quem, alvo);
      if (!atacante) return;
      const de = [atacante.modelo.raiz.position.x, atacante.modelo.raiz.position.z];
      atacante.mira = Math.atan2(-(alvo[1] - de[1]), alvo[0] - de[0]) + Math.PI / 2; // vira o costado para o alvo
      salva(de, alvo, d.venceu);
      vista.focar((de[0] + alvo[0]) / 2, (de[1] + alvo[1]) / 2, 2.4);
      depois(380, () => salva(alvo, de, !d.venceu));
      depois(900, () => { (d.venceu ? navios.get(antes.navios.find((n) => n.casa === d.casa)?.id) : atacante)?.tremer(); });
      depois(1600, () => { atacante.mira = null; });
    } else if (d.tipo === 'tesouro') {
      const sumiu = antes.xs.find((x, i) => s.xs[i] !== x) ?? antes.xs[0];
      if (sumiu == null) return;
      const [x, z] = chao(sumiu);
      bau(x, z, TESOUROS.find((t) => t.id === d.carta)?.tom);
      vista.focar(x, z, 3);
    } else if (d.tipo === 'conquista' && d.ilha != null) {
      const [x, z] = chao(s.ilhas[d.ilha].casas[0]);
      const cor = navios.size ? [...navios.values()].find((n) => n.dono === d.quem)?.cor : null;
      depois(antes.seq ? 900 : 0, () => faisca(x, 12, z, { cor: cor || '#ffe27a', n: 18, forca: 20, sobe: 26, vida: 0.9, tam: 3, cresce: 0.4, peso: 50, soma: true }));
    } else if (d.tipo === 'tempestade') {
      clarao = 1;
    } else if (d.tipo === 'construiu' && d.casa != null) {
      const [x, z] = chao(d.casa);
      espirro(x, z);
      faisca(x, 10, z, { cor: '#ffe27a', n: 8, forca: 10, sobe: 14, vida: 0.7, tam: 2.5, soma: true });
    }
  }

  /** Troca entre a vista de cima, alinhada ao mapa desenhado, e a vista livre com relevo. */
  function modo(livre) {
    if (livre === vista.ligada) return;
    est = livre ? 1 : SEN;
    vista.ligar(livre);
    render.setClearColor(0, 0);
    if (estado) sincronizar(estado, tintas, deitado, true);
    if (medida) ajustar(...medida);
  }

  function sincronizar(s, cores, emPe, trocou = false) {
    const antes = estado;
    const virou = trocou || deitado !== emPe;
    estado = s;
    deitado = emPe;
    tintas = cores;
    if (vista.ligada) vista.montar(s, emPe, caixa, prontas, cores);
    plantar();
    const novos = antes ? s.diario.filter((d) => d.seq > antes.seq) : [];
    const houveBatalha = novos.some((d) => d.tipo === 'batalha');

    const presentes = new Set();
    s.navios.forEach((n) => {
      presentes.add(n.id);
      const [x, z] = chao(n.casa);
      let o = navios.get(n.id);
      if (o?.afunda != null) { cena.remove(o.modelo.raiz); o.modelo.descartar(); navios.delete(n.id); o = null; } // o replay voltou: o navio reaparece
      if (!o) {
        const cor = cores[n.dono];
        const modelo = criarNavio(visualDe(s.jogadores.find((j) => j.id === n.dono), cor));
        modelo.raiz.position.set(x, 0, z);
        modelo.raiz.scale.setScalar(antes ? 0.01 : ESCALA);
        modelo.raiz.rotation.y = -0.45;
        cena.add(modelo.raiz);
        o = { modelo, yaw: -0.45,fase: Math.random() * 6, dono: n.dono, cor, treme: 0, tremer() { o.treme = 0.5; } };
        navios.set(n.id, o);
      }
      if (virou) o.modelo.raiz.position.set(x, 0, z);
      o.alvo = [x, z];
      // o dano aparece depois dos tiros, não antes
      const aplicar = () => { o.vidas = n.vidas; o.modelo.montar(n); };
      if (houveBatalha && o.vidas != null && n.vidas < o.vidas) depois(900, aplicar); else aplicar();
    });
    navios.forEach((o, id) => {
      if (presentes.has(id) || o.afunda != null) return;
      o.afunda = -1; // marcado; começa a contar quando os tiros chegarem
      depois(houveBatalha ? 1000 : 0, () => { if (navios.get(id) !== o) return; o.afunda = 0; const p = o.modelo.raiz.position; espirro(p.x, p.z); fumaca(p.x, 8, p.z, 10); depois(600, () => anel(p.x, p.z, { raio: 30, vida: 1.3 })); });
    });
    novos.slice(-4).forEach((d) => acontecer(d, antes, s)); // pular no replay não solta tudo de uma vez
  }

  // ---------------------------------------------------------------- quadro a quadro
  let parado = true;
  let pula = false;
  function quadro(dt) {
    agora += dt;
    parado = true;
    for (let i = agenda.length - 1; i >= 0; i -= 1) if (agenda[i][0] <= agora) agenda.splice(i, 1)[0][1]();
    for (let i = vivos.length - 1; i >= 0; i -= 1) if (!vivos[i](dt)) vivos.splice(i, 1);
    navios.forEach((o, id) => {
      const r = o.modelo.raiz;
      const dx = o.alvo[0] - r.position.x;
      const dz = o.alvo[1] - r.position.z;
      const anda = Math.hypot(dx, dz) > 1.2;
      const k = 1 - Math.exp(-dt * 9);
      r.position.x += dx * k; r.position.z += dz * k;
      if (anda) {
        parado = false;
        // esteira de espuma saindo da popa
        if (Math.random() < dt * 26) faisca(r.position.x - Math.cos(r.rotation.y) * 15, 0.5, r.position.z + Math.sin(r.rotation.y) * 15, { cor: '#eafcff', n: 1, forca: 3, sobe: 0, vida: 0.9, tam: 3, cresce: 1.6 });
      }
      if (r.scale.x < ESCALA && o.afunda == null) r.scale.setScalar(Math.min(ESCALA, r.scale.x + dt * 3));
      const rumo = o.mira ?? (anda ? Math.atan2(-dz, dx) : o.yaw);
      if (anda && o.mira == null) o.yaw = rumo;
      let giro = rumo - r.rotation.y;
      giro = Math.atan2(Math.sin(giro), Math.cos(giro));
      r.rotation.y += giro * (1 - Math.exp(-dt * 7));
      o.modelo.balancar(agora, o.fase, o.vidas ?? 3);
      if (o.treme > 0) { o.treme -= dt; o.modelo.corpo.rotation.z += Math.sin(agora * 60) * 0.25 * o.treme; }
      if ((o.vidas ?? 3) === 1 && o.afunda == null && Math.random() < dt * 5) fumaca(r.position.x, 14, r.position.z, 1);
      if (o.afunda >= 0) {
        o.afunda += dt;
        o.modelo.corpo.rotation.x = Math.min(1.3, o.afunda * 1.1);
        o.modelo.corpo.position.y = -o.afunda * o.afunda * 9;
        o.modelo.sombra.scale.multiplyScalar(1 - dt);
        if (Math.random() < dt * 14) faisca(r.position.x + (Math.random() - 0.5) * 16, 0, r.position.z, { cor: '#dff6ff', n: 1, forca: 2, sobe: 8, vida: 0.6, tam: 2.5 });
        if (o.afunda > 1.8) { cena.remove(r); o.modelo.descartar(); navios.delete(id); }
      }
    });
    // reflexos do sol piscando em casas de mar
    if (estado && Math.random() < dt * 5 * qualidade) {
      const c = Math.floor(Math.random() * estado.casas.length);
      if (estado.casas[c] < 0) { const [x, z] = chao(c); faisca(x + (Math.random() - 0.5) * 30, 0.3, z + (Math.random() - 0.5) * 30, { cor: '#dff8ff', n: 1, forca: 0, sobe: 0, vida: 1.1, tam: 1.6, cresce: 1.2, soma: true }); }
    }
    nuvens.forEach((n) => {
      const u = (agora * n.userData.vel + n.userData.fase) % 1;
      n.position.set(caixa.x + (u * 1.6 - 0.3) * caixa.w, 0, (caixa.y + n.userData.faixa * caixa.h) / est);
      n.scale.set(caixa.w * 0.45, caixa.h * 0.5, 1);
    });
    clarao = Math.max(0, clarao - dt * 2.2);
    sol.intensity = 2.2 + clarao * 6 * (Math.sin(agora * 40) > 0 ? 1 : 0.3);
    // mar calmo e nada acontecendo: meia taxa de quadros poupa bateria
    pula = !pula;
    vista.quadro(dt, agora);
    if (!vista.ligada && parado && !agenda.length && vivos.length < 4 && pula) return;
    if (vista.ligada && qualidade < 1 && pula && !vista.mexendo && !agenda.length) return; // aparelho simples: metade dos quadros com a câmera parada
    render.render(cena, vista.ligada ? vista.camera : camera);
  }

  /** Enquadra como o SVG: mesmo viewBox, mesmo "meet" centralizado. */
  function ajustar(larg, alt, vb) {
    if (!larg || !alt) return;
    caixa = vb;
    medida = [larg, alt, vb];
    // teto de pixels: com zoom, o canvas cresce e um celular simples não dá conta
    const dpr = Math.min(window.devicePixelRatio || 1, qualidade < 1 ? 1 : 2,Math.sqrt(2.2e6 / (larg * alt)));
    render.setPixelRatio(dpr);
    render.setSize(larg, alt, false);
    vista.ajustar(larg, alt);
    const e = Math.min(larg / vb.w, alt / vb.h);
    camera.left = -larg / e / 2; camera.right = larg / e / 2; camera.top = alt / e / 2; camera.bottom = -alt / e / 2;
    const cx = vb.x + vb.w / 2;
    const cz = (vb.y + vb.h / 2) / SEN;
    camera.position.set(cx, SEN * 500, cz + COS * 500);
    camera.lookAt(cx, 0, cz);
    camera.updateProjectionMatrix();
  }

  let ultimo = 0;
  let laco = 0;
  let media = 0.016; // média móvel do tempo por quadro
  let medida = null; // último tamanho pedido, para refazer com menos pixels
  const girar = (ms) => {
    laco = requestAnimationFrame(girar);
    const dt = (ms - ultimo) / 1000 || 0;
    ultimo = ms;
    if (dt < 0.25) media += (dt - media) * 0.03; // pausas longas (aba escondida) não contam
    // abaixo de uns 28 quadros por segundo: metade das partículas e um pixel por ponto, de vez
    if (qualidade === 1 && agora > 4 && media > 0.036) { qualidade = 0.5; vista.aliviar(); if (medida) ajustar(...medida); }
    quadro(Math.min(0.05, dt));
  };
  laco = requestAnimationFrame(girar);

  return {
    sincronizar,
    ajustar,
    modo,
    pintar: vista.pintar,
    fechar() {
      fechada = true;
      vista.fechar();
      cancelAnimationFrame(laco);
      navios.forEach((o) => o.modelo.descartar());
      textura.dispose();
      geoAnel.dispose();
      render.dispose();
      render.forceContextLoss();
    },
    get caixa() { return caixa; },
  };
}

/** `livre` liga a vista que a pessoa gira; `svg` é o mapa desenhado, fotografado para cobrir o relevo; `aoCasa` recebe o toque. */
export default function Cena3D({ s, cores, deitado, vb, aoPronto, aoMata = () => {}, livre = false, svg, aoCasa }) {
  const ref = useRef(null);
  const cena = useRef(null);
  const caixa = useRef(vb);
  caixa.current = vb;
  const toque = useRef(aoCasa);
  toque.current = aoCasa;

  useEffect(() => { if (livre) cena.current?.pintar(svg?.current); }); // a cada desenho do mapa, foto nova se algo mudou

  useEffect(() => {
    const canvas = ref.current;
    let c;
    try { c = criarCena(canvas, aoMata, (casa) => toque.current?.(casa)); } catch { aoPronto(false); return undefined; }
    cena.current = c;
    const medir = () => c.ajustar(canvas.clientWidth, canvas.clientHeight, caixa.current);
    const olho = new ResizeObserver(medir);
    olho.observe(canvas);
    medir();
    aoPronto(true);
    return () => { olho.disconnect(); c.fechar(); cena.current = null; aoPronto(false); aoMata(false); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = cena.current;
    if (!c) return;
    c.ajustar(ref.current.clientWidth, ref.current.clientHeight, vb);
    c.sincronizar(s, cores, deitado);
    c.modo(livre);
    if (livre) c.pintar(svg?.current);
  }, [s, cores, deitado, vb.w, vb.h, livre]); // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={ref} className="cena3d" aria-hidden="true" />;
}
