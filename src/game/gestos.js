/**
 * Gestos da cena 3D: o que cada linha do diário mostra no mapa além da batalha e do baú.
 * Carga que voa entre ilhas e navios, obra no convés, Kraken, vulcão, vento, fogos. Só enfeite: nunca decide nada.
 */
import { CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry } from 'three';
import { RECURSOS, TESOUROS } from '../engine/data.js';
import { ilhasDe, naTempestade } from '../engine/engine.js';
import { carregar, copia } from './modelos.js';

/** { madeira: 2, ouro: 1 } → ['madeira', 'madeira', 'ouro'] */
export const carga = (m) => RECURSOS.flatMap((r) => Array(m?.[r] || 0).fill(r));
/** O que entrou e o que saiu da minha mão entre dois estados. A mão dos outros é secreta: vem vazia. */
export function mudou(antes, s, id) {
  const [a, b] = [antes, s].map((e) => e.jogadores.find((j) => j.id === id)?.mao);
  const dif = (x, y) => (a && b ? carga(Object.fromEntries(RECURSOS.map((r) => [r, Math.max(0, x[r] - y[r])]))) : []);
  return { veio: dif(b, a), foi: dif(a, b) };
}
/** Carga de uma negociação aceita: quem entrega, quem recebe e o que atravessa. */
export function entregas(p) {
  if (p?.tipo === 'suborno') return [[p.defensor, p.atacante, carga(p.da)]];
  return p?.tipo === 'troca' ? [[p.de, p.quem, carga(p.da)], [p.quem, p.de, carga(p.quer)]] : [];
}

const CHEGA = 500; // ms para a câmera chegar perto
const MAX = 5; // itens por gesto: o bastante para ler a troca, sem pesar no celular
const geoMastro = new CylinderGeometry(0.5, 0.7, 26, 6).translate(0, 13, 0);
const geoPano = new PlaneGeometry(13, 8, 8, 1).translate(6.5, 0, 0);
const geoLava = new SphereGeometry(1.8, 7, 5);
const geoVento = new PlaneGeometry(46, 1.9).rotateX(-Math.PI / 2);
const matMastro = new MeshStandardMaterial({ color: '#5a3517', roughness: 0.9 });
const matLava = new MeshBasicMaterial({ color: '#ff7a1c' });

/**
 * `m` é o que a cena empresta: { cena, vivos, navios, depois, faisca, anel, espirro, fumaca, figurante, focar, avariar, chao, altura, clarao, longe, olho }.
 * `longe()` é quanto a câmera está afastada (1 de perto): a carga cresce para se ler no mapa inteiro. `olho()` é o [x, z] da câmera.
 */
