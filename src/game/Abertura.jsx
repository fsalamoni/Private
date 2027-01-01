/**
 * Abertura: um galeão cruza o mar ao entardecer e o nome do jogo aparece.
 * É uma cena 3D ao vivo (não um arquivo de vídeo): leve no celular e sempre pode ser pulada.
 */
import { useEffect, useRef } from 'react';
import { AmbientLight, DirectionalLight, Fog, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three';
import { criarNavio } from './navio3d.js';
import { musica } from './som.js';

const DURA = 9; // segundos
const onda = (x, z, t) => Math.sin(x * 0.045 + t * 0.9) * 1.5 + Math.sin(z * 0.06 + t * 1.25) * 1.1 + Math.sin((x + z) * 0.11 + t * 1.7) * 0.4;

export default function Abertura({ aoFim }) {
  const ref = useRef(null);
  const fim = useRef(aoFim);
  fim.current = aoFim;

  useEffect(() => {
    const canvas = ref.current;
    let render;
    try { render = new WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch { fim.current(); return undefined; }
    const cena = new Scene();
    cena.fog = new Fog('#d98a62', 260, 640);
    const camera = new PerspectiveCamera(38, 1, 1, 4000);
    cena.add(new HemisphereLight('#ffe2c4', '#0d3048', 1.7), new AmbientLight('#a9c6dc', 0.9));
    const sol = new DirectionalLight('#ffb070', 2.1); // sol baixo, atrás do navio
    sol.position.set(-120, 38, -160);
    cena.add(sol);

    const geoMar = new PlaneGeometry(900, 900, 56, 56);
    geoMar.rotateX(-Math.PI / 2);
    const mar = new Mesh(geoMar, new MeshStandardMaterial({ color: '#126482', emissive: '#062a3c', roughness: 0.5, flatShading: true }));
    const longe = new Mesh(new PlaneGeometry(6000, 6000), mar.material); // mar parado até o horizonte, sob a névoa
    longe.rotation.x = -Math.PI / 2; longe.position.y = -2.5;
    cena.add(mar, longe);

    const navio = criarNavio({ cor: '#c8322a' }, 'navio');
    navio.montar({ mastros: 2, canhoes: 2, vidas: 3 });
    navio.raiz.scale.setScalar(1.5);
    navio.sombra.visible = false;
    cena.add(navio.raiz);

    const medir = () => {
      const w = canvas.clientWidth; const h = canvas.clientHeight;
      render.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.2e6 / (w * h || 1))));
      render.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w < h ? 52 : 38; // em pé, abre o campo para o navio caber
      camera.updateProjectionMatrix();
    };
    const olho = new ResizeObserver(medir);
    olho.observe(canvas);
    medir();

    const pos = geoMar.attributes.position;
    let t0 = 0;
    let laco = 0;
    const quadro = (ms) => {
      laco = requestAnimationFrame(quadro);
      t0 ||= ms;
      const t = (ms - t0) / 1000;
      for (let i = 0; i < pos.count; i += 1) pos.setY(i, onda(pos.getX(i), pos.getZ(i), t));
      pos.needsUpdate = true;
      const x = -95 + t * 13;
      navio.raiz.position.set(x, onda(x, 0, t) * 0.6 + 1.2, 0);
      navio.raiz.rotation.z = (onda(x + 6, 0, t) - onda(x - 6, 0, t)) * 0.035; // proa sobe e desce com a onda
      navio.balancar(t, 0);
      const k = Math.min(1, t / DURA);
      const recuo = camera.aspect < 1 ? 2.1 : 1.45; // em pé, a câmera recua para o navio caber
      camera.position.set(x + (70 - k * 28) * recuo, 14 + k * 8, (92 - k * 30) * recuo);
      camera.lookAt(x + 4, camera.aspect < 1 ? 34 : 27, 0);
      render.render(cena, camera);
      if (t > DURA) fim.current();
    };
    laco = requestAnimationFrame(quadro);
    musica(true);
    return () => { cancelAnimationFrame(laco); olho.disconnect(); navio.descartar(); geoMar.dispose(); longe.geometry.dispose(); mar.material.dispose(); render.dispose(); render.forceContextLoss(); musica(false); };
  }, []);

  return (
    <div className="abertura" role="dialog" aria-label="Abertura do jogo">
      <i className="sol" aria-hidden="true" />
      <canvas ref={ref} aria-hidden="true" />
      <div className="letreiro">
        <p>De 2 a 6 capitães</p>
        <h1>Maré de Saque</h1>
        <p>Conquiste ilhas. Afunde rivais. Enterre ouro.</p>
      </div>
      <button type="button" className="forte" autoFocus onClick={aoFim}>Pular abertura</button>
    </div>
  );
}
