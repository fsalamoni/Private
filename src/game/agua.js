/**
 * A água da vista livre. Dois materiais, os dois calculados na placa de vídeo:
 * - `criarOceano`: o mar aberto em volta do tabuleiro, com ondas de verdade, reflexo do céu,
 *   brilho do sol e espuma nas cristas.
 * - `criarMarDoMapa`: o mar de dentro do tabuleiro, transparente no raso, com reflexos de luz
 *   e a espuma que vai e volta na costa de cada ilha.
 */
import { Color, DataTexture, LinearFilter, Mesh, PlaneGeometry, RedFormat, ShaderMaterial, UnsignedByteType, Vector2, Vector3 } from 'three';

// quatro ondas: direção (x, z), comprimento, altura e velocidade
const ONDAS = `
const int N = 4;
const vec4 O0 = vec4(0.96, 0.28, 260.0, 1.7);
const vec4 O1 = vec4(0.37, 0.93, 170.0, 1.1);
const vec4 O2 = vec4(-0.76, 0.65, 110.0, 0.6);
const vec4 O3 = vec4(0.87, -0.49, 70.0, 0.32);
// altura em xz e, em inc, a inclinação (dh/dx, dh/dz)
float mar(vec2 p, float t, float forca, out vec2 inc) {
  float h = 0.0; inc = vec2(0.0);
  vec4 o[4]; o[0] = O0; o[1] = O1; o[2] = O2; o[3] = O3;
  for (int i = 0; i < N; i++) {
    float k = 6.2832 / o[i].z;
    float fase = dot(o[i].xy, p) * k + t * (0.7 + float(i) * 0.35);
    h += o[i].w * sin(fase);
    inc += o[i].xy * (o[i].w * k * cos(fase));
  }
  inc *= forca;
  return h * forca;
}`;