export function criarGestos(m) {
  const { cena, vivos, navios, depois, faisca, anel, espirro, fumaca, figurante, focar, avariar, chao, altura } = m;

  const frota = (id) => [...navios.values()].filter((o) => o.dono === id && !(o.afunda >= 0));
  const perto = (lista, [x, z]) => lista.map((o) => [o, Math.hypot(o.modelo.raiz.position.x - x, o.modelo.raiz.position.z - z)]).sort((a, b) => a[1] - b[1])[0]?.[0];
  const onde = (o) => [o.modelo.raiz.position.x, o.modelo.raiz.position.z];
  const conves = (o) => () => o.modelo.ponto('conves').toArray();
  const terra = (casa) => { const [x, z] = chao(casa); return () => [x, altura(x, z) + 6, z]; };
  const brilho = (x, y, z, cor = '#ffe27a') => faisca(x, y, z, { cor, n: 5, forca: 8, sobe: 12, vida: 0.5, tam: 2.4, cresce: 0.3, soma: true });
  /** Os dois navios mais próximos entre duas frotas. */
  const par = (a, b) => frota(a).flatMap((x) => frota(b).map((y) => [x, y, Math.hypot(onde(x)[0] - onde(y)[0], onde(x)[1] - onde(y)[1])])).sort((x, y) => x[2] - y[2])[0];

  /** Uma miniatura atravessa o ar de `de` até `ate` (funções, porque o navio balança e anda) e chama `fim` onde pousa. */
  function voar(nome, de, ate, { seg = 0.95, alto = 26, tam = 0.85, fim = brilho } = {}) {
    if (vivos.length > 220) return; // muita coisa junta (replay acelerado): o enfeite cede
    let o;
    try { o = copia(nome); } catch { return; } // miniaturas ainda baixando
    const a = de(); const dx = (Math.random() - 0.5) * 7; const dz = (Math.random() - 0.5) * 7;
    o.rotation.y = Math.random() * 6;
    cena.add(o);
    let t = 0;
    vivos.push((dt) => {
      t += dt / seg;
      const k = Math.min(1, t); const s = k * k * (3 - 2 * k); const b = ate();
      o.position.set(a[0] + dx * (1 - s) + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s + Math.sin(Math.PI * s) * alto, a[2] + dz * (1 - s) + (b[2] - a[2]) * s);
      o.rotation.y += dt * 5; o.rotation.x = Math.sin(t * 7) * 0.4;
      o.scale.setScalar(tam * m.longe() * Math.min(1, t * 6, 0.3 + (1 - k) * 6));
      if (t < 1) return true;
      cena.remove(o); fim(...b);
      return false;
    });
  }
  const levar = (lista, de, ate, opcoes = {}) => lista.slice(0, MAX).forEach((r, i) => depois((opcoes.atraso || 0) + i * 130, () => voar(r, de, ate, opcoes)));
  const aoMar = (o) => { const [x, z] = onde(o); const a = Math.random() * 6.28; return () => [x + Math.cos(a) * 24, 0, z + Math.sin(a) * 24]; };
  const respingo = (x, _y, z) => espirro(x, z);
  const pacote = (n) => Array(Math.max(0, n)).fill('barril'); // carta alheia é segredo: vai fechada no barril

  /** Dois marujos comemorando na amurada virada para a câmera, acompanhando o balanço: atrás das velas ninguém os veria. */
  const festa = (o, seg = 2.8, atraso = 0) => [-0.5, 0.45].forEach((ao, i) => depois(atraso + i * 140, () => figurante(0, 0, Math.floor(Math.random() * 16), seg, null, () => o.modelo.ponto(`amurada_${o.modelo.bordo(...m.olho())}`, ao))));

  /** Riscos de vento varrendo uma área de raio `raio` em volta de (x, z), na direção `rumo`. */
  function rajada(x, z, raio, rumo, n = 10, seg = 1.6) {
    for (let i = 0; i < n; i += 1) depois(Math.random() * seg * 700, () => {
      const r = new Mesh(geoVento, new MeshBasicMaterial({ color: '#f2fbff', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }));
      const lado = (Math.random() - 0.5) * 2 * raio; const y = 9 + Math.random() * 16; const cx = Math.cos(rumo); const cz = Math.sin(rumo);
      r.rotation.y = -rumo; r.scale.set(Math.min(2.4, raio / 60) * (0.6 + Math.random() * 0.6), 1, m.longe());
      cena.add(r);
      let t = 0;
      vivos.push((dt) => {
        t += dt / 1.1;
        const ao = (t * 2 - 1) * raio;
        r.position.set(x + cx * ao - cz * lado, y + Math.sin(t * 6 + lado) * 1.5, z + cz * ao + cx * lado);
        r.material.opacity = 0.8 * Math.sin(Math.PI * Math.min(1, t));
        if (t < 1) return true;
        cena.remove(r); r.material.dispose();
        return false;
      });
    });
  }

  /** Bandeira do novo dono subindo no mastro, tremulando por alguns segundos. */
  function fincar(casa, cor) {
    const [x, z] = chao(casa);
    const g = new Group(); const matPano = new MeshStandardMaterial({ color: cor, emissive: cor, emissiveIntensity: 0.35, side: DoubleSide });
    const pano = new Mesh(geoPano.clone(), matPano);
    g.add(new Mesh(geoMastro, matMastro), pano);
    g.position.set(x, altura(x, z), z);
    cena.add(g);
    let t = 0;
    vivos.push((dt) => {
      t += dt;
      const crava = Math.min(1, t / 0.3); const some = Math.max(0, (t - 4.6) / 0.4);
      g.scale.setScalar(Math.max(0.01, 1.25 * crava * (1 - some)));
      pano.position.y = 5 + 17 * (1 - (1 - Math.min(1, Math.max(0, (t - 0.3) / 0.9))) ** 2);
      const p = pano.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 1) p.setZ(i, Math.sin(p.getX(i) * 0.6 - t * 9) * 0.11 * p.getX(i));
      p.needsUpdate = true;
      if (t < 5) return true;
      cena.remove(g); pano.geometry.dispose(); matPano.dispose();
      return false;
    });
  }

  /** Três tentáculos sobem em volta do navio, apertam e afundam. */
  function kraken(o) {
    carregar('cenario').then(() => {
      if (navios.get(o.id) !== o) return;
      const [x, z] = onde(o);
      [0.4, 2.6, 4.6].forEach((a, i) => {
        const g = new Group(); const t3 = copia(i % 2 ? 'kraken_tentaculo_b' : 'kraken_tentaculo_a');
        t3.rotation.y = Math.random() * 6; g.add(t3);
        g.position.set(x + Math.cos(a) * 25, -60, z + Math.sin(a) * 25); g.scale.setScalar(0.95);
        cena.add(g);
        let t = -i * 0.16; let fora = false;
        vivos.push((dt) => {
          t += dt;
          if (t > 0 && !fora) { fora = true; espirro(g.position.x, g.position.z); }
          const sobe = Math.min(1, Math.max(0, t / 0.6)); const desce = Math.max(0, (t - 2.5) / 0.8); const aperta = Math.min(1, Math.max(0, (t - 0.7) / 0.5)) * (1 - Math.min(1, desce));
          g.position.y = -60 * (1 - (1 - (1 - sobe) ** 3)) - 60 * desce * desce - 3;
          const pende = aperta * 0.42 + Math.sin(t * 4 + i * 2) * 0.07; // inclina para cima do navio
          g.rotation.z = Math.cos(a) * pende; g.rotation.x = -Math.sin(a) * pende;
          if (t < 3.3) return true;
          cena.remove(g);
          return false;
        });
      });
      depois(1200, () => avariar(o));
    }, () => avariar(o));
  }

  /** Lava: bombas saem da boca do vulcão em arco e caem nos navios atingidos e no mar em volta. */
  function erupcao(s, feridos) {
    const pts = s.ilhas[s.vulcao].casas.map(chao);
    const [x, z] = [0, 1].map((k) => pts.reduce((a, p) => a + p[k], 0) / pts.length);
    const boca = 34;
    m.clarao(0.5);
    for (let i = 0; i < 9; i += 1) depois(i * 90, () => {
      faisca(x, boca, z, { cor: i % 2 ? '#ff6a10' : '#ffc53a', n: 6, forca: 14, sobe: 46, vida: 1.1, tam: 5, cresce: 0.4, peso: 60, soma: true });
      faisca(x, boca + 6, z, { cor: '#2f2b28', n: 3, forca: 7, sobe: 26, vida: 2.4, tam: 11, cresce: 2.4 });
    });
    const alvos = [...feridos.map(onde), ...Array.from({ length: 6 }, (_, i) => [x + Math.cos(i * 1.05 + 0.4) * (55 + 22 * Math.random()), z + Math.sin(i * 1.05 + 0.4) * (55 + 22 * Math.random())])];
    alvos.forEach(([ax, az], i) => depois(120 + i * 80, () => {
      const b = new Mesh(geoLava, matLava);
      cena.add(b);
      let t = 0;
      vivos.push((dt) => {
        t += dt / 0.95;
        b.position.set(x + (ax - x) * t, boca * (1 - t) + Math.sin(Math.PI * t) * 46, z + (az - z) * t);
        if (Math.random() < dt * 40) faisca(b.position.x, b.position.y, b.position.z, { cor: '#ffb03a', n: 1, forca: 1, sobe: 1, vida: 0.5, tam: 3.4, cresce: 0.4, soma: true });
        if (t < 1) return true;
        cena.remove(b); espirro(ax, az); fumaca(ax, 5, az, 4);
        return false;
      });
    }));
    feridos.forEach((o, i) => depois(1070 + i * 80, () => avariar(o)));
  }

  /** Fogos de artifício sobre um ponto: sobe um rastro e abre em flor. */
  function fogos(x, z, cor, n = 1) {
    for (let i = 0; i < n; i += 1) depois(i * 420 + Math.random() * 160, () => {
      const ax = x + (Math.random() - 0.5) * 70; const az = z + (Math.random() - 0.5) * 50; const topo = 36 + Math.random() * 26;
      let t = 0;
      vivos.push((dt) => {
        t += dt / 0.7;
        faisca(ax, topo * (1 - (1 - t) ** 2), az, { cor: '#fff0c0', n: 1, forca: 1, sobe: 0, vida: 0.35, tam: 2.4, cresce: 0.2, soma: true });
        if (t < 1) return true;
        const c = [cor, '#ffe27a', '#ffffff'][i % 3];
        faisca(ax, topo, az, { cor: c, n: 40, forca: 46, sobe: 6, vida: 1.6, tam: 5.5 * m.longe(), cresce: 0.1, peso: 16, soma: true });
        faisca(ax, topo, az, { cor: c, n: 20, forca: 20, sobe: 30, vida: 1.4, tam: 4.5 * m.longe(), cresce: 0.1, peso: 26, soma: true });
        faisca(ax, topo, az, { cor: '#ffffff', n: 1, forca: 0, sobe: 0, vida: 0.2, tam: 46, cresce: 0.5, soma: true });
        return false;
      });
    });
  }

  /** Peça comprada entra em cena: o mastro se ergue, o canhão desce no convés, o casco é remendado a martelo. */
  function obra(o, item) {
    if (item === 'vidas') {
      [CHEGA, CHEGA + 260, CHEGA + 520].forEach((ms, i) => depois(ms, () => {
        const p = o.modelo.ponto(`amurada_${i % 2 ? 'b' : 'e'}`, (i - 1) * 0.5);
        faisca(p.x, p.y, p.z, { cor: '#c79a5f', n: 5, forca: 10, sobe: 12, vida: 0.5, tam: 1.8, cresce: 0, peso: 50 });
        brilho(p.x, p.y, p.z, '#fff0b8'); o.treme = 0.14;
      }));
      depois(CHEGA + 760, () => { const [x, z] = onde(o); anel(x, z, { cor: '#9ff0b4', raio: 26, vida: 0.9 }); faisca(x, 8, z, { cor: '#9ff0b4', n: 10, forca: 12, sobe: 16, vida: 0.8, tam: 2.6, cresce: 0.3, soma: true }); });
      return;
    }
    const mastro = item === 'mastros'; const seg = mastro ? 0.9 : 0.55;
    let t = -CHEGA / 1000 / seg; // a peça só entra quando a câmera já está perto
    vivos.push((dt) => {
      t += dt / seg;
      const k = Math.max(0, Math.min(1, t));
      // o mastro passa um pouco do ponto e assenta; o canhão cai de uma vez
      o.modelo.nascer(item, mastro ? 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2 : k * k);
      if (t < 1) return true;
      o.treme = mastro ? 0.15 : 0.35;
      const p = o.modelo.ponto('conves'); const [x, z] = onde(o);
      faisca(p.x, p.y + 2, p.z, { cor: '#e9dcc0', n: 8, forca: 14, sobe: 6, vida: 0.6, tam: 3, cresce: 1.4 });
      brilho(p.x, p.y + (mastro ? 24 : 4), p.z); anel(x, z, { cor: '#ffe27a', raio: 24, vida: 0.7 });
      return false;
    });
  }

  /** O navio roda no redemoinho, some na água e reaparece em outra casa. */
  function redemoinho(o, [x, z]) {
    const [ax, az] = onde(o); const giro = o.modelo.raiz.rotation.y; const tam = o.modelo.raiz.scale.x;
    let t = 0; let onda = 0; let saiu = false;
    vivos.push((dt) => {
      if (navios.get(o.id) !== o) return false;
      t += dt;
      const r = o.modelo.raiz; const k = Math.min(1, t / 1.3); const volta = Math.max(0, (t - 1.5) / 0.7);
      onda -= dt;
      if (onda <= 0) { onda = 0.16; anel(volta ? x : ax, volta ? z : az, { cor: '#cfeeff', raio: 26 - 14 * k, vida: 0.7 }); }
      if (!volta) { r.rotation.y = giro + k * k * 13; r.scale.setScalar(tam * (1 - 0.85 * k ** 3)); r.position.y = -12 * k ** 3; return true; }
      if (!saiu) { saiu = true; espirro(x, z); r.position.set(x, 0, z); }
      const v = Math.min(1, volta); r.rotation.y = giro + (1 - v) * 5; r.scale.setScalar(tam * (0.15 + 0.85 * v)); r.position.y = -10 * (1 - v);
      if (volta < 1) return true;
      r.position.y = 0; r.scale.setScalar(tam); o.preso = false;
      return false;
    });
  }

  /** O que a carta de Tesouro faz com o navio, saindo do baú em (x, z). Obra, dano e redemoinho vêm pela mudança do próprio navio. */
  function carta(d, antes, s, [x, z]) {
    const fx = TESOUROS.find((t) => t.id === d.carta)?.fx || {};
    const o = perto(frota(d.quem), [x, z]);
    if (!o || s.diario.some((e) => e.tipo === 'escapou' && e.seq > antes.seq)) { if (o) { const p = onde(o); anel(p[0], p[1], { cor: '#c9a6ff', raio: 30, vida: 1 }); fumaca(x, 9, z, 6); } return; }
    const bau = () => [x, 9, z]; const [nx, nz] = onde(o);
    if (fx.ganha) levar(carga(fx.ganha), bau, conves(o));
    if (fx.saque) { voar('ouro', bau, conves(o), { seg: 1.3, alto: 40, tam: 1.5, fim: (a, b, c) => { brilho(a, b + 6, c); faisca(a, b + 4, c, { cor: '#ffd65a', n: 20, forca: 22, sobe: 26, vida: 1, tam: 3.4, cresce: 0.2, peso: 30, soma: true }); } }); festa(o, 2.4, 1200); }
    if (fx.movimentos) rajada(nx, nz, 55, -o.modelo.raiz.rotation.y, 14);
    if (fx.perde) levar(mudou(antes, s, d.quem).foi.concat(pacote(fx.perde)).slice(0, fx.perde), conves(o), aoMar(o), { fim: respingo });
    if (fx.perdeOuro) levar(['ouro', 'ouro', 'ouro'], conves(o), () => { const p = conves(o)(); return [p[0], p[1] + 20, p[2]]; }, { alto: 4, fim: (a, b, c) => faisca(a, b, c, { cor: '#b8a98a', n: 12, forca: 8, sobe: 2, vida: 1.1, tam: 2, cresce: 0.5, peso: 26 }) });
    if (fx.fim) { levar(['rum', 'rum', 'rum'], conves(o), aoMar(o), { fim: respingo }); o.treme = 0.6; }
    if (fx.tributo) s.jogadores.forEach((j) => { const p = j.id !== d.quem && par(j.id, d.quem); if (p) voar('barril', conves(p[0]), conves(o), { seg: 1.3, alto: 40 }); });
  }

  const PORTAS = {
    /** Começa a vez: cada ilha manda o que produziu para o navio mais perto, e a frota de quem joga acende. */
    turno(d, antes, s, eu) {
      const meus = frota(d.quem);
      meus.forEach((o) => { const [x, z] = onde(o); [0, 260].forEach((ms) => depois(ms, () => anel(x, z, { cor: o.cor, raio: 30, vida: 0.9 }))); });
      if (!antes.seq || antes.fase === 'escolha') return;
      const ilhas = ilhasDe(s, d.quem).filter((i) => !i.portos.every((p) => naTempestade(s, p)));
      const veio = d.quem === eu ? mudou(antes, s, eu).veio : [];
      ilhas.slice(0, MAX).forEach((i, k) => {
        const o = perto(meus, chao(i.casas[0]));
        if (o) depois(150 + k * 160, () => voar(veio[k] || 'barril', terra(i.casas[0]), conves(o)));
      });
    },
    troca(d, antes, s, eu) {
      const mercado = s.ilhas.filter((i) => i.tipo === 'mercante').map((i) => i.casas[0]);
      const pares = mercado.flatMap((c) => frota(d.quem).map((o) => [o, c, Math.hypot(onde(o)[0] - chao(c)[0], onde(o)[1] - chao(c)[1])])).sort((a, b) => a[2] - b[2])[0];
      if (!pares) return;
      const { veio, foi } = d.quem === eu ? mudou(antes, s, eu) : { veio: [], foi: [] };
      levar(foi.length ? foi : pacote(2), conves(pares[0]), terra(pares[1]));
      levar(veio.length ? veio : pacote(1), terra(pares[1]), conves(pares[0]), { atraso: 900, tam: 1.1 });
    },
    /** Acordo fechado: a carga atravessa de um navio para o outro e os dois acendem em verde. */
    tratado(d, antes) {
      entregas(antes.pendente).forEach(([de, para, itens], i) => {
        const p = par(de, para);
        if (p) levar(itens, conves(p[0]), conves(p[1]), { atraso: i * 350 });
      });
      const p = par(d.quem, d.rival);
      if (p) depois(1100, () => p.slice(0, 2).forEach((o) => { const [x, z] = onde(o); anel(x, z, { cor: '#9ff0b4', raio: 28, vida: 1.1 }); }));
      if (p) festa(p[0], 2, 900);
    },
    /** Proposta ou suborno: um pergaminho vai de um navio ao outro. */
    proposta(d) {
      const p = par(d.quem, d.rival);
      if (p) carregar('cenario').then(() => voar('mapa_pergaminho', conves(p[0]), conves(p[1]), { tam: 0.35, alto: 20 }), () => {});
    },
    recusa(d) {
      const o = frota(d.quem)[0]; const p = par(d.quem, d.rival)?.[0] || o;
      if (p) { const [x, y, z] = conves(p)(); fumaca(x, y + 6, z, 4); faisca(x, y + 6, z, { cor: '#ff7a5c', n: 6, forca: 8, sobe: 10, vida: 0.5, tam: 2, cresce: 0.2, soma: true }); }
    },
    roubo(d, antes, s, eu) {
      if (s.diario.some((e) => e.tipo === 'batalha' && e.seq > antes.seq)) return; // na abordagem o saque já volta pelas cordas
      const p = par(d.rival, d.quem);
      const quanto = Number(/(\d+) carta/.exec(d.texto)?.[1] ?? 1);
      const { veio, foi } = mudou(antes, s, eu);
      if (p) levar((d.quem === eu ? veio : d.rival === eu ? foi : []).concat(pacote(quanto)).slice(0, quanto), conves(p[0]), conves(p[1]), { seg: 1.2, alto: 36 });
    },
    /** Duas cartas pagas à Tempestade: sobem girando para dentro da nuvem. */
    pedagio(d, antes, s, eu) {
      if (s.tempestade == null) return;
      const [x, z] = chao(s.tempestade); const o = perto(frota(d.quem), [x, z]);
      if (!o) return;
      levar((d.quem === eu ? mudou(antes, s, eu).foi : []).concat(pacote(2)).slice(0, 2), conves(o), () => [x, 46, z], { seg: 1.2, alto: 8, fim: (a, b, c) => { faisca(a, b, c, { cor: '#bfe4ff', n: 8, forca: 16, sobe: 4, vida: 0.4, tam: 5, soma: true }); m.clarao(0.35); } });
    },
    /** Ouro enterrado: as moedas vão do navio para a cova na ilha, e dois piratas cavam. */
    enterrou(d, antes, s) {
      const casas = ilhasDe(s, d.quem).map((i) => i.casas[0]); const meus = frota(d.quem);
      const casa = casas.sort((a, b) => Math.min(...meus.map((o) => Math.hypot(onde(o)[0] - chao(a)[0], onde(o)[1] - chao(a)[1]))) - Math.min(...meus.map((o) => Math.hypot(onde(o)[0] - chao(b)[0], onde(o)[1] - chao(b)[1]))))[0];
      const o = casa == null ? meus[0] : perto(meus, chao(casa));
      if (casa == null) { if (o) levar(carga({ ouro: 5 }), conves(o), aoMar(o), { fim: respingo }); return; }
      const [x, z] = chao(casa); const quem = Math.floor(Math.random() * 16);
      focar(x, z, 3.6, 190);
      figurante(x - 9, z + 3, quem, 3.6, [x, z]); figurante(x + 9, z + 3, quem + 5, 3.6, [x, z]);
      if (o) levar(carga({ ouro: 5 }), conves(o), terra(casa), { atraso: 500 });
      depois(2200, () => { const y = altura(x, z); anel(x, z, { cor: '#ffd65a', raio: 30, vida: 1 }); faisca(x, y + 6, z, { cor: '#ffd65a', n: 22, forca: 16, sobe: 34, vida: 1.1, tam: 3, cresce: 0.2, peso: 50, soma: true }); });
    },
    conquista(d, antes, s) {
      if (!antes.seq || antes.fase === 'escolha') return;
      const cor = frota(d.quem)[0]?.cor;
      if (cor) depois(d.cedida ? 0 : 900, () => fincar(s.ilhas[d.ilha].casas[0], cor));
    },
    nevoa(d) {
      const o = frota(d.quem).find(Boolean) && perto(frota(d.quem), chao(d.casa));
      if (o) { festa(o, 1.8); const [x, z] = onde(o); anel(x, z, { cor: '#ffffff', raio: 46, vida: 1.2 }); }
    },
    missao(d) {
      const o = frota(d.quem)[0];
      if (!o) return;
      const [x, z] = onde(o);
      focar(x, z, 3.4, 260); fogos(x, z, o.cor, 4); festa(o, 3);
    },
    kraken(d) {
      const o = perto(frota(d.quem), chao(d.casa));
      if (!o) return;
      focar(...onde(o), 3.6, 190);
      kraken(o);
    },
    erupcao(d, antes, s) {
      const sumiu = (o) => { const a = antes.navios.find((n) => n.id === o.id); const b = s.navios.find((n) => n.id === o.id); return a && (!b || b.vidas < a.vidas); };
      focar(...chao(d.casa), 3.4, 230);
      erupcao(s, [...navios.values()].filter(sumiu));
    },
    evento(d, antes, s) {
      const [mx, mz] = chao(s.casas.length - 1).map((v) => v / 2);
      if (d.evento === 'ventos') rajada(mx, mz, Math.max(mx, mz), 0.35, 44, 2.4);
      if (d.evento === 'generosa') s.jogadores.forEach((j, i) => { const o = frota(j.id)[0]; if (o) depois(i * 120, () => { const a = aoMar(o)(); espirro(a[0], a[2]); voar('barril', () => a, conves(o)); }); });
      if (d.evento === 'mares') [...antes.xs, ...s.xs].forEach((c, i) => depois(i * 90, () => { const [x, z] = chao(c); brilho(x, altura(x, z) + 4, z, i < antes.xs.length ? '#ff8a6a' : '#ffe27a'); anel(x, z, { cor: '#ffe27a', raio: 20, vida: 0.8 }); }));
    },
    fim(d, antes, s) {
      const time = (s.fim?.vencedores || [d.quem]).flatMap(frota);
      time.forEach((o, i) => { const [x, z] = onde(o); depois(i * 300, () => fogos(x, z, o.cor, 14)); festa(o, 6, i * 200); });
      if (time[0]) focar(...onde(time[0]), 7, 300);
    },
  };
  PORTAS.suborno = PORTAS.proposta;

  return {
    /** Encena uma linha do diário. `eu` é quem está olhando: só a carga dele aparece aberta. */
    acontecer(d, antes, s, eu) {
      PORTAS[d.tipo]?.(d, antes, s, eu);
      // o que eu faço (ou fazem comigo) a câmera mostra de perto
      const o = eu != null && ['construiu', 'troca', 'tratado', 'roubo'].includes(d.tipo) && [d.quem, d.rival].includes(eu) && (d.casa != null ? perto(frota(d.quem), chao(d.casa)) : par(d.quem, d.rival)?.[0] || frota(d.quem)[0]);
      if (o) focar(...onde(o), 2.6, 230);
    },
    obra, carta, redemoinho,
    /** X no mar: um bote leva os piratas e o baú, para ninguém pisar na água. */
    bote(x, z, seg) {
      carregar('cenario').then(() => {
        const o = copia('bote'); let t = 0;
        cena.add(o); o.position.set(x, -1, z);
        vivos.push((dt) => {
          t += dt;
          o.scale.setScalar(2.3 * Math.max(0.01, Math.min(1, t * 4, (seg - t) * 4)));
          o.rotation.z = Math.sin(t * 2) * 0.03;
          if (t < seg) return true;
          cena.remove(o);
          return false;
        });
      }, () => {});
    },
    /** Bala que ninguém viu de onde veio: desce do alto sobre o navio. */
    balaPerdida(o) {
      const [x, z] = onde(o);
      voar('bala', () => [x - 90, 70, z - 60], () => [x, 6, z], { seg: 0.6, alto: 10, tam: 1.2, fim: (a, b, c) => { espirro(a, c); faisca(a, b, c, { cor: '#ffb43a', n: 12, forca: 14, sobe: 12, vida: 0.45, tam: 6, soma: true }); avariar(o); } });
    },
  };
}
