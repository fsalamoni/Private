/**
 * O tempo na Vista 3D: a hora do dia anda com as rodadas e a chuva vem com os eventos.
 * É só aparência. Com as animações da cena desligadas em Ajustes, ou com menos movimento, fica
 * sempre de manhã e sem chuva.
 */
import { BufferAttribute, BufferGeometry, Color, LineSegments, ShaderMaterial, Vector3 } from 'three';

/** `tom` multiplica a água, o mapa e o céu; `ceu` entra na mistura `quanto`; `sol` e `forca` são a luz direta; `geral`, a luz de toda parte. */
export const HORAS = [
  { nome: 'manhã', tom: [1, 1, 1], ceu: '#000000', quanto: 0, sol: '#fff1d0', forca: 1, geral: 1 },
  { nome: 'tarde', tom: [1.2, 1.0, 0.84], ceu: '#f0b060', quanto: 0.26, sol: '#ffd690', forca: 1.1, geral: 0.94 },
  { nome: 'pôr do sol', tom: [1.5, 0.74, 0.78], ceu: '#e0683c', quanto: 0.6, sol: '#ff9450', forca: 1.05, geral: 0.74 },
  { nome: 'noite', tom: [0.42, 0.5, 0.74], ceu: '#0a1430', quanto: 0.75, sol: '#a9c2ff', forca: 0.62, geral: 0.6 }, // luar: escuro, mas dá para ler o mapa
  { nome: 'amanhecer', tom: [1.25, 0.84, 0.96], ceu: '#d08a98', quanto: 0.48, sol: '#ffbf9a', forca: 0.9, geral: 0.84 },
];
/** Duas rodadas em cada hora, para o dia não correr. */
export const horaDe = (s) => HORAS[Math.floor((Math.max(1, s.rodada || 1) - 1) / 2) % HORAS.length];
/** Tormenta e pólvora molhada trazem chuva no mapa todo, só na rodada do evento. */
export const choveEm = (s) => ['tormenta', 'polvora'].includes(s.evento?.id) && s.evento.rodada === s.rodada;

const ALTURA = 210;
/** Riscos de chuva que caem num retângulo em volta de `centro`. A conta é toda na placa de vídeo. */
function criarChuva(quantos) {
  const base = new Float32Array(quantos * 6);
  const ponta = new Float32Array(quantos * 2);
  for (let i = 0; i < quantos; i += 1) {
    const p = [Math.random(), Math.random(), Math.random()];
    base.set([...p, ...p], i * 6); ponta[i * 2 + 1] = 1;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(base, 3));
  geo.setAttribute('ponta', new BufferAttribute(ponta, 1));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: { value: 0 }, forca: { value: 0 }, centro: { value: new Vector3() }, lado: { value: new Vector3(1, 1, 1) } },
    vertexShader: `
      attribute float ponta; uniform float t; uniform vec3 centro; uniform vec3 lado; varying float vPonta;
      void main() {
        vPonta = ponta;
        float y = fract(position.y - t * (230.0 + 70.0 * position.x) / lado.y) * lado.y;
        vec3 p = centro + vec3((position.x - 0.5) * lado.x, y, (position.z - 0.5) * lado.z);
        p += vec3(0.16, 1.0, 0.05) * (ponta * 11.0) + vec3(0.16, 0.0, 0.05) * y; // o vento inclina a chuva
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float forca; varying float vPonta;
      void main() { gl_FragColor = vec4(0.82, 0.9, 1.0, forca * mix(0.55, 0.0, vPonta)); }`,
  });
  const malha = new LineSegments(geo, material);
  malha.frustumCulled = false; malha.visible = false; malha.renderOrder = 6;
  return malha;
}

