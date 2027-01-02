/**
 * Camada 3D sobre o mapa: navios, tiros, fumaça, naufrágios e baús.
 * É só enfeite: lê o estado e o diário, nunca decide nada nem recebe toques.
 * Carregada sob demanda; se o WebGL falhar, o mapa segue com os navios desenhados em SVG.
 */
import { useEffect, useRef } from 'react';
import {
  AdditiveBlending, AmbientLight, AnimationMixer, BasicShadowMap, BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Float32BufferAttribute, Group, HemisphereLight, LoopOnce, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, RingGeometry, Scene, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader, WebGLRenderer,
} from 'three';
import { PERSONAGENS } from './personagens.js';
import { TESOUROS } from '../engine/data.js';
import { alcance, caminho, casasVistas, vizinhas } from '../engine/engine.js';
import { limitesDe } from '../engine/regras.js';
import { clone as clonarEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mapa as dadosMapa, PAPEIS, peleDe } from './dados.js';
import { criarDados } from './dados3d.js';
import { criarGestos } from './gestos.js';
import { carregar, copia, pessoa, juntar } from './modelos.js';
import { criarNavio } from './navio3d.js';
import { cascoDe, NAVIOS } from './navios.js';
import { criarNevoeiro } from './nevoeiro.js';
import { querCalma, useAjustes } from './som.js';
import { projetar, U } from './grade.js';
import { paleta } from './Tema.jsx';
import { criarVista } from './vista.js';
import { velaDe } from './visuais.jsx';

const ELEV = (52 * Math.PI) / 180; // inclinação da câmera: de cima, mas vendo o costado
const SEN = Math.sin(ELEV);
const COS = Math.cos(ELEV);
const ABRE = 2300; // ms entre a pá e a tampa do baú aberta: o efeito da carta começa aqui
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

// Ajuste `cena` (Ajustes > Animações): desligado, a mesa fica sem batalha animada, piratas e câmera que se aproxima.
let semCena = false;
const parada = () => semCena || querCalma();
let semDados = false; // ajuste `dados`: desligado, o dado aparece só no cartão

