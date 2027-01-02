/**
 * Modelos 3D prontos (public/modelos), feitos no Blender por scripts/modelos.
 * `await carregar('navio-mapa', 'ilhas')` e depois `copia('navio-mapa')` ou `copia('forte')`.
 * Medidas: 1 casa = 40, Y para cima, proa em +X, linha d'água ou chão em Y = 0.
 */
import { Group, InstancedMesh, Matrix4, ShaderChunk } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Materiais que cada cópia pode tingir sem mudar as outras. Os demais são compartilhados. */
const PROPRIOS = ['pintura', 'vela', 'bandeira', 'velame'];
const baixados = new Map(); // arquivo → Promise
const nos = new Map(); // nome → nós que formam a miniatura
const figuras = {}; // `mata` e `traco`: os materiais pintados que ilhas, peças e cenário dividem

/** A pintura das figuras já traz luz e sombra: parte dela brilha por conta própria, para não escurecer na cena. */
function acender(m, quanto) { m.metalness = 0; m.roughness = 1; m.emissiveMap = m.map; m.emissive.set('#ffffff'); m.emissiveIntensity = quanto; }

/** O mesmo brilho próprio dos navios e personagens, já com a cor de cada peça por cima da figura. */
function avivar(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.3;');
}

/** Segundos que passam para as folhas: a vista adianta este relógio, e parado não há vento. */
export const vento = { value: 0 };
/** Folhas recortadas: os dois lados pegam a mesma luz, a beirada sai lisa e a copa balança. Pedra e tronco baixo ficam firmes. */
function folhear(m) {
  m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => {
    avivar(sh);
    sh.uniforms.vento = vento;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float vento;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float onde = instanceMatrix[3].x * 0.05 + instanceMatrix[3].z * 0.07;
      #else
        float onde = modelMatrix[3].x * 0.05 + modelMatrix[3].z * 0.07;
      #endif
      if (!(uv.x > 0.4375 && uv.y > 0.383 && uv.y < 0.883)) { // o quadro das pedras em mata.webp
        float solta = min(position.y * position.y * 0.0016, 0.5) + min(position.y, 2.) * 0.025;
        transformed.xz += solta * vec2(sin(vento * 1.1 + onde) + 0.35 * sin(vento * 2.7 + onde * 3. + position.x * 0.6), 0.7 * cos(vento * 0.9 + onde));
        transformed.y += 0.05 * solta * sin(vento * 3.1 + position.x + position.z);
      }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', ShaderChunk.normal_fragment_begin.replaceAll('normal *= faceDirection;', ''));
  };
}

/** Lê os bytes de um arquivo. Alguns servidores já entregam o .gz aberto, por isso a conferência. */
export async function lerGlb(bytes) {
  const b = new Uint8Array(bytes);
  const glb = b[0] === 0x1f && b[1] === 0x8b
    ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.buffer;
  return new GLTFLoader().parseAsync(glb, '');
}

export async function abrir(arquivo, bytes) {
  const { scene } = await lerGlb(bytes);
  if (arquivo.startsWith('navios/')) scene.traverse((o) => { if (o.material?.map) acender(o.material, 0.4); });
  if (arquivo === 'figuras') {
    scene.children.forEach((o) => { if (o.name === 'chao') nos.set('chao', [o]); else { figuras[o.name] = o.material; if (o.material.map) o.material.map.anisotropy = 8; } }); // o traço não some de lado
    folhear(figuras.mata); figuras.traco.onBeforeCompile = avivar;
    return;
  }
  if (arquivo.startsWith('navio')) { nos.set(arquivo, scene.children); return; }
  // "forte_bandeira" e "bau_tampa" acompanham "forte" e "bau"
  const nomes = scene.children.map((o) => o.name);
  scene.traverse((o) => { o.material = figuras[o.material?.name] || o.material; }); // vêm só com o nome
  scene.children.forEach((o) => {
    const dono = nomes.find((n) => o.name.startsWith(`${n}_`)) || o.name;
    nos.set(dono, [...(nos.get(dono) || []), o]);
  });
}

