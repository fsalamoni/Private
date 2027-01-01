/**
 * Modelos 3D prontos (public/modelos), feitos no Blender por scripts/modelos.
 * `await carregar('navio-mapa', 'ilhas')` e depois `copia('navio-mapa')` ou `copia('forte')`.
 * Medidas: 1 casa = 40, Y para cima, proa em +X, linha d'água ou chão em Y = 0.
 */
import { Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Materiais que cada cópia pode tingir sem mudar as outras. Os demais são compartilhados. */
const PROPRIOS = ['pintura', 'vela', 'bandeira'];
const baixados = new Map(); // arquivo → Promise
const nos = new Map(); // nome → nós que formam a miniatura

/** Lê os bytes de um arquivo. Alguns servidores já entregam o .gz aberto, por isso a conferência. */
export async function abrir(arquivo, bytes) {
  const b = new Uint8Array(bytes);
  const glb = b[0] === 0x1f && b[1] === 0x8b
    ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.buffer;
  const { scene } = await new GLTFLoader().parseAsync(glb, '');
  if (arquivo.startsWith('navio')) { nos.set(arquivo, scene.children); return; }
  // "forte_bandeira" e "bau_tampa" acompanham "forte" e "bau"
  const nomes = scene.children.map((o) => o.name);
  scene.children.forEach((o) => {
    const dono = nomes.find((n) => o.name.startsWith(`${n}_`)) || o.name;
    nos.set(dono, [...(nos.get(dono) || []), o]);
  });
}

/** Baixa os arquivos que faltam: 'navio' (abertura), 'navio-mapa', 'ilhas' e 'pecas'. Rejeita se algum falhar. */
export function carregar(...arquivos) {
  return Promise.all(arquivos.map((a) => {
    if (!baixados.has(a)) {
      const embutido = globalThis.MODELOS?.[a]; // a demonstração de um arquivo só traz os modelos em base64
      const p = (embutido
        ? Promise.resolve(Uint8Array.from(atob(embutido), (c) => c.charCodeAt(0)).buffer)
        : fetch(`/modelos/${a}.glb.gz`).then((r) => {
          if (!r.ok) throw new Error(`Modelo ${a}: ${r.status}`);
          return r.arrayBuffer();
        })).then((b) => abrir(a, b));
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
  g.userData.materiais = meus; // { pintura, vela, bandeira }, só os que existem
  return g;
}