/** Controla luzes, névoa, céu, água e chuva da vista livre. */
export function criarTempo(cena, canvas, leve) {
  const geral = cena.children.filter((o) => o.isHemisphereLight || o.isAmbientLight).map((l) => [l, l.intensity]);
  const sol = cena.getObjectByName('sol');
  const solCor = sol.color.clone();
  const local = criarChuva(leve ? 130 : 300); // debaixo da nuvem da Tempestade
  const toda = criarChuva(leve ? 420 : 1100); // no mapa todo, nos eventos
  cena.add(local, toda);
  const tom = new Color(1, 1, 1); // a água usa este mesmo objeto
  const claro = new Color(1, 1, 1); // o mesmo tom, mais contido: no mapa desenhado e na bruma, que são brancos, a cor cheia grita
  const atual = { ceu: new Color(0, 0, 0), quanto: 0, sol: solCor.clone(), forca: 1, geral: 1, chuva: 0 };
  const alvo = { tom: new Color(1, 1, 1), ceu: new Color(0, 0, 0), quanto: 0, sol: solCor.clone(), forca: 1, geral: 1, chuva: 0 };
  let pressa = true; // a primeira hora entra de uma vez; as outras mudam devagar
  let parou = false;
  const cor = new Color();
  const hora = { tom: { value: tom }, veu: { value: atual.ceu }, quanto: { value: 0 } }; // os dois mares usam estes mesmos objetos
  const pintar = (base) => cor.set(base).multiply(tom).lerp(atual.ceu, atual.quanto);

  return {
    hora, claro,
    /** Hora e chuva da partida `s`; `calmo` prende na manhã seca. */
    mirar(s, calmo) {
      const h = calmo ? HORAS[0] : horaDe(s);
      const chove = !calmo && choveEm(s);
      alvo.tom.setRGB(...h.tom); alvo.ceu.set(h.ceu); alvo.quanto = h.quanto; alvo.sol.set(h.sol); alvo.forca = h.forca; alvo.geral = h.geral;
      if (chove) { alvo.tom.multiplyScalar(0.74); alvo.ceu.lerp(new Color('#3c4a56'), 0.6); alvo.quanto = Math.max(0.5, h.quanto); alvo.forca *= 0.55; alvo.geral *= 0.86; }
      alvo.chuva = chove ? 1 : 0;
      local.userData.cai = !calmo && s.tempestade != null;
      parou = false;
    },
    /** `tromba` é a posição da Tempestade; `caixa`, o tabuleiro; `ceus` são as cores do mapa: { nevoa, alto }. */
    quadro(dt, agora, { tromba, caixa, ceus, nevoa, oceano }) {
      local.visible = Boolean(local.userData.cai && tromba);
      if (local.visible) {
        const u = local.material.uniforms;
        u.t.value = agora; u.forca.value = 0.9; u.centro.value.set(tromba.x, 0, tromba.z); u.lado.value.set(112, 50, 112);
      }
      if (!parou) {
        const k = pressa ? 1 : 1 - Math.exp(-dt * 0.9);
        tom.lerp(alvo.tom, k); atual.ceu.lerp(alvo.ceu, k); atual.sol.lerp(alvo.sol, k);
        ['quanto', 'forca', 'geral', 'chuva'].forEach((c) => { atual[c] += (alvo[c] - atual[c]) * k; });
        parou = Math.abs(tom.r - alvo.tom.r) + Math.abs(tom.b - alvo.tom.b) + Math.abs(atual.quanto - alvo.quanto) + Math.abs(atual.chuva - alvo.chuva) < 0.004;
        pressa = false;
        const [r, g, b] = [tom.r, tom.g, tom.b].map((v) => Math.min(1, v)); const cinza = (r + g + b) / 6;
        claro.setRGB(r / 2 + cinza, g / 2 + cinza, b / 2 + cinza);
        hora.quanto.value = atual.quanto;
        geral.forEach(([l, i]) => { l.intensity = i * atual.geral; });
        sol.color.copy(atual.sol);
        canvas.style.setProperty('--ceu-alto', `#${pintar(ceus.alto).getHexString()}`);
        canvas.style.setProperty('--ceu', `#${pintar(ceus.nevoa).getHexString()}`);
        nevoa.color.copy(cor); oceano.nevoa(cor, nevoa.near, nevoa.far);
      }
      toda.visible = atual.chuva > 0.02;
      // relâmpago: um clarão só, a cada 8 segundos de chuva
      const raio = toda.visible && agora % 8 < 0.13 ? 1.5 : 1;
      sol.intensity *= atual.forca * raio; // a cena repõe a luz cheia a cada quadro, já com o clarão da Tempestade
      if (toda.visible) {
        const u = toda.material.uniforms;
        u.t.value = agora; u.forca.value = atual.chuva; u.centro.value.set(caixa.x + caixa.w / 2, 0, caixa.y + caixa.h / 2); u.lado.value.set(caixa.w + 420, ALTURA, caixa.h + 420);
      }
    },
    /** O mapa foi remontado: as cores entram de novo. */
    refazer() { parou = false; pressa = true; },
    /** Na vista de cima vale sempre a luz da manhã. */
    desligar() {
      geral.forEach(([l, i]) => { l.intensity = i; });
      sol.color.copy(solCor); tom.set(1, 1, 1); claro.set(1, 1, 1);
      local.visible = false; toda.visible = false; parou = false; pressa = true;
    },
    descartar() { [local, toda].forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); },
  };
}
