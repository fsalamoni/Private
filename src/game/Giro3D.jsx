/**
 * Capitão e navio em 3D, girando devagar sobre o mar. Arrastar para os lados gira com o dedo ou o mouse.
 * Só é baixado quando aparece na tela; quem usa deixa a figura parada por baixo até `aoPronto`.
 */
import { useEffect, useRef } from 'react';
import { AmbientLight, AnimationMixer, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { clone as clonarEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { pessoa } from './modelos.js';
import { criarNavio } from './navio3d.js';
import { NAVIOS } from './navios.js';
import { PERSONAGENS } from './personagens.js';

export default function Giro3D({ avatar, casco, cor = '#c8322a', aoPronto }) {
  const ref = useRef(null);
  const palco = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    let render;
    try { render = new WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch { return undefined; } // sem 3D, fica a figura parada
    const cena = new Scene();
    cena.add(new HemisphereLight('#dff3ff', '#274a5e', 1.5), new AmbientLight('#ffffff', 0.35));
    const sol = new DirectionalLight('#fff1d0', 2.2);
    sol.position.set(-40, 70, 60);
    cena.add(sol);
    const camera = new PerspectiveCamera(30, 1, 1, 600);
    const chao = new CylinderGeometry(1, 1, 1, 48).translate(0, -0.5, 0); // o tampo em y = 0; a altura esconde a quilha
    const areia = new MeshStandardMaterial({ color: '#e0b468', roughness: 1 });
    const agua = new MeshStandardMaterial({ color: '#1f7f88', roughness: 0.6 });
    const lugar = (x, raio, alto, material) => { const g = new Group(); g.position.x = x; const d = new Mesh(chao, material); d.scale.set(raio, alto, raio); g.add(d); cena.add(g); return g; };
    const ilha = lugar(-21, 9, 3, areia);
    const mar = lugar(13, 23, 5, agua);

    const medir = () => {
      const w = canvas.clientWidth; const h = canvas.clientHeight;
      if (!w || !h) return;
      render.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      render.setSize(w, h, false);
      camera.aspect = w / h;
      const longe = Math.max(96, 128 / camera.aspect); // recua até os dois caberem na largura
      camera.position.set(3, longe * 0.26, longe);
      camera.lookAt(3, 13, 0);
      camera.updateProjectionMatrix();
    };
    const olho = new ResizeObserver(medir);
    olho.observe(canvas);

    let giro = 0.5; let puxao = null; let solto = 0;
    const desce = (e) => { puxao = e.clientX; canvas.setPointerCapture(e.pointerId); };
    const move = (e) => { if (puxao == null) return; giro += (e.clientX - puxao) * 0.012; puxao = e.clientX; solto = 1.5; };
    const sobe = () => { puxao = null; };
    canvas.addEventListener('pointerdown', desce); canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', sobe); canvas.addEventListener('pointercancel', sobe);

    const p = { gente: null, mixer: null, navio: null };
    palco.current = {
      capitao(n) {
        const nome = PERSONAGENS[n % PERSONAGENS.length];
        p.quer = nome;
        return pessoa(nome, true).then((glb) => {
          if (p.quer !== nome || p.fim) return;
          if (p.gente) { p.mixer.stopAllAction(); ilha.remove(p.gente); }
          p.gente = clonarEsqueleto(glb.scene);
          p.gente.scale.setScalar(25);
          ilha.add(p.gente);
          p.mixer = new AnimationMixer(p.gente);
          p.mixer.clipAction(glb.animations.find((a) => a.name === 'parado')).play();
        });
      },
      navio(n, tinta) {
        if (p.navio) { mar.remove(p.navio.raiz); p.navio.descartar(); }
        p.navio = criarNavio({ cor: tinta }, `navios/${NAVIOS[n].arquivo}.leve`, 'navio-mapa');
        p.navio.montar({ mastros: 2, canhoes: 2, vidas: 3 });
        p.navio.sombra.visible = false;
        p.navio.raiz.scale.setScalar(1.1);
        mar.add(p.navio.raiz);
      },
    };

    let laco = 0; let antes = 0;
    const quadro = (ms) => {
      laco = requestAnimationFrame(quadro);
      const dt = Math.min(0.05, (ms - antes) / 1000); antes = ms;
      solto = Math.max(0, solto - dt);
      if (puxao == null && !solto) giro += dt * 0.35;
      if (p.gente) p.gente.rotation.y = giro - 0.5;
      p.mixer?.update(dt);
      if (p.navio) { p.navio.raiz.rotation.y = giro; p.navio.balancar(ms / 1000, 0); }
      render.render(cena, camera);
    };
    // fora da tela não desenha: poupa a bateria de quem só está lendo
    const vigia = new IntersectionObserver(([e]) => { cancelAnimationFrame(laco); if (e.isIntersecting) laco = requestAnimationFrame(quadro); });
    vigia.observe(canvas);
    return () => {
      p.fim = true;
      cancelAnimationFrame(laco); olho.disconnect(); vigia.disconnect();
      p.navio?.descartar(); chao.dispose(); areia.dispose(); agua.dispose(); render.dispose(); render.forceContextLoss();
      palco.current = null;
    };
  }, []);

  useEffect(() => { palco.current?.capitao(avatar).then(aoPronto, () => {}); }, [avatar]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { palco.current?.navio(casco, cor); }, [casco, cor]);
  return <canvas ref={ref} aria-hidden="true" />;
}