const gente = new Map(); // arquivo → Promise do GLB
/** Personagem com esqueleto e animações (public/modelos/personagens), baixado só quando entra em cena. `leve` é a malha de celular simples. */
export function pessoa(nome, leve) {
  const arq = `modelos/personagens/${nome}${leve ? '.leve' : ''}.glb.gz`;
  if (!gente.has(arq)) {
    const p = fetch(`${globalThis.VIDEOS ? '' : '/'}${arq}`) // a demonstração leva a pasta ao lado dela
      .then((r) => { if (!r.ok) throw new Error(`Modelo ${arq}: ${r.status}`); return r.arrayBuffer(); }).then(lerGlb).then((glb) => {
        glb.scene.traverse((o) => {
          if (o.material?.map) acender(o.material, 0.5);
        });
        return glb;
      });
    p.catch(() => gente.delete(arq)); // deixa tentar de novo
    gente.set(arq, p);
  }
  return gente.get(arq);
}

/** Baixa os arquivos que faltam: 'navio' (abertura), 'navio-mapa', 'navios/03_brigue', 'ilhas', 'pecas' e 'cenario'. Rejeita se algum falhar. */
export function carregar(...arquivos) {
  return Promise.all(arquivos.map((a) => {
    if (!baixados.has(a)) {
      const embutido = globalThis.MODELOS?.[a]; // a demonstração de um arquivo só traz os modelos em base64
      const p = (embutido
        ? Promise.resolve(Uint8Array.from(atob(embutido), (c) => c.charCodeAt(0)).buffer)
        : fetch(`${globalThis.VIDEOS ? '' : '/'}modelos/${a}.glb.gz`) // a demonstração leva a pasta ao lado dela
          .then((r) => {
          if (!r.ok) throw new Error(`Modelo ${a}: ${r.status}`);
          return r.arrayBuffer();
        })).then(async (b) => { if (['ilhas', 'pecas', 'cenario'].includes(a)) await carregar('figuras'); return abrir(a, b); });
      p.catch(() => baixados.delete(a)); // deixa tentar de novo
      baixados.set(a, p);
    }
    return baixados.get(a);
  }));
}

/** Cópia nova de uma miniatura já carregada. A geometria é compartilhada: descarte só os materiais próprios. */
export function copia(nome) {
  if (!nos.has(nome)) throw new Error(`Modelo não carregado: ${nome}`);
  const g = new Group();
  g.name = nome;
  nos.get(nome).forEach((o) => g.add(o.clone()));
  const meus = {};
  g.traverse((o) => {
    const m = o.material?.name;
    if (PROPRIOS.includes(m)) o.material = meus[m] ||= o.material.clone();
  });
  g.userData.materiais = meus; // { pintura, vela, bandeira, velame }, só os que existem
  return g;
}

/**
 * Troca as malhas repetidas de um grupo parado (palmeiras, cais, moldura) por uma só com muitas cópias: a placa de vídeo
 * recebe um pedido por desenho, e não um por peça. O que tem material próprio, como a bandeira do forte, fica como está.
 */
export function juntar(grupo) {
  grupo.updateMatrixWorld(true);
  const iguais = new Map();
  grupo.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    const chave = `${o.geometry.uuid}|${[o.material].flat().map((m) => m.uuid)}`;
    iguais.set(chave, [...(iguais.get(chave) || []), o]);
  });
  const volta = new Matrix4().copy(grupo.matrixWorld).invert();
  iguais.forEach((malhas) => {
    if (malhas.length < 2) return;
    const junta = new InstancedMesh(malhas[0].geometry, malhas[0].material, malhas.length);
    malhas.forEach((o, i) => { junta.setMatrixAt(i, new Matrix4().multiplyMatrices(volta, o.matrixWorld)); o.removeFromParent(); });
    junta.userData.fixo = true; // a geometria é das miniaturas: ninguém a descarta
    grupo.add(junta);
  });
  return grupo;
}