const RUIDO = `
float sorte(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sorte(i), sorte(i + vec2(1.0, 0.0)), f.x), mix(sorte(i + vec2(0.0, 1.0)), sorte(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

// `hora` são os valores que mudam com a hora do dia: tom, véu e quanto do véu (ver tempo.js)
/**
 * Mar aberto. `centro` é o meio do tabuleiro; as ondas morrem longe dele, onde a névoa cobre.
 * `caixa` é o retângulo do tabuleiro: ali dentro este mar não é desenhado, senão as cristas furam o mar do mapa.
 */
export function criarOceano({ fundo, raso, ceu, centro, caixa, leve, hora }) {
  const uniforms = {
    t: { value: 0 },
    fundo: { value: new Color(fundo) }, raso: { value: new Color(raso) }, ceu: { value: new Color(ceu) },
    sol: { value: new Vector3(-0.45, 0.62, -0.64).normalize() },
    meio: { value: new Vector2(centro.x, centro.z) }, canto: { value: new Vector2(caixa.x, caixa.y) }, lado: { value: new Vector2(caixa.w, caixa.h) },
    ...hora, nevoaCor: { value: new Color(ceu) }, nevoaPerto: { value: 900 }, nevoaLonge: { value: 3200 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float t; uniform vec2 meio;
      varying vec3 vMundo; varying float vAlto; varying float vForca;
      ${ONDAS}
      void main() {
        vec4 m = modelMatrix * vec4(position, 1.0);
        vForca = 1.0 - smoothstep(700.0, 1280.0, distance(m.xz, meio));
        vec2 inc;
        vAlto = mar(m.xz, t, vForca, inc);
        m.y += vAlto;
        vMundo = m.xyz;
        gl_Position = projectionMatrix * viewMatrix * m;
      }`,
    fragmentShader: `
      uniform float t; uniform vec3 fundo; uniform vec3 raso; uniform vec3 ceu; uniform vec3 sol;
      uniform vec3 tom; uniform vec3 veu; uniform float quanto; uniform vec3 nevoaCor; uniform float nevoaPerto; uniform float nevoaLonge; uniform vec2 canto; uniform vec2 lado;
      varying vec3 vMundo; varying float vAlto; varying float vForca;
      ${ONDAS}
      ${RUIDO}
      void main() {
        vec2 dentro = (vMundo.xz - canto) / lado;
        if (dentro == clamp(dentro, 0.0, 1.0)) discard;
        vec2 inc;
        mar(vMundo.xz, t, vForca, inc);
        // marolas finas por cima das ondas grandes
        vec2 p = vMundo.xz * 0.045;
        float e = 0.35;
        float a = ruido(p + vec2(t * 0.35, t * 0.22)) + ruido(p * 2.3 - vec2(t * 0.28, -t * 0.4)) * 0.5;
        float ax = ruido(p + vec2(e, 0.0) + vec2(t * 0.35, t * 0.22)) + ruido((p + vec2(e, 0.0)) * 2.3 - vec2(t * 0.28, -t * 0.4)) * 0.5;
        float az = ruido(p + vec2(0.0, e) + vec2(t * 0.35, t * 0.22)) + ruido((p + vec2(0.0, e)) * 2.3 - vec2(t * 0.28, -t * 0.4)) * 0.5;
        inc += vec2(ax - a, az - a) * 0.3;
        vec3 n = normalize(vec3(-inc.x, 1.0, -inc.y));
        vec3 olho = normalize(cameraPosition - vMundo);
        float rasante = pow(1.0 - max(dot(n, olho), 0.0), 3.0);
        vec3 cor = mix(fundo, raso, clamp(0.18 + vAlto * 0.09, 0.0, 0.5)); // a crista deixa passar mais luz
        cor = mix(cor, mix(ceu, veu, quanto) * 1.25, rasante * 0.55);
        float brilho = pow(max(dot(reflect(-sol, n), olho), 0.0), 50.0);
        cor += vec3(1.0, 0.93, 0.78) * mix(vec3(1.0), veu * 2.2, quanto) * brilho * 0.16;
        // espuma em fios finos no alto da onda, esticados no sentido dela; mancha cheia parecia nuvem
        vec2 q = vec2(dot(vMundo.xz, vec2(0.96, 0.28)), dot(vMundo.xz, vec2(-0.28, 0.96)));
        float fio = (1.0 - abs(2.0 * ruido(q * vec2(0.16, 0.05) + t * 0.12) - 1.0)) * (1.0 - abs(2.0 * ruido(q * vec2(0.34, 0.13) - t * 0.17) - 1.0));
        float espuma = smoothstep(1.9, 3.6, vAlto + a * 0.5) * smoothstep(0.5, 0.95, fio);
        cor = mix(cor, vec3(0.93, 0.97, 0.98), espuma * 0.55);
        float longe = smoothstep(nevoaPerto, nevoaLonge, distance(cameraPosition, vMundo));
        gl_FragColor = vec4(mix(mix(cor * tom, veu, quanto * 0.1), nevoaCor, longe), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const lados = leve ? 72 : 128;
  const geo = new PlaneGeometry(2700, 2700, lados, lados);
  geo.rotateX(-Math.PI / 2);
  const perto = new Mesh(geo, material);
  perto.position.set(centro.x, -3, centro.z);
  perto.frustumCulled = false;
  const geoLonge = new PlaneGeometry(9000, 9000);
  geoLonge.rotateX(-Math.PI / 2);
  const longe = new Mesh(geoLonge, material);
  longe.position.set(centro.x, -3.4, centro.z);
  return {
    malhas: [longe, perto],
    tique(agora) { uniforms.t.value = agora; },
    nevoa(cor, de, ate) { uniforms.nevoaCor.value.set(cor); uniforms.nevoaPerto.value = de; uniforms.nevoaLonge.value = ate; },
    descartar() { geo.dispose(); geoLonge.dispose(); material.dispose(); },
  };
}

/**
 * O mar de dentro do tabuleiro: fundo e transparente no raso, para a areia do fundo aparecer perto
 * das ilhas, com reflexos de luz, brilho do sol e a espuma que vai e volta na costa.
 * `terra` é o campo 0..1 (0,5 = linha da costa) com `nx` por `ny` pontos, o mesmo do relevo;
 * `larg` e `alt` são o tamanho do tabuleiro na cena.
 */
export function criarMarDoMapa({ terra, nx, ny, larg, alt, fundo, raso, ceu, hora }) {
  const bytes = new Uint8Array(nx * ny);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.round(Math.min(1, Math.max(0, terra[i])) * 255);
  const mapa = new DataTexture(bytes, nx, ny, RedFormat, UnsignedByteType);
  mapa.magFilter = LinearFilter; mapa.minFilter = LinearFilter; mapa.needsUpdate = true;
  const uniforms = {
    t: { value: 0 }, ...hora, mapa: { value: mapa }, tam: { value: new Vector2(larg, alt) },
    fundo: { value: new Color(fundo) }, raso: { value: new Color(raso) }, ceu: { value: new Color(ceu) },
    sol: { value: new Vector3(-0.45, 0.62, -0.64).normalize() },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vMundo;
      void main() { vec4 m = modelMatrix * vec4(position, 1.0); vMundo = m.xyz; gl_Position = projectionMatrix * viewMatrix * m; }`,
    fragmentShader: `
      uniform float t; uniform vec3 tom; uniform vec3 veu; uniform float quanto; uniform sampler2D mapa; uniform vec2 tam;
      uniform vec3 fundo; uniform vec3 raso; uniform vec3 ceu; uniform vec3 sol;
      varying vec3 vMundo;
      ${RUIDO}
      // soma de senos em vez de ruído: a inclinação sai lisa, sem quadriculado no brilho
      float marola(vec2 p) {
        return sin(p.x * 5.1 + p.y * 2.3 + t * 1.1) * 0.5 + sin(p.y * 6.3 - p.x * 3.1 - t * 0.9) * 0.4
          + sin((p.x + p.y) * 9.7 + t * 1.6) * 0.22 + sin((p.x - p.y) * 13.1 - t * 1.3) * 0.14;
      }
      void main() {
        vec2 chao = vMundo.xz;
        float m = texture2D(mapa, chao / tam).r; // 0 no mar aberto, 0.5 na linha da costa
        float fundura = 1.0 - smoothstep(0.02, 0.5, m); // 1 no fundo, 0 na beira
        // marolas: inclinam a superfície para o brilho do sol e o reflexo do céu
        vec2 p = chao * 0.11; float e = 0.08;
        float a = marola(p);
        vec3 n = normalize(vec3((a - marola(p + vec2(e, 0.0))) * 0.5, 1.0, (a - marola(p + vec2(0.0, e))) * 0.5));
        vec3 olho = normalize(cameraPosition - vMundo);
        float rasante = pow(1.0 - max(dot(n, olho), 0.0), 3.0);
        vec3 cor = mix(raso, fundo, smoothstep(0.0, 0.85, fundura));
        // reflexos de luz no fundo raso: duas redes de linhas que se cruzam e andam
        vec2 q = chao * 0.16;
        float r1 = abs(sin(q.x * 1.3 + sin(q.y * 1.1 + t * 0.6) * 1.6 + t * 0.25));
        float r2 = abs(sin(q.y * 1.5 + sin(q.x * 0.9 - t * 0.5) * 1.8 - t * 0.2));
        float rede = pow(1.0 - min(r1, r2), 8.0);
        cor += vec3(0.75, 0.95, 0.9) * rede * (0.04 + 0.3 * (1.0 - fundura));
        cor = mix(cor, mix(ceu, veu, quanto) * 1.3, rasante * 0.4);
        // brilho largo e manso, quebrado por um ruído fino: o reflexo duro virava uma trama de risquinhos
        cor += vec3(1.0, 0.94, 0.8) * pow(max(dot(reflect(-sol, n), olho), 0.0), 40.0) * mix(vec3(1.0), veu * 2.2, quanto) * (0.03 + 0.2 * smoothstep(0.62, 0.95, ruido(chao * 0.5 + t * 0.5)));
        // espuma: renda que vem do mar para a praia e uma linha branca na beira
        float costa = smoothstep(0.12, 0.47, m);
        float vai = sin(m * 30.0 - t * 1.4 + ruido(chao * 0.07) * 5.0);
        float renda = smoothstep(0.6, 0.97, vai) * costa * (0.45 + 0.55 * ruido(chao * 0.4 + t * 0.4));
        float beira = smoothstep(0.4, 0.485, m) * (0.6 + 0.4 * ruido(chao * 0.55 - t * 0.6));
        float espuma = clamp(renda * 0.6 + beira, 0.0, 1.0);
        cor = mix(cor, vec3(0.96, 0.99, 1.0), espuma);
        float alfa = mix(0.42, 0.93, smoothstep(0.0, 0.7, fundura));
        gl_FragColor = vec4(mix(cor * tom, veu, quanto * 0.07), clamp(alfa + espuma * 0.5 + rasante * 0.2, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  });
  const geo = new PlaneGeometry(larg, alt);
  geo.rotateX(-Math.PI / 2); geo.translate(larg / 2, 0, alt / 2);
  const malha = new Mesh(geo, material);
  malha.renderOrder = 1;
  return {
    malha,
    tique(agora) { uniforms.t.value = agora; },
    descartar() { geo.dispose(); mapa.dispose(); material.dispose(); },
  };
}