function criarCena(canvas, aoMata, aoCasa) {
  const render = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const cena = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
  cena.add(new HemisphereLight('#dff3ff', '#274a5e', 1.5), new AmbientLight('#ffffff', 0.35));
  const sol = new DirectionalLight('#fff1d0', 2.2);
  sol.position.set(-60, 120, 90);
  sol.name = 'sol'; // a vista livre acha o sol pelo nome para ligar as sombras
  render.shadowMap.enabled = true;
  render.shadowMap.type = BasicShadowMap; // ponytail: borda dura; a sombra filtrada some em navegador sem placa de vídeo
  cena.add(sol, sol.target);
  const contra = new DirectionalLight('#8fd0ff', 0.9); // contraluz fria: recorta velas e casco contra o mar
  contra.position.set(90, 60, -80);
  cena.add(contra);
  const simples = matchMedia('(pointer: coarse)').matches; // celular e tablet: navios na versão leve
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
  /**
   * Bordada: um tiro por boca de canhão ao longo do costado, cada um com clarão, fumaça soprada
   * para o alvo, bala com rastro e, no fim, lascas e fogo (acerto) ou coluna d'água (erro).
   * `quem` é o navio que atira: leva o coice e o tiro sai dos canhões que ele comprou (sem canhão, da amurada).
   * `bocas` é quantos tiros saem e `vitima` o navio que recebe, para a bala bater ao longo do casco dele.
   */
  function salva(de, para, acerta, quem = null, bocas = 3, vitima = null) {
    const [ax, az] = de;
    const longe = Math.hypot(para[0] - ax, para[1] - az) || 1;
    const rx = (para[0] - ax) / longe; const rz = (para[1] - az) / longe; // rumo do tiro
    for (let i = 0; i < bocas; i += 1) {
      depois(i * 130 + Math.random() * 60, () => {
        const ao = (bocas > 1 ? i / (bocas - 1) - 0.5 : 0) * 16; // sem navio (forte), as bocas se espalham ao longo do muro
        let ox = ax - rz * ao + rx * 5; let oz = az + rx * ao + rz * 5; let oy = 6;
        if (quem) {
          const m = quem.modelo; const b = m.bordo(para[0], para[1]); const n = m.canhoes();
          const p = n ? m.ponto(`boca_${b}${(i % n) + 1}`) : m.ponto(`amurada_${b}`, (i - (bocas - 1) / 2) * 0.35);
          ox = p.x; oy = p.y; oz = p.z;
        }
        faisca(ox, oy, oz, { cor: '#fff3c4', n: 1, forca: 0, sobe: 0, vida: 0.14, tam: 12, cresce: 0.8, soma: true }); // clarão
        faisca(ox + rx * 2, oy, oz + rz * 2, { cor: '#ffb43a', n: 5, forca: 7, sobe: 3, vida: 0.3, tam: 4, soma: true });
        for (let k = 1; k <= 3; k += 1) faisca(ox + rx * k * 3, oy + 0.5, oz + rz * k * 3, { cor: '#e6e1d8', n: 2, forca: 3, sobe: 5, vida: 1.3, tam: 4 + k, cresce: 2.2 });
        if (quem) quem.coice = 1;
        const erro = acerta ? 4 : 16; // tiro errado passa por cima e levanta água depois do casco
        let bx = para[0] + (Math.random() - 0.5) * erro + (acerta ? 0 : rx * 20);
        let bz = para[1] + (Math.random() - 0.5) * erro + (acerta ? 0 : rz * 20);
        let by = 2;
        if (acerta && vitima) { // no costado virado para quem atirou, um pouco abaixo da amurada
          const p = vitima.modelo.ponto(`amurada_${vitima.modelo.bordo(ax, az)}`, Math.random() - 0.5);
          bx = p.x; by = p.y * 0.7; bz = p.z;
        }
        const bala = new Mesh(geoBala, matBala);
        cena.add(bala);
        let t = 0; let rastro = 0;
        vivos.push((dt) => {
          t += dt / 0.5;
          bala.position.set(ox + (bx - ox) * t, oy + (by - oy) * t + Math.sin(Math.PI * t) * 15, oz + (bz - oz) * t);
          rastro -= dt;
          if (rastro <= 0) { rastro = 0.045; faisca(bala.position.x, bala.position.y, bala.position.z, { cor: '#cfcac0', n: 1, forca: 0.5, sobe: 0, vida: 0.4, tam: 1.6, cresce: 1.5 }); }
          if (t < 1) return true;
          cena.remove(bala);
          if (acerta) { fogo(bx, Math.max(by, 5), bz); anel(bx, bz, { cor: '#ffd9a0', raio: 22, vida: 0.5 }); } else {
            espirro(bx, bz);
            faisca(bx, 2, bz, { cor: '#ffffff', n: 8, forca: 3, sobe: 34, vida: 0.8, tam: 3, cresce: 0.8, peso: 70 }); // coluna d'água
          }
          return false;
        });
      });
    }
  }

  // ---------------------------------------------------------------- avaria e abordagem
  const geoTabua = new BoxGeometry(5, 0.6, 1.4);
  const matTabua = new MeshStandardMaterial({ color: '#6b4524', roughness: 1, flatShading: true });
  /** Navio atingido: pega fogo por uns segundos e solta tábuas que boiam para longe. */
  function avariar(o) {
    if (!o) return;
    o.tremer(); o.chamas = 4.5;
    const p = o.modelo.raiz.position;
    for (let i = 0; i < Math.ceil(5 * qualidade); i += 1) {
      const m = new Mesh(geoTabua, matTabua);
      const a = Math.random() * 6.28; const v = 5 + Math.random() * 6; const gira = (Math.random() - 0.5) * 3;
      m.position.copy(o.modelo.ponto('conves', Math.random() - 0.5)); m.rotation.y = a;
      cena.add(m);
      let t = 0; let sobe = 14 + Math.random() * 8;
      vivos.push((dt) => {
        t += dt;
        const naAgua = m.position.y <= 0.4 && sobe < 0;
        if (naAgua) { m.position.y = 0.4 + Math.sin(agora * 2 + a) * 0.25 - Math.max(0, t - 5) * 0.8; m.rotation.x *= 0.9; } else {
          sobe -= 40 * dt; m.position.y += sobe * dt; m.rotation.x += gira * dt * 3;
        }
        const anda = naAgua ? 0.25 : 1;
        m.position.x += Math.cos(a) * v * dt * anda; m.position.z += Math.sin(a) * v * dt * anda; m.rotation.y += gira * dt * 0.3;
        if (t < 7) return true;
        cena.remove(m);
        return false;
      });
    }
  }

  const geoCorda = new CylinderGeometry(0.28, 0.28, 1, 5);
  geoCorda.rotateX(Math.PI / 2); // o comprimento corre no eixo Z, para o lookAt esticar a corda
  const matCorda = new MeshStandardMaterial({ color: '#cbb083', roughness: 1 });
  const focar = (...a) => { if (!semCena) vista.focar(...a); };
  // Tripulação: os 16 personagens em 3D, com esqueleto. Enquanto o modelo baixa (ou se falhar), vale a figura plana dele.
  const texPirata = new Map();
  // pá simples, nas medidas do modelo (altura 1): cabo ao longo do osso e lâmina na ponta
  const geoCabo = new CylinderGeometry(0.012, 0.012, 0.42, 6).translate(0, 0.27, 0);
  const geoLamina = new BoxGeometry(0.1, 0.13, 0.014).translate(0, 0.53, 0);
  const matCabo = new MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.8 });
  const matLamina = new MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.5, metalness: 0.5 });
  const ALTO = 14; // altura do pirata na cena; o modelo tem altura 1
  const pirata = (n) => {
    const nome = PERSONAGENS[n % PERSONAGENS.length];
    if (!texPirata.has(nome)) {
      const t = new TextureLoader().load(`${globalThis.VIDEOS ? '' : '/'}personagens/${nome}.webp`); // a demonstração leva a pasta ao lado dela
      t.colorSpace = SRGBColorSpace;
      texPirata.set(nome, t);
    }
    const p = new Group();
    const cartaz = new Sprite(new SpriteMaterial({ map: texPirata.get(nome), transparent: true, depthWrite: false, depthTest: false }));
    cartaz.renderOrder = 6; // por cima das velas: é a tripulação que se quer ver
    cartaz.scale.set(9, ALTO, 1);
    cartaz.center.set(0.5, 0); // os pés no ponto
    p.add(cartaz);
    let mixer = null; let acoes = {}; let pose = 'parado'; let passo = 1; let fora = false; let mao = null; let pa = null; let arma = null; let fase = null; let faseAntes = null;
    // ponytail: malha leve no aparelho simples e detalhada nos outros; trocar pela distância da câmera se pesar
    pessoa(nome, qualidade < 1).then((glb) => {
      if (fora) return;
      const corpo = clonarEsqueleto(glb.scene);
      corpo.scale.setScalar(ALTO);
      p.remove(cartaz); cartaz.material.dispose();
      p.add(corpo);
      mao = corpo.getObjectByName('antebraco_d'); arma = corpo.getObjectByName('acessorio');
      mixer = new AnimationMixer(corpo);
      acoes = Object.fromEntries(glb.animations.map((a) => [a.name, mixer.clipAction(a)]));
      p.posar(pose, passo);
    }, () => {});
    /** Troca a animação: 'pular' e 'cair' tocam uma vez e param no fim; as outras repetem. */
    p.posar = (qual, ritmo = 1) => {
      pose = qual; passo = ritmo;
      const a = acoes[qual];
      if (!a) return;
      // a pá só existe enquanto cava, presa ao antebraço
      if (qual === 'cavar' && mao && !pa) { pa = new Group().add(new Mesh(geoCabo, matCabo), new Mesh(geoLamina, matLamina)); mao.add(pa); }
      if (pa) pa.visible = qual === 'cavar';
      if (arma) arma.visible = qual !== 'cavar'; // sabre ou colher saem da mão enquanto a pá trabalha
      mixer.stopAllAction();
      if (qual === 'pular' || qual === 'cair') { a.setLoop(LoopOnce); a.clampWhenFinished = true; }
      a.timeScale = ritmo;
      a.reset().play();
      fase = null; faseAntes = null;
    };
    /** Um quadro: anda a animação; `vulto` de 0 a 1 faz aparecer e sumir; `tomba` inclina a figura plana. */
    p.viver = (dt, vulto, tomba = 0) => {
      const v = Math.max(0.01, Math.min(1, vulto));
      if (mixer) { mixer.update(dt); p.scale.setScalar(v); } else { cartaz.material.opacity = v; cartaz.material.rotation = tomba; }
      const a = acoes[pose];
      faseAntes = fase; fase = a ? a.time / a.getClip().duration : null;
    };
    /** Duração do clipe em segundos; enquanto o modelo baixa vale `senao`. */
    p.dura = (qual, senao) => acoes[qual]?.getClip().duration ?? senao;
    /** Verdadeiro no quadro em que a animação atual passa pela fração `marca` (o golpe, a pá na areia). */
    p.cruzou = (marca) => fase != null && faseAntes != null && faseAntes < marca && fase >= marca;
    p.sair = () => { fora = true; cena.remove(p); mixer?.stopAllAction(); if (!mixer) cartaz.material.dispose(); };
    return p;
  };
  /** Pirata que aparece numa casa, comemora por `seg` segundos e some. */
  function figurante(x, z, n, seg = 2.6, cava = null, onde = null) { // `onde` prende o pirata a um ponto que se mexe, como o convés
    if (parada()) return;
    const p = pirata(n);
    if (onde) p.position.copy(onde()); else p.position.set(x, Math.max(3, vista.altura(x, z)), z);
    p.rotation.y = cava ? Math.atan2(cava[0] - x, cava[1] - z) : (Math.random() - 0.5) * 0.8; // quem cava olha para o buraco
    p.posar(cava ? 'cavar' : 'comemorar');
    cena.add(p);
    let t = 0; const fase = Math.random() * 3; let cavando = !!cava; const pedido = seg;
    vivos.push((dt) => {
      if (!cava) seg = Math.max(pedido, p.dura('comemorar', 0)); // cada pirata comemora no seu tempo: a volta sai inteira
      t += dt;
      if (onde) p.position.copy(onde());
      if (cavando && t > p.dura('cavar', 1.8)) { cavando = false; p.posar('comemorar'); }
      p.viver(dt, Math.min(t * 5, (seg - t) * 4), Math.sin((t + fase) * 7) * 0.12);
      if (cavando && p.cruzou(0.62)) faisca((x + cava[0]) / 2, 4, (z + cava[1]) / 2, { cor: '#e2c98a', n: 7, forca: 7, sobe: 13, vida: 0.6, tam: 1.8, cresce: 0.2, peso: 60 }); // a areia sai da pá
      if (t < seg) return true;
      p.sair();
      return false;
    });
  }
  const geoMoeda = new CylinderGeometry(1, 1, 0.3, 8);
  const matMoeda = new MeshStandardMaterial({ color: '#ffd24a', emissive: '#a86b00', emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.3 });
  /** Abordagem: ganchos e cordas prendem os dois navios, a tripulação pula, as espadas faíscam e o saque volta. */
  function abordar(a, b) {
    const pa = a.modelo.raiz.position; const pb = b.modelo.raiz.position;
    const vivo = () => navios.get(a.id) === a && navios.get(b.id) === b && a.afunda == null && b.afunda == null;
    // as amuradas que se encaram, no casco exato de cada um; `ao` anda da popa (-1) à proa (1)
    const daqui = (ao) => a.modelo.ponto(`amurada_${a.modelo.bordo(pb.x, pb.z)}`, ao);
    const dali = (ao) => b.modelo.ponto(`amurada_${b.modelo.bordo(pa.x, pa.z)}`, ao * (Math.cos(a.modelo.raiz.rotation.y - b.modelo.raiz.rotation.y) < 0 ? -1 : 1));
    // cordas: saem uma a uma, ficam esticadas e acompanham o balanço
    [-0.4, 0, 0.4].forEach((ao, i) => depois(i * 140, () => {
      const corda = new Mesh(geoCorda, matCorda);
      cena.add(corda);
      let t = 0;
      vivos.push((dt) => {
        t += dt;
        const de = daqui(ao).toArray();
        const vai = Math.min(1, t / 0.28);
        const ate = dali(ao).toArray().map((v, k) => de[k] + (v - de[k]) * vai);
        corda.position.set((de[0] + ate[0]) / 2, (de[1] + ate[1]) / 2, (de[2] + ate[2]) / 2);
        corda.lookAt(ate[0], ate[1], ate[2]);
        corda.scale.z = Math.max(0.1, Math.hypot(ate[0] - de[0], ate[1] - de[1], ate[2] - de[2]));
        if (t < 2.9 && vivo()) return true;
        cena.remove(corda);
        return false;
      });
    }));
    // as velas dos dois ficam translúcidas enquanto a tripulação luta, para ninguém sumir atrás do pano
    let tv = 0;
    vivos.push((dt) => {
      tv += dt;
      const op = tv < 3.6 && vivo() ? 1 - 0.72 * Math.min(1, tv / 0.4, (3.6 - tv) / 0.4) : 1;
      a.modelo.velar(op); b.modelo.velar(op);
      return op < 1 || tv < 0.1;
    });
    // tripulação: cada pirata toma impulso, pula em arco, cai no convés do outro e luta até o saque sair
    const turma = Math.floor(Math.random() * PERSONAGENS.length);
    for (let i = 0; i < Math.ceil(5 * qualidade); i += 1) depois(450 + i * 170, () => {
      if (!vivo()) return;
      const p = pirata(turma + i * 3);
      cena.add(p);
      const ao = (Math.random() - 0.5) * 0.7; const cai = (Math.random() - 0.5) * 0.7;
      let t = 0; let golpe = 0; let chegou = false;
      p.rotation.y = Math.atan2(pb.x - pa.x, pb.z - pa.z); // de frente para o navio abordado
      p.posar('pular', 1 / 0.62);
      vivos.push((dt) => {
        t += dt / 0.62;
        const k = Math.min(1, t);
        const luta = Math.max(0, t - 1); // depois de cair: golpes de espada, com o corpo indo e voltando
        if (luta > 0 && !chegou) { chegou = true; p.posar('lutar'); }
        p.position.lerpVectors(daqui(ao), b.modelo.ponto('conves', cai), k); // da amurada de um ao convés do outro
        p.position.y += Math.sin(Math.PI * k) * 13;
        p.viver(dt, Math.min(t * 6, (2.6 - luta) * 4), k < 1 ? Math.sin(k * Math.PI) * -0.5 : Math.sin(luta * 9) * 0.22);
        // a faísca sai no impacto dos dois golpes do clipe; na figura plana vale o compasso antigo
        if (p.dura('lutar') ? chegou && (p.cruzou(0.25) || p.cruzou(0.71)) : luta > golpe * 0.7 + 0.05) {
          golpe += 1;
          faisca(p.position.x, p.position.y + 6, p.position.z, { cor: '#fff8c8', n: 5, forca: 9, sobe: 6, vida: 0.25, tam: 2, cresce: 0.2, soma: true }); // espadas
        }
        if (luta < 2.6 && vivo()) return true;
        p.sair();
        return false;
      });
    });
    depois(1300, () => { if (vivo()) b.tremer(); });
    // saque: moedas voltam girando para quem abordou
    for (let i = 0; i < Math.ceil(6 * qualidade); i += 1) depois(1750 + i * 90, () => {
      if (!vivo()) return;
      const m = new Mesh(geoMoeda, matMoeda);
      cena.add(m);
      let t = 0; const ao = (Math.random() - 0.5) * 8;
      vivos.push((dt) => {
        t += dt / 0.6;
        const k = Math.min(1, t);
        m.position.set(pb.x + ao + (pa.x - pb.x - ao) * k, 9 + Math.sin(Math.PI * k) * 14, pb.z + (pa.z - pb.z) * k);
        m.rotation.x += dt * 14; m.rotation.z += dt * 9;
        if (t < 1) return true;
        faisca(m.position.x, 10, m.position.z, { cor: '#ffe27a', n: 2, forca: 4, sobe: 8, vida: 0.4, tam: 2, soma: true });
        cena.remove(m);
        return false;
      });
    });
  }

  // ---------------------------------------------------------------- baú
  const geoBau = new BoxGeometry(11, 6, 7);
  const geoTampa = new BoxGeometry(11.4, 2.4, 7.4);
  const geoFeixe = new ConeGeometry(7, 20, 14, 1, true);
  // a boca larga some no ar: cor preta soma nada
  geoFeixe.setAttribute('color', new Float32BufferAttribute([...geoFeixe.attributes.position.array].flatMap((_, i, p) => (i % 3 ? [] : Array(3).fill(p[i + 1] > 0 ? 1 : 0))), 3));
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
    const feixe = new Mesh(geoFeixe, new MeshBasicMaterial({ vertexColors: true, color: new Color(brilho), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: 2 }));
    feixe.position.y = 14; feixe.rotation.x = Math.PI;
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
      feixe.material.opacity = abre * 0.4 * (1 - some);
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
    if (mata) { cena.remove(mata); mata.children.forEach((o) => o.isInstancedMesh && o.dispose()); mata.children.forEach((o) => Object.values(o.userData.materiais || {}).forEach((m) => m.dispose())); }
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
      const terra = vizinhas(estado, c).find((n) => ilha.casas.includes(n));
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
    cena.add(juntar(mata));
    aoMata(true);
  }
  let fechada = false;
  carregar('ilhas', 'pecas').then(() => { if (fechada) return; prontas = true; if (estado && vista.ligada) vista.montar(estado, deitado, caixa, prontas, tintas); plantar(); }, () => {});

  // ---------------------------------------------------------------- dados rolando no mapa (dados3d.js)
  const dados = criarDados(render, canvas, () => (vista.ligada ? vista.camera : camera), (x, z, forca, lado) => anel(x, z, { raio: lado * (0.5 + forca * 0.7), vida: 0.5 }));
  /** Joga os dados de uma linha do diário, longe de navios, X e terra. `eu` é quem está olhando: o dado dos outros vem do alto da tela. Devolve os segundos até ele parar (0 sem dado no mapa). */
  function jogarDados(d, s, eu) {
    if (parada() || semDados) return 0;
    const [larg, alt] = [caixa.w + 2 * caixa.x, (caixa.h + 2 * caixa.y) / est]; // só a água do tabuleiro, sem a moldura
    const dentro = (x, z) => x > U * 0.7 && z > U * 0.7 && x < larg - U * 0.7 && z < alt - U * 0.7;
    if (d.tipo === 'batalha') return dados.rolar([['atacar', d.quem, d.ataque], ['defender', d.rival, d.defesa]].flatMap(([papel, id, [maior]], lado) => {
      const rolou = d.rolagem?.[lado] || [maior];
      return rolou.map((n, i) => ({ n, papel, pele: peleDe(s, id, papel), vale: i === rolou.indexOf(maior) }));
    }), { evitar: lugares(s, d.casa), dentro, embaixo: true, preso: vista.ligada, fica: 1.4 });
    const papel = d.tipo === 'sorte' ? 'sorte' : 'navegar';
    return dados.rolar((d.dados || [d.dado]).map((n) => ({ n, papel, pele: peleDe(s, d.quem, papel) })), { evitar: lugares(s), dentro, embaixo: d.tipo === 'sorte', deCima: eu != null && d.quem !== eu });
  }
  const lugares = (s, alvo) => [
    ...s.navios.filter((n) => n.casa != null).map((n) => [...chao(n.casa), 1]), ...s.xs.map((c) => [...chao(c), 0.8]), ...(alvo == null ? [] : [[...chao(alvo), 1.4]]),
    ...s.casas.flatMap((v, c) => (v >= 0 ? [[...chao(c), 0.6]] : [])),
  ];

  // ---------------------------------------------------------------- estado → cena
  const maisPerto = (dono, alvo) => {
    let melhor = null;
    navios.forEach((n) => {
      if (n.dono !== dono || n.afunda > 0) return; // o que acabou de perder a última vida ainda está lutando
      const d = (n.modelo.raiz.position.x - alvo[0]) ** 2 + (n.modelo.raiz.position.z - alvo[1]) ** 2;
      if (!melhor || d < melhor.d) melhor = { n, d };
    });
    return melhor?.n;
  };

  const gestos = criarGestos({ cena, vivos, navios, depois, faisca, anel, espirro, fumaca, figurante, focar, avariar, chao, altura: (x, z) => (vista.ligada ? vista.altura(x, z) : 0), longe: () => (vista.ligada ? Math.max(1, Math.min(2.4, vista.dist / 260)) : 1.3), olho: () => { const p = (vista.ligada ? vista.camera : camera).position; return [p.x, p.z]; }, clarao: (v) => { if (!parada()) clarao = Math.max(clarao, v); } });

  function acontecer(d, antes, s) {
    if (!parada()) gestos.acontecer(d, antes, s, olhos);
    if (['dado', 'sorte', 'batalha'].includes(d.tipo)) jogarDados(d, s, olhos);
    if (d.tipo === 'batalha') {
      if (semCena) return; // animações da cena desligadas em Ajustes: o resultado aparece no diário e nos navios
      const alvo = chao(d.casa);
      const atacante = maisPerto(d.quem, alvo);
      if (!atacante) return;
      const de = atacante.alvo; // onde ele está chegando: o tiro não espera o fim da manobra
      atacante.pressa = true;
      // vira para o alvo o costado que estiver mais perto, para o canhão já estar apontado no primeiro tiro
      const costado = (o) => { const r = Math.atan2(-(alvo[1] - de[1]), alvo[0] - de[0]) + Math.PI / 2; return r + (Math.cos(r - o.modelo.raiz.rotation.y) < 0 ? Math.PI : 0); };
      atacante.mira = costado(atacante);
      const alvoId = antes.navios.find((n) => n.casa === d.casa && n.dono !== d.quem)?.id;
      const defensor = navios.get(alvoId);
      const bocas = (o) => Math.min(6, 2 + 2 * (s.navios.find((n) => n.id === o?.id)?.canhoes ?? antes.navios.find((n) => n.id === o?.id)?.canhoes ?? 0));
      // navio contra navio que segue boiando termina em abordagem; quem pediu calma fica só com os tiros
      const aborda = d.venceu && defensor && s.navios.some((n) => n.id === alvoId) && !parada();
      if (defensor) defensor.mira = costado(defensor); // os dois ficam de costado um para o outro
      depois(180, () => salva(de, alvo, d.venceu, atacante, bocas(atacante), defensor));
      focar((de[0] + alvo[0]) / 2, (de[1] + alvo[1]) / 2, aborda ? 4.8 : 3.6, 120 + 1.1 * Math.hypot(alvo[0] - de[0], alvo[1] - de[1]), Math.atan2(alvo[0] - de[0], alvo[1] - de[1]));
      depois(450, () => salva(alvo, de, !d.venceu, defensor, defensor ? bocas(defensor) : 3, atacante));
      depois(1000, () => avariar(d.venceu ? defensor : atacante));
      if (aborda) depois(1500, () => abordar(atacante, defensor));
      depois(aborda ? 4500 : 2800, () => { atacante.mira = null; if (defensor) defensor.mira = null; });
    } else if (d.tipo === 'tesouro') {
      const sumiu = antes.xs.find((x, i) => s.xs[i] !== x) ?? antes.xs[0];
      if (sumiu == null) return;
      let [x, z] = chao(sumiu);
      const nav = s.casas[sumiu] < 0 && maisPerto(d.quem, [x, z]);
      if (nav) { // X no mar: o navio está em cima dele, então o baú sobe ao lado do costado, do lado de dentro do mapa, e as velas abrem a vista
        const ry = nav.modelo.raiz.rotation.y;
        const [mx, mz] = chao(s.casas.length - 1).map((v) => v / 2);
        const bordo = (Math.sin(ry) * (mx - x) + Math.cos(ry) * (mz - z) < 0 ? -0.8 : 0.8) * U;
        x += Math.sin(ry) * bordo; z += Math.cos(ry) * bordo;
        if (!parada()) gestos.bote(x, z + 1, 4.6);
        let tv = 0;
        vivos.push((dt) => { tv += dt; const op = tv < 4.4 && navios.get(nav.id) === nav ? 1 - 0.72 * Math.min(1, tv / 0.4, (4.4 - tv) / 0.4) : 1; nav.modelo.velar(op); return op < 1 || tv < 0.1; });
      }
      const [bx, bz] = [x, z];
      depois(parada() ? 0 : 1500, () => bau(bx, bz, TESOUROS.find((t) => t.id === d.carta)?.tom)); // o baú sobe quando a pá termina
      if (!parada()) depois(ABRE, () => gestos.carta(d, antes, s, [bx, bz]));
      focar(x, z, 4.4, 180);
      const quem = Math.floor(Math.random() * PERSONAGENS.length); // dois piratas ao lado do baú
      figurante(x - 9, z + 3, quem, 4.4, [x, z]); figurante(x + 9, z + 3, quem + 5, 4.4, [x, z]);
    } else if (d.tipo === 'conquista' && d.ilha != null) {
      const [x, z] = chao(s.ilhas[d.ilha].casas[0]);
      const cor = navios.size ? [...navios.values()].find((n) => n.dono === d.quem)?.cor : null;
      depois(antes.seq ? 900 : 0, () => faisca(x, 12, z, { cor: cor || '#ffe27a', n: 18, forca: 20, sobe: 26, vida: 0.9, tam: 3, cresce: 0.4, peso: 50, soma: true }));
      // a tripulação comemora na ilha tomada (no começo da partida, quando todos escolhem ilha, não)
      if (antes.seq) { const quem = Math.floor(Math.random() * PERSONAGENS.length); [-8, 0, 8].forEach((dx, i) => depois(900 + i * 120, () => figurante(x + dx, z + 4 + (i % 2) * 3, quem + i * 4))); }
    } else if (d.tipo === 'tempestade') {
      if (!parada()) clarao = 1; // quem pediu calma fica sem o pisca-pisca do relâmpago
    } else if (d.tipo === 'construiu' && d.casa != null) {
      if (d.item !== 'navio') return; // mastro, canhão e vida têm a própria obra, no navio
      const [x, z] = chao(d.casa);
      depois(350, () => { espirro(x, z); anel(x, z, { raio: 34, vida: 1.1 }); faisca(x, 10, z, { cor: '#ffe27a', n: 8, forca: 10, sobe: 14, vida: 0.7, tam: 2.5, soma: true }); });
    }
  }

  /** Casas por onde o navio passou de `de` até `ate`: o caminho mais curto por mar, sem cruzar a Tempestade se ninguém pagou. */
  function rumo(antes, de, ate, cruzou) {
    for (const cartas of cruzou ? [Infinity] : [0, Infinity]) { const c = caminho(alcance(antes, de, { cartas }), ate); if (c.length) return c; }
    return [ate];
  }

  /** Troca entre a vista de cima, alinhada ao mapa desenhado, e a vista livre com relevo. */
  function modo(livre) {
    if (livre === vista.ligada) return;
    est = livre ? 1 : SEN;
    dados.limpar(); // o dado estava medido para a outra câmera
    vista.ligar(livre);
    render.setClearColor(0, 0);
    if (estado) sincronizar(estado, tintas, deitado, true);
    if (medida) ajustar(caixa);
  }
  let medida = ''; // o último enquadramento

  const nevoeiro = criarNevoeiro(cena, textura, vista.claro);
  let olhos = null; // quem está olhando a mesa
  function sincronizar(s, cores, emPe, trocou = false, eu = olhos) {
    olhos = eu;
    const antes = estado;
    const virou = trocou || deitado !== emPe;
    estado = s;
    deitado = emPe;
    tintas = cores;
    if (vista.ligada) vista.montar(s, emPe, caixa, prontas, cores);
    plantar();
    nevoeiro.mirar(s.casas.length, casasVistas(s, eu), chao);
    if (!parada() && !semDados) dados.preparar(Object.keys(PAPEIS).flatMap((papel) => s.jogadores.map((j) => peleDe(s, j.id, papel))).filter((n, i, t) => t.indexOf(n) === i));
    const novos = antes ? s.diario.filter((d) => d.seq > antes.seq) : [];
    const houve = (tipo) => novos.some((d) => d.tipo === tipo);
    const houveBatalha = houve('batalha');
    const carta = novos.find((d) => d.tipo === 'tesouro');
    // o dano e a peça nova aparecem quando o tiro, o tentáculo ou o baú chegam, não antes
    const espera = houveBatalha ? 900 : parada() ? 0 : carta ? ABRE + 200 : houve('kraken') ? 1200 : houve('erupcao') ? 1070 : 0;

    // vida perdida sem batalha, carta, Kraken nem vulcão: é a carta Bala perdida, que só aparece no diário se afundar o navio
    const perdida = antes && s.seq >= antes.seq && !parada() && novos.every((d) => ['afundou', 'missao', 'fim'].includes(d.tipo));

    const presentes = new Set();
    s.navios.forEach((n) => {
      presentes.add(n.id);
      const [x, z] = chao(n.casa);
      let o = navios.get(n.id);
      if (o?.afunda != null) { cena.remove(o.modelo.raiz); o.modelo.descartar(); navios.delete(n.id); o = null; } // o replay voltou: o navio reaparece
      if (!o) {
        const cor = cores[n.dono];
        const dono = s.jogadores.find((j) => j.id === n.dono);
        const casco = `navios/${NAVIOS[cascoDe(s, dono)].arquivo}`;
        const modelo = criarNavio(visualDe(dono, cor), simples || qualidade < 1 ? `${casco}.leve` : casco, 'navio-mapa');
        // navio novo desliza do porto para a água
        const berco = parada() || !novos.some((d) => d.tipo === 'construiu' && d.casa === n.casa) ? null : vizinhas(s, n.casa).find((c) => s.casas[c] >= 0);
        const [bx, bz] = berco == null ? [x, z] : chao(berco).map((v, i) => v + ([x, z][i] - v) * 0.35);
        modelo.raiz.position.set(bx, 0, bz);
        modelo.raiz.scale.setScalar(antes ? 0.01 : ESCALA);
        modelo.raiz.rotation.y = -0.45;
        cena.add(modelo.raiz);
        o = { id: n.id, modelo, yaw: -0.45, fase: Math.random() * 6, dono: n.dono, cor, treme: 0, tremer() { o.treme = 0.5; } };
        navios.set(n.id, o);
      }
      if (virou || !o.alvo) { if (virou) o.modelo.raiz.position.set(x, 0, z); o.rota = [[x, z]]; } else if (n.casa !== o.casa) {
        if (carta?.carta === 'redemoinho' && carta.quem === n.dono && !parada()) {
          o.rota = [[x, z]]; o.preso = true; depois(espera, () => gestos.redemoinho(o, [x, z]));
        } else o.rota.push(...rumo(antes, o.casa, n.casa, houve('pedagio')).map(chao)); // contorna as ilhas mesmo quando o movimento chega de uma vez só
      }
      o.alvo = [x, z]; o.casa = n.casa;
      o.quer = n;
      if (agora < o.ate) return; // já há uma mudança a caminho: ela aplica o estado mais novo
      const perdeu = o.tem && n.vidas < o.tem.vidas;
      const aplicar = () => {
        const t = o.quer; const tinha = o.tem;
        o.vidas = saude(s, t); o.tem = { mastros: t.mastros, canhoes: t.canhoes, vidas: t.vidas }; o.ate = 0;
        o.modelo.montar({ ...t, vidas: o.vidas });
        if (!tinha || !novos.length || parada()) return;
        const nova = ['mastros', 'canhoes', 'vidas'].find((k) => t[k] > tinha[k]);
        if (nova) gestos.obra(o, nova);
        if (carta && t.vidas < tinha.vidas) { const c = o.modelo.raiz.position; espirro(c.x, c.z); avariar(o); } // casco podre
      };
      const ms = perdeu && perdida ? 600 : espera;
      if (!ms || !o.tem || ['mastros', 'canhoes', 'vidas'].every((k) => n[k] === o.tem[k])) { aplicar(); return; }
      if (perdeu && perdida) gestos.balaPerdida(o);
      o.ate = agora + ms / 1000; depois(ms, aplicar);
    });
    navios.forEach((o, id) => {
      if (presentes.has(id) || o.afunda != null) return;
      if (!houve('afundou')) { cena.remove(o.modelo.raiz); o.modelo.descartar(); navios.delete(id); return; } // sumiu na névoa ou o replay pulou: não é naufrágio
      o.afunda = -1; // marcado; começa a contar quando os tiros chegarem
      if (perdida) gestos.balaPerdida(o);
      depois(perdida ? 650 : espera && espera + 100, () => { if (navios.get(id) !== o) return; o.afunda = 0; const p = o.modelo.raiz.position; espirro(p.x, p.z); fumaca(p.x, 8, p.z, 10); depois(600, () => anel(p.x, p.z, { raio: 30, vida: 1.3 })); });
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
      // segue a rota casa a casa: ganha velocidade, corta as curvas e freia ao chegar
      const perna = (p) => Math.hypot(p[0] - r.position.x, p[1] - r.position.z);
      while (o.rota.length > 1 && perna(o.rota[0]) < 13) o.rota.shift();
      const dx = o.rota[0][0] - r.position.x;
      const dz = o.rota[0][1] - r.position.z;
      const falta = Math.hypot(dx, dz) + (o.rota.length - 1) * U;
      const anda = falta > 1.2 && !o.preso;
      if (anda) {
        const teto = Math.max(o.pressa ? 420 : 215, falta / 0.8); // viagem longa não passa de um segundo e pouco
        o.vel = Math.min(teto, falta * 8 + 6, (o.vel || 30) + dt * 900);
        const k = Math.min(1, (o.vel * dt) / Math.hypot(dx, dz));
        r.position.x += dx * k; r.position.z += dz * k;
      } else { o.vel = 0; o.pressa = false; }
      if (anda) {
        parado = false;
        // esteira em V: duas linhas de espuma abrindo da popa, e borrifo dos dois lados da proa
        const fx = Math.cos(r.rotation.y); const fz = -Math.sin(r.rotation.y); const meio = o.modelo.tamanho() * 0.42;
        if (Math.random() < dt * 40) {
          const lado = Math.random() < 0.5 ? -1 : 1; const abre = 3 + Math.random() * 5;
          faisca(r.position.x - fx * meio - fz * lado * abre, 0.5, r.position.z - fz * meio + fx * lado * abre, { cor: '#eafcff', n: 1, forca: 2.5, sobe: 0, vida: 1.1, tam: 3, cresce: 1.8 });
        }
        if (Math.random() < dt * 18) {
          const lado = Math.random() < 0.5 ? -1 : 1;
          faisca(r.position.x + fx * (meio - 2) - fz * lado * 3, 1.5, r.position.z + fz * (meio - 2) + fx * lado * 3, { cor: '#ffffff', n: 1, forca: 5, sobe: 5, vida: 0.45, tam: 2.2, peso: 18 });
        }
      } else if (vista.ligada && qualidade === 1 && o.afunda == null) {
        // parado, o casco segue mexendo a água: um anel manso de tempos em tempos
        o.onda = (o.onda ?? o.fase) - dt;
        if (o.onda <= 0) { o.onda = 2.8; anel(r.position.x, r.position.z, { cor: '#dff6ff', raio: 9, vida: 2 }); }
      }
      if (r.scale.x < ESCALA && o.afunda == null && !o.preso) r.scale.setScalar(Math.min(ESCALA, r.scale.x + dt * 3));
      if (o.preso && r.position.y < 0) { o.modelo.balancar(agora, o.fase, o.vidas ?? 3); return; } // o redemoinho é quem gira
      const rumo = o.mira ?? (anda ? Math.atan2(-dz, dx) : o.yaw);
      if (anda && o.mira == null) o.yaw = rumo;
      let giro = rumo - r.rotation.y;
      giro = Math.atan2(Math.sin(giro), Math.cos(giro));
      r.rotation.y += giro * (1 - Math.exp(-dt * (o.mira == null ? 7 : 14)));
      o.modelo.balancar(agora, o.fase, o.vidas ?? 3);
      // deita para dentro da curva e levanta a proa enquanto navega
      o.modelo.corpo.rotation.x += Math.max(-0.3, Math.min(0.3, giro * 0.45));
      if (anda) o.modelo.corpo.rotation.z += 0.07;
      // coice do canhão: o casco deita para trás e volta
      if (o.coice > 0) { o.coice -= dt * 2.6; o.modelo.corpo.rotation.x -= Math.sin(Math.max(0, o.coice) * Math.PI) * 0.16; }
      // avaria: fogo no convés logo depois do acerto; depois, fumaça conforme o dano
      if (o.chamas > 0 && o.afunda == null) {
        o.chamas -= dt;
        const { x: fx, y: fy, z: fz } = o.modelo.ponto('conves', (Math.random() - 0.5) * 1.1);
        if (Math.random() < dt * 45) faisca(fx, fy + 1 + Math.random() * 4, fz, { cor: Math.random() < 0.5 ? '#ff6a10' : '#ffc53a', n: 1, forca: 2, sobe: 14, vida: 0.55, tam: 6.5, cresce: 0.3, soma: true });
        if (Math.random() < dt * 14) faisca(fx, fy + 8, fz, { cor: '#2f2b28', n: 1, forca: 3, sobe: 14, vida: 1.8, tam: 6, cresce: 2.8 });
      } else if ((o.vidas ?? 3) === 2 && o.afunda == null && Math.random() < dt * 1.6) fumaca(r.position.x, 13, r.position.z, 1);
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
      n.visible = !vista.ligada; // o cartaz de sombra só deita certo na vista de cima
      const u = (agora * n.userData.vel + n.userData.fase) % 1;
      n.position.set(caixa.x + (u * 1.6 - 0.3) * caixa.w, 0, (caixa.y + n.userData.faixa * caixa.h) / est);
      n.scale.set(caixa.w * 0.45, caixa.h * 0.5, 1);
    });
    clarao = Math.max(0, clarao - dt * 2.2);
    sol.intensity = 2.2 + clarao * 6 * (Math.sin(agora * 40) > 0 ? 1 : 0.3);
    // mar calmo e nada acontecendo: meia taxa de quadros poupa bateria
    pula = !pula;
    vista.quadro(dt, agora);
    nevoeiro.quadro(dt, agora, parada());
    dados.quadro();
    if (!vista.ligada && parado && !agenda.length && vivos.length < 4 && pula && !dados.rolando) return;
    if (vista.ligada && qualidade < 1 && pula && !vista.mexendo && !agenda.length && !dados.rolando) return; // aparelho simples: metade dos quadros com a câmera parada
    render.render(cena, vista.ligada ? vista.camera : camera);
    dados.desenhar();
  }

  const BEIRA = 70; // sobra em volta do que está à vista, para rolar sem ver a borda da cena
  let naJanela = null;
  let tamanho = '';
  /** O pedaço do mapa à vista, [x, y, larg, alt] em pixels do mapa: ampliado, a cena desenha só ele e continua nítida e leve. */
  function aVista(cheioL, cheioA) {
    const palco = !vista.ligada && canvas.closest('.palco');
    if (!palco) return [0, 0, cheioL, cheioA];
    const c = canvas.parentElement.getBoundingClientRect(); const p = palco.getBoundingClientRect();
    const k = c.width / cheioL || 1; // durante a pinça o mapa está esticado por `transform`
    return [Math.max(0, (p.left - c.left) / k), Math.max(0, (p.top - c.top) / k), Math.min(cheioL, p.width), Math.min(cheioA, p.height)];
  }
  function janela(cheioL, cheioA) {
    const [x, y, l, a] = aVista(cheioL, cheioA);
    const [larg, alt] = [Math.round(Math.min(cheioL, l + 2 * BEIRA)), Math.round(Math.min(cheioA, a + 2 * BEIRA))];
    return [Math.round(Math.max(0, Math.min(cheioL - larg, x - BEIRA))), Math.round(Math.max(0, Math.min(cheioA - alt, y - BEIRA))), larg, alt];
  }
  /** A pessoa rolou o mapa ampliado para fora do pedaço desenhado: a cena vai atrás. */
  function seguir() {
    if (!naJanela || vista.ligada) return;
    const [cheioL, cheioA] = [canvas.parentElement.clientWidth, canvas.parentElement.clientHeight];
    const [x0, y0, larg, alt] = naJanela;
    if (larg >= cheioL && alt >= cheioA) return;
    const [x, y, l, a] = aVista(cheioL, cheioA);
    const falta = (v, t, v0, t0, cheio) => (v < v0 + 8 && v0 > 0) || (v + t > v0 + t0 - 8 && v0 + t0 < cheio);
    if (falta(x, l, x0, larg, cheioL) || falta(y, a, y0, alt, cheioA)) ajustar(caixa);
  }

  /** Enquadra como o SVG: mesmo viewBox, mesmo "meet" centralizado. */
  function ajustar(vb) {
    caixa = vb;
    const [cheioL, cheioA] = [canvas.parentElement.clientWidth, canvas.parentElement.clientHeight];
    if (!cheioL || !cheioA) return;
    const j = janela(cheioL, cheioA);
    const chave = [cheioL, cheioA, ...j, vb.x, vb.y, vb.w, vb.h, qualidade, vista.ligada, window.devicePixelRatio].join();
    if (chave === medida) return; // setSize refaz a memória de vídeo: só quando algo mudou
    medida = chave;
    naJanela = j;
    const [x0, y0, larg, alt] = j;
    Object.assign(canvas.style, { left: `${x0}px`, top: `${y0}px`, width: `${larg}px`, height: `${alt}px` });
    // teto de pixels: com zoom, o canvas cresce e um celular simples não dá conta
    const dpr = Math.min(window.devicePixelRatio || 1, qualidade < 1 ? 1 : 2,Math.sqrt(2.2e6 / (larg * alt)));
    const pixels = `${larg} ${alt} ${dpr}`;
    if (pixels !== tamanho) { tamanho = pixels; render.setPixelRatio(dpr); render.setSize(larg, alt, false); }
    vista.ajustar(larg, alt);
    const e = Math.min(cheioL / vb.w, cheioA / vb.h);
    camera.left = -cheioL / e / 2; camera.right = cheioL / e / 2; camera.top = cheioA / e / 2; camera.bottom = -cheioA / e / 2;
    if (larg < cheioL || alt < cheioA) camera.setViewOffset(cheioL, cheioA, x0, y0, larg, alt); else camera.clearViewOffset();
    pula = false; // a imagem de antes está no lugar errado: este quadro não pode ser pulado
    const cx = vb.x + vb.w / 2;
    const cz = (vb.y + vb.h / 2) / SEN;
    camera.position.set(cx, SEN * 500, cz + COS * 500);
    camera.lookAt(cx, 0, cz);
    camera.updateProjectionMatrix();
  }

  let ultimo = 0;
  let laco = 0;
  let media = 0.016; // média móvel do tempo por quadro
  const girar = (ms) => {
    laco = requestAnimationFrame(girar);
    const dt = (ms - ultimo) / 1000 || 0;
    ultimo = ms;
    if (dt < 0.25) media += (dt - media) * 0.03; // pausas longas (aba escondida) não contam
    // abaixo de uns 28 quadros por segundo: metade das partículas e um pixel por ponto, de vez
    if (qualidade === 1 && agora > 4 && media > 0.036) { qualidade = 0.5; vista.aliviar(); ajustar(caixa); }
    seguir();
    quadro(Math.min(0.05, dt));
  };
  laco = requestAnimationFrame(girar);

  return {
    sincronizar,
    camera: () => vista.camera.position.toArray().map(Math.round),
    focar: vista.focar,
    ajustar,
    modo,
    pintar: vista.pintar,
    fechar() {
      fechada = true;
      vista.fechar();
      nevoeiro.descartar();
      dados.fechar();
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

/** Estado do casco de 1 a 3, que é o que os modelos sabem mostrar, mesmo se o admin mudou o limite de vidas. */
const saude = (s, n) => { const max = limitesDe(s).vidas; return n.vidas >= max ? 3 : Math.max(1, Math.min(2, Math.ceil((n.vidas / max) * 3))); };

/** `livre` liga a vista que a pessoa gira; `svg` é o mapa desenhado, fotografado para cobrir o relevo; `aoCasa` recebe o toque. */
export default function Cena3D({ s, eu = null, cores, deitado, vb, aoPronto, aoMata = () => {}, livre = false, svg, aoCasa }) {
  const gosto = useAjustes();
  semCena = gosto.cena === false;
  semDados = gosto.dados === false;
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
    const medir = () => c.ajustar(caixa.current);
    const olho = new ResizeObserver(medir);
    olho.observe(canvas.parentElement);
    const palco = canvas.closest('.palco');
    if (palco) olho.observe(palco);
    medir();
    aoPronto(true);
    dadosMapa.pronto = true;
    return () => { dadosMapa.pronto = false; olho.disconnect(); c.fechar(); cena.current = null; aoPronto(false); aoMata(false); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = cena.current;
    if (!c) return;
    if (import.meta.env.DEV && window.ensaio?.preso) return; // um roteiro de gravação está encenando: a partida de verdade espera
    c.ajustar(vb);
    c.sincronizar(s, cores, deitado, false, eu);
    c.modo(livre);
    if (livre) c.pintar(svg?.current);
    if (import.meta.env.DEV) window.ensaio = { c, s, cores, deitado, preso: false }; // só no servidor de desenvolvimento: deixa um roteiro encenar situações para gravar
  }, [s, cores, deitado, vb.w, vb.h, livre]); // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={ref} className="cena3d" aria-hidden="true" />;
}
