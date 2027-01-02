/**
 * Motor do Maré de Saque: regras puras, sem tela e sem banco.
 *
 *   novaPartida(config, rand)            → estado inicial
 *   aplicar(estado, jogadorId, acao, ctx) → novo estado (lança Error se a jogada é inválida)
 *   visao(estado, jogadorId)             → o que esse jogador pode ver
 *
 * O mesmo arquivo roda no navegador (solo e mesa local) e nas Cloud Functions
 * (online). O acaso entra por `rand`: no servidor ele é criptográfico, então o
 * cliente nunca consegue prever dado, carta ou roleta.
 */
import {
  RECURSOS, CARTAS_RECURSO, PILHA_ABERTA, MODOS, PLACAS, NOMES_ILHAS, TESOUROS,
} from './data.js';
import { CAPITAES, EVENTOS, MAPAS, MAX_MISSOES, MISSOES, NOMES_ILHAS_EXTRA, TAMANHOS } from './extras.js';
import { contarFeito } from './premios.js';
import { chance, custosDe, lerRegras, limitesDe, porDados, textoNaRegra } from './regras.js';
import { comoJogador, ehCoroa, navegarFrotas, partiu, quantos, saquear } from './frotas.js';
import { dividirMapa } from './regioes.js';
import { FROTAS, modoVitoria } from './modos.js';
import { limiteDe, porChegada, progresso, regiaoDoLado, temEliminacao } from './vitoria.js';

const LADO = 6;
export const LINHAS = 12;
/** Linhas do mapa desta partida: 12 no manual, 18 nos tamanhos de três placas de altura. */
export const linhasDe = (s) => s.linhas ?? LINHAS;
const LETRAS = 'ABCDEFGHIJKLMNOPQR';

export { chance };

const erro = (msg) => { throw new Error(msg); };
const soma = (m) => RECURSOS.reduce((t, r) => t + (m?.[r] || 0), 0);
export const totalCartas = soma;
const vazio = () => ({ madeira: 0, ferro: 0, rum: 0, ouro: 0 });
const tem = (mao, custo) => RECURSOS.every((r) => (mao[r] || 0) >= (custo[r] || 0));
/** Dá para pagar a peça com esta mão, pelos preços da partida `s`? */
export const podePagar = (s, mao, item) => Boolean(mao) && tem(mao, custosDe(s)[item]);
const sorteio = (rand, n) => Math.floor(rand() * n);
const dado = (rand) => 1 + sorteio(rand, 6);
const embaralhar = (lista, rand) => {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = sorteio(rand, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Só aceita quantidades inteiras de 0 a 150 dos quatro recursos (a entrada vem da rede). */
function limpar(cartas) {
  const out = vazio();
  for (const r of RECURSOS) {
    const n = cartas?.[r] ?? 0;
    if (!Number.isInteger(n) || n < 0 || n > 150) erro('Quantidade de cartas inválida.');
    out[r] = n;
  }
  return out;
}

const NOME = { madeira: 'Madeira', ferro: 'Ferro', rum: 'Rum', ouro: 'Ouro' };
export const textoCartas = (m) => RECURSOS.filter((r) => m[r]).map((r) => `${m[r]} ${NOME[r]}`).join(', ') || 'nada';

// ---------------------------------------------------------------- mapa

/** Gira a placa de 90 em 90 graus. Exportada para o kit de impressão e os testes. */
export function girar(face, vezes) {
  let casas = face.mapa.map((l) => [...l]);
  let muros = face.muros.map(([r, c, d]) => [[r, c], d === 'E' ? [r, c + 1] : [r + 1, c]]);
  for (let i = 0; i < vezes; i += 1) {
    const antigas = casas;
    casas = antigas.map((l, r) => l.map((_, c) => antigas[LADO - 1 - c][r]));
    muros = muros.map((par) => par.map(([r, c]) => [c, LADO - 1 - r]));
  }
  return { casas, muros };
}

const muroId = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Lê uma grade de letras: preenche `casas` e acrescenta as ilhas, com os portos encostados nelas. */
function lerGrade(g, pos, casas, ilhas) {
  const visto = new Set();
  const viz = (r, c) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]
    .filter(([y, x]) => y >= 0 && x >= 0 && y < g.length && x < g[0].length);
  for (let r = 0; r < g.length; r += 1) {
    for (let c = 0; c < g[0].length; c += 1) {
      const ch = g[r][c];
      if (ch === '.' || ch === 'P' || visto.has(`${r},${c}`)) continue;
      const id = ilhas.length;
      const ilha = {
        id, tipo: ch === 'n' ? 'normal' : ch === 'm' ? 'mercante' : 'recurso',
        caveiras: Number(ch) || 0, casas: [], portos: [], dono: null, nome: '',
      };
      const fila = [[r, c]];
      visto.add(`${r},${c}`);
      while (fila.length) {
        const [y, x] = fila.pop();
        ilha.casas.push(pos(y, x));
        casas[pos(y, x)] = id;
        for (const [a, b] of viz(y, x)) {
          if (g[a][b] === ch && !visto.has(`${a},${b}`)) { visto.add(`${a},${b}`); fila.push([a, b]); }
          if (g[a][b] === 'P' && ch !== 'n' && !ilha.portos.includes(pos(a, b))) ilha.portos.push(pos(a, b));
        }
      }
      ilhas.push(ilha);
    }
  }
}

/** `grade` hexagonal: as mesmas placas, com as linhas ímpares deslocadas meia casa. Ilhas e portos continuam os da placa. */
export function montarMapa(disposicao, colunas, placas = PLACAS, linhas = LINHAS, grade = 'quadrada') {
  const hex = grade === 'hexagonal';
  const casas = Array(linhas * colunas).fill(-1);
  const ilhas = [];
  const muros = [];
  const porTile = colunas / LADO;
  disposicao.forEach(({ placa, face, giro }, i) => {
    const dr = Math.floor(i / porTile) * LADO;
    const dc = (i % porTile) * LADO;
    const { casas: g, muros: m } = girar(placas[placa][face], giro);
    const pos = (r, c) => (r + dr) * colunas + c + dc;
    lerGrade(g, pos, casas, ilhas);
    for (const [a, b] of m) {
      const [x, y] = [pos(...a), pos(...b)].sort((p, q) => p - q);
      muros.push(muroId(x, y));
      // No hexágono a casa tem dois lados embaixo: a barreira fecha os dois, senão o navio contorna.
      if (hex && y - x === colunas) muros.push(...vizinhas({ colunas, linhas, grade }, x).filter((v) => v > x + 1 && v !== y).map((v) => muroId(x, v)));
    }
  });
  return { colunas, ...(linhas !== LINHAS && { linhas }), ...(hex && { grade }), casas, ilhas, muros };
}

function mapaNavegavel(m) {
  const mar = m.casas.flatMap((v, i) => (v < 0 ? [i] : []));
  return mar.length > 0 && alcance({ ...m, navios: [] }, mar[0], {}).size === mar.length;
}

/** No hexágono um porto pode encostar também na ilha errada, e ninguém saberia qual ele serve. */
const portoDividido = (m) => emHex(m) && m.ilhas.some((i) => i.portos.some((p) => vizinhas(m, p)
  .some((c) => m.casas[c] >= 0 && m.casas[c] !== i.id && m.ilhas[m.casas[c]].tipo !== 'normal')));

function sortearMapa([largura, altura], rand, placas, grade) {
  const n = largura * altura;
  for (let t = 0; t < 500; t += 1) {
    // No pequeno ficam de fora as placas das Ilhas Mercantes; nos maiores as seis placas se repetem, com outra face e outro giro.
    const usadas = n === 4 ? [0, 1, 2, 3] : Array.from({ length: n }, (_, i) => i % 6);
    const disposicao = embaralhar(usadas, rand)
      .map((placa) => ({ placa, face: rand() < 0.5 ? 'a' : 'b', giro: sorteio(rand, 4) }));
    const m = montarMapa(disposicao, largura * LADO, placas, altura * LADO, grade);
    if (mapaNavegavel(m) && !portoDividido(m)) return { ...m, disposicao };
  }
  return erro('Não foi possível montar o mapa.');
}

/**
 * Mapa desenhado no editor: 12 linhas de 12 ou 18 letras, com a legenda das placas e sem barreiras.
 * Só lê; quem confere se dá para jogar é `validarDesenho`.
 */
export function lerDesenho(linhas) {
  if (!Array.isArray(linhas) || linhas.length !== LINHAS || linhas.some((l) => typeof l !== 'string')) erro('O mapa precisa ter 12 linhas.');
  const colunas = linhas[0].length;
  if (![12, 18].includes(colunas) || linhas.some((l) => l.length !== colunas || /[^.P123nm]/.test(l))) {
    erro('Cada linha do mapa precisa ter 12 ou 18 casas, só com as letras da legenda.');
  }
  const casas = Array(LINHAS * colunas).fill(-1);
  const ilhas = [];
  lerGrade(linhas.map((l) => [...l]), (r, c) => r * colunas + c, casas, ilhas);
  return { colunas, casas, ilhas, muros: [] };
}

/** Confere um mapa desenhado e diz quantos capitães cabem nele. A frase do erro aponta o que corrigir. */
export function validarDesenho(linhas) {
  const m = lerDesenho(linhas);
  const portos = m.ilhas.flatMap((i) => i.portos);
  const solto = [...linhas.join('')].findIndex((ch, c) => ch === 'P' && !portos.includes(c));
  if (solto >= 0) erro(`O porto em ${coord(m, solto)} não encosta em ilha de recursos nem em Ilha Mercante.`);
  const duplo = portos.find((p, i) => portos.indexOf(p) !== i);
  if (duplo != null) erro(`O porto em ${coord(m, duplo)} encosta em duas ilhas. Cada porto serve a uma ilha só.`);
  const sem = m.ilhas.find((i) => i.tipo !== 'normal' && !i.portos.length);
  if (sem) erro(`A ilha em ${coord(m, sem.casas[0])} está sem porto.`);
  const vagas = Math.min(6, m.ilhas.filter((i) => i.caveiras === 1).length);
  if (vagas < 2) erro('Desenhe pelo menos duas ilhas de 1 caveira: é nelas que os capitães começam.');
  if (!mapaNavegavel(m)) erro('Há mar fechado. Todo o mar precisa estar ligado.');
  return { ...m, vagas };
}

/** Caminho de volta: as 12 linhas de letras de um mapa montado (as barreiras ficam de fora). */
export function desenhoDe(m) {
  const portos = new Set(m.ilhas.flatMap((i) => i.portos));
  const letra = (v, c) => (v < 0 ? (portos.has(c) ? 'P' : '.') : ({ normal: 'n', mercante: 'm' }[m.ilhas[v].tipo] || String(m.ilhas[v].caveiras)));
  const tudo = m.casas.map(letra).join('');
  return Array.from({ length: LINHAS }, (_, r) => tudo.slice(r * m.colunas, (r + 1) * m.colunas));
}

// ---------------------------------------------------------------- consultas (servem ao motor, à IA e à tela)

export const coord = (s, casa) => `${LETRAS[Math.floor(casa / s.colunas)]}-${(casa % s.colunas) + 1}`;

/** O mapa é de hexágonos? As linhas ímpares ficam meia casa para a direita. */
export const emHex = (s) => s.grade === 'hexagonal';

export function vizinhas(s, casa) {
  const r = Math.floor(casa / s.colunas);
  const c = casa % s.colunas;
  const out = [];
  if (r > 0) out.push(casa - s.colunas);
  if (r < linhasDe(s) - 1) out.push(casa + s.colunas);
  if (c > 0) out.push(casa - 1);
  if (c < s.colunas - 1) out.push(casa + 1);
  if (emHex(s)) { // mais uma casa em cima e uma embaixo, do lado para onde a linha está deslocada
    const d = r % 2 ? 1 : -1;
    if (c + d >= 0 && c + d < s.colunas) {
      if (r > 0) out.push(casa - s.colunas + d);
      if (r < linhasDe(s) - 1) out.push(casa + s.colunas + d);
    }
  }
  return out;
}

/** Centro da casa no plano, com a distância entre casas vizinhas = 1 (x para a direita, y para baixo). */
export function centro(s, casa) {
  const r = Math.floor(casa / s.colunas);
  const c = casa % s.colunas;
  return emHex(s) ? [c + (r % 2) / 2, r * (Math.sqrt(3) / 2)] : [c, r];
}

/** Quantos passos separam `a` de `b`, sem contar obstáculos. Vale nos dois mapas. */
export function distancia(s, a, b) {
  const [ax, ay] = centro(s, a);
  const [bx, by] = centro(s, b);
  if (!emHex(s)) return Math.abs(ax - bx) + Math.abs(ay - by);
  const dy = Math.abs(ay - by) / (Math.sqrt(3) / 2);
  return Math.round(dy + Math.max(0, Math.abs(ax - bx) - dy / 2));
}

/** A Tempestade cobre a casa do centro e as que a cercam: 9 casas, ou 7 no hexágono. */
export const naTempestade = (s, casa) => s.tempestade != null && (emHex(s) ? distancia(s, casa, s.tempestade) <= 1
  : Math.abs(Math.floor(casa / s.colunas) - Math.floor(s.tempestade / s.colunas)) <= 1
    && Math.abs((casa % s.colunas) - (s.tempestade % s.colunas)) <= 1);

/** Casas vizinhas, sem barreira terrestre entre elas. */
export const ligadas = (s, a, b) => vizinhas(s, a).includes(b) && !s.muros.includes(muroId(a, b));
/** Como `ligadas`, mas também sem a borda da Tempestade no meio. */
export const interagem = (s, a, b) => ligadas(s, a, b) && naTempestade(s, a) === naTempestade(s, b);

/** O jogador ou, para um navio das Coroas, um dono de mentira com nome e mão vazia. */
export const jogador = (s, id) => s.jogadores.find((j) => j.id === id) ?? (ehCoroa(id) ? comoJogador(id) : undefined);
export const naviosDe = (s, id) => s.navios.filter((n) => n.dono === id);
export const ilhasDe = (s, id) => s.ilhas.filter((i) => i.dono === id);
export const navioEm = (s, casa) => s.navios.find((n) => n.casa === casa);
/** Na Névoa a visão esconde navios, então ela manda a contagem em `frota`. A Ilha do Vulcão vale 2. */
export const pontos = (s, id) => (jogador(s, id).frota ?? naviosDe(s, id).length) + ilhasDe(s, id).length + jogador(s, id).saque
  + (s.vulcao != null && s.ilhas[s.vulcao].dono === id ? 1 : 0);
export const aliados = (s, a, b) => a === b || (s.equipes > 0 && jogador(s, a)?.equipe === jogador(s, b)?.equipe);
export const pontosDoLado = (s, id) => s.jogadores.filter((j) => aliados(s, j.id, id)).reduce((t, j) => t + pontos(s, j.id), 0);
export const emTratado = (s, id) => s.turno.tratados.some((t) => aliados(s, t, id));
export const cartasDe = (j) => (j.mao ? soma(j.mao) : j.cartas);
export const movimentosDe = (s, n) => (n.parado || s.fase !== 'livre' ? 0 : s.turno.pontos + n.vento);
const eventoAtual = (s) => s.evento?.id;
/** Quantas cartas o jogador tem para pagar travessias da Tempestade (o Filho da Tempestade não paga). */
export const cartasDeTravessia = (j) => (j.capitao === 'tempestade' ? Infinity : cartasDe(j));

const VISTA = 3;
/** Névoa: casas que o jogador enxerga, ou null quando ele vê o mapa todo. */
export function casasVistas(s, id) {
  if (s.mapa !== 'nevoa' || s.fim || s.revelada) return null; // `revelada` só existe nos quadros do replay
  const fontes = [
    ...s.navios.filter((n) => aliados(s, n.dono, id)).map((n) => n.casa),
    ...s.ilhas.filter((i) => i.dono && aliados(s, i.dono, id)).flatMap((i) => i.casas),
  ];
  const vistas = new Set();
  for (const f of fontes) {
    if (emHex(s)) { s.casas.forEach((_, c) => { if (distancia(s, f, c) <= VISTA) vistas.add(c); }); continue; }
    const r0 = Math.floor(f / s.colunas);
    const c0 = f % s.colunas;
    for (let r = Math.max(0, r0 - VISTA); r <= Math.min(linhasDe(s) - 1, r0 + VISTA); r += 1) {
      for (let c = Math.max(0, c0 - VISTA); c <= Math.min(s.colunas - 1, c0 + VISTA); c += 1) vistas.add(r * s.colunas + c);
    }
  }
  return vistas;
}

/** Casas alcançáveis → { dist, de }. Navios bloqueiam. `cartas` limita as travessias da Tempestade. */
export function alcance(s, origem, { max = Infinity, cartas = Infinity } = {}) {
  const vis = new Map([[origem, { dist: 0, de: null, cartas }]]);
  let fila = [origem];
  while (fila.length) {
    const prox = [];
    for (const a of fila) {
      const v = vis.get(a);
      if (v.dist >= max || (a !== origem && s.gelo?.includes(a))) continue; // no gelo o navio encalha
      for (const b of vizinhas(s, a)) {
        if (vis.has(b) || s.casas[b] >= 0 || !ligadas(s, a, b) || navioEm(s, b)) continue;
        const cruza = naTempestade(s, a) !== naTempestade(s, b);
        if (cruza && v.cartas < 2) continue;
        vis.set(b, { dist: v.dist + 1, de: a, cartas: v.cartas - (cruza ? 2 : 0) });
        prox.push(b);
      }
    }
    fila = prox;
  }
  return vis;
}

export function caminho(mapa, destino) {
  const out = [];
  for (let c = destino; mapa.get(c)?.de != null; c = mapa.get(c).de) out.unshift(c);
  return out;
}

export function portosLivres(s, id) {
  return ilhasDe(s, id).flatMap((i) => i.portos).filter((c) => !navioEm(s, c));
}

/** Onde um navio novo pode entrar pela construção normal. */
export function casasParaNavio(s, id) {
  const lados = naviosDe(s, id).flatMap((n) => vizinhas(s, n.casa)
    .filter((c) => s.casas[c] < 0 && !navioEm(s, c) && interagem(s, n.casa, c)));
  return [...new Set([...portosLivres(s, id), ...lados])];
}

const noPorto = (s, id, ilha) => naviosDe(s, id).some((n) => ilha.portos.includes(n.casa) && !naTempestade(s, n.casa));

export const noMercante = (s, id) => s.ilhas.some((i) => i.tipo === 'mercante' && noPorto(s, id, i));
/** Trocar 2 por 1 com o banco: Ilha Mercante, Feira de contrabando ou o Mercador em porto próprio. */
export const podeBanco = (s, id) => noMercante(s, id) || eventoAtual(s) === 'feira'
  || (jogador(s, id).capitao === 'mercador' && ilhasDe(s, id).some((i) => noPorto(s, id, i)));

/** As 5 posições de comércio do manual. */
export function podeNegociar(s, a, b) {
  if (a === b || jogador(s, b).fora) return false;
  return naviosDe(s, a).some((x) => naviosDe(s, b).some((y) => interagem(s, x.casa, y.casa)))
    || ilhasDe(s, b).some((i) => noPorto(s, a, i))
    || ilhasDe(s, a).some((i) => noPorto(s, b, i))
    || noMercante(s, a) || noMercante(s, b);
}

/** Para ameaçar é preciso estar no porto do rival ou ao lado de um navio dele. */
export function podeAmeacar(s, a, b) {
  return !aliados(s, a, b) && (naviosDe(s, a).some((x) => naviosDe(s, b).some((y) => interagem(s, x.casa, y.casa)))
    || ilhasDe(s, b).some((i) => noPorto(s, a, i)));
}

const chave = (alvo) => (alvo.navio != null ? `n${alvo.navio}` : `i${alvo.ilha}`);

/** O que este navio pode atacar agora, da casa onde está. */
export function alvosDe(s, n) {
  if (s.fase !== 'livre') return [];
  const out = [];
  for (const o of s.navios) {
    if (!aliados(s, o.dono, n.dono) && !emTratado(s, o.dono) && interagem(s, n.casa, o.casa)) out.push({ navio: o.id });
  }
  for (const i of s.ilhas) {
    if (i.tipo === 'recurso' && eventoAtual(s) !== 'patrulha' && i.portos.includes(n.casa)
      && !(i.dono && (aliados(s, i.dono, n.dono) || emTratado(s, i.dono)))) {
      out.push({ ilha: i.id });
    }
  }
  return out.filter((a) => !n.atacou.includes(chave(a)));
}

/** Índices dos X que este navio pode cavar da casa onde está. */
export function tesourosDe(s, n) {
  if (s.fase !== 'livre') return [];
  return s.xs.flatMap((x, i) => {
    const ok = s.casas[x] < 0 ? x === n.casa : interagem(s, n.casa, x);
    return ok ? [i] : [];
  });
}

/**
 * Força dos dois lados de um ataque, [ataque, defesa], já com capitães e evento. Vale para o motor, a IA e a tela.
 * É o bônus somado ao dado ou, na batalha por dados (`porDados`), quantos dados cada lado rola.
 */
export function forcas(s, n, alvo) {
  const canhoes = (x) => {
    const c = eventoAtual(s) === 'polvora' ? 0 : x.canhoes;
    return !porDados(s) ? c : s.regras.dados === 'soma' ? c + 1 : Math.max(1, c);
  };
  if (alvo.navio != null) {
    return [canhoes(n) + (jogador(s, n.dono).capitao === 'artilheira' ? 1 : 0), canhoes(s.navios.find((x) => x.id === alvo.navio))];
  }
  const i = s.ilhas[alvo.ilha];
  return [canhoes(n), i.caveiras + (i.dono && jogador(s, i.dono).capitao === 'guardia' ? 1 : 0)];
}

/** Lados para onde o vento sopra conforme o dado de navegação, de 1 a 6. No hexágono são exatamente as 6 direções. */
export const VENTOS = ['leste', 'sudeste', 'sudoeste', 'oeste', 'noroeste', 'nordeste'];
/** Rumo do vento em graus (0 = leste, 90 = sul), ou null quando a regra não usa vento ou o dado ainda não rolou. */
export const ventoDe = (s) => (s.regras?.empate === 'vento' && s.turno.dado ? (s.turno.dado - 1) * 60 : null);

/** O empate é do ataque? `casa` é de onde o navio atira: a atual ou uma que a IA está avaliando. */
export function empateDoAtaque(s, n, alvo, casa = n.casa) {
  const regra = s.regras?.empate || 'ataque';
  if (regra !== 'vento') return regra === 'ataque';
  const v = ventoDe(s);
  if (v == null) return false;
  const de = centro(s, casa);
  // ilha: o rumo é a soma das casas dela que encostam no navio
  const alvos = alvo.navio != null ? [s.navios.find((x) => x.id === alvo.navio).casa] : vizinhas(s, casa).filter((c) => s.casas[c] === alvo.ilha);
  const rumo = alvos.map((c) => centro(s, c)).reduce((t, [x, y]) => [t[0] + x - de[0], t[1] + y - de[1]], [0, 0]);
  const g = (v * Math.PI) / 180;
  return rumo[0] * Math.cos(g) + rumo[1] * Math.sin(g) > 1e-6;
}
export const chanceDe = (s, n, alvo, casa) => chance(...forcas(s, n, alvo), { dados: porDados(s), empate: empateDoAtaque(s, n, alvo, casa) });

/** De quem é a vez de decidir agora (pode não ser o dono do turno). */
export function quemDecide(s) {
  if (s.fim) return null;
  if (s.pendente) return s.pendente.quem;
  if (s.fase === 'escolha') return s.ordemEscolha[0];
  return s.turno.jogador;
}

// ---------------------------------------------------------------- partida nova

/**
 * Sem as opções extras, é a partida do manual. `mapa` escolhe o tema (MAPAS), `desenho` troca as placas
 * por um mapa do editor, e `capitaes`, `eventos` e `missoes` ligam cada variedade. `regras` (regras.js) troca grade, dados, empate, preços e limites.
 */
export function novaPartida({
  modo = 'livre', jogadores, meta, minutos = 0, mapa, desenho, tamanho, capitaes, eventos, missoes, regras,
}, rand = Math.random, agora = Date.now()) {
  const m = MODOS[modo] || erro('Modo de jogo inválido.');
  if (!m.jogadores.includes(jogadores?.length)) erro('Número de jogadores inválido para este modo.');
  const tema = mapa || 'classico';
  if (!Object.hasOwn(MAPAS, tema)) erro('Mapa desconhecido.');
  const duelo = jogadores.length === 2;
  if (tamanho && !Object.hasOwn(TAMANHOS, tamanho)) erro('Tamanho de mapa desconhecido.');
  const porte = TAMANHOS[tamanho || (duelo ? 'pequeno' : 'medio')];
  const r = lerRegras(regras);
  const { vagas, ...terreno } = desenho ? validarDesenho(desenho) : sortearMapa(porte.placas, rand, MAPAS[tema].placas, r.grade);
  if (r.grade === 'hexagonal') terreno.grade = r.grade;
  if (terreno.ilhas.filter((i) => i.caveiras === 1).length < jogadores.length) erro('Este mapa não tem ilha de 1 caveira para todos os capitães. Escolha um tamanho maior.');
  const nomes = embaralhar(NOMES_ILHAS, rand);
  if (terreno.ilhas.length > nomes.length) nomes.push(...NOMES_ILHAS_EXTRA);
  terreno.ilhas.forEach((i) => { i.nome = nomes[i.id % nomes.length]; });
  const capitaesLivres = capitaes ? embaralhar(Object.keys(CAPITAES).filter((c) => !jogadores.some((j) => j.capitao === c)), rand) : [];

  const s = {
    v: 1, modo, equipes: m.equipes, meta: meta || m.meta, terminaEm: minutos ? agora + minutos * 60000 : null,
    ...terreno,
    regras: r,
    mapa: tema, gelo: [], vulcao: null, evento: null,
    opcoes: { capitaes: Boolean(capitaes), eventos: Boolean(eventos), missoes: Boolean(missoes) },
    xs: [], tempestade: null,
    banco: Object.fromEntries(RECURSOS.map((r) => [r, PILHA_ABERTA])),
    baralho: Object.fromEntries(RECURSOS.map((r) => [r, CARTAS_RECURSO[r] - PILHA_ABERTA])),
    tesouros: embaralhar(TESOUROS.flatMap((t) => Array(t.n).fill(t.id)), rand),
    jogadores: jogadores.map((j, i) => ({
      id: j.id, nome: j.nome, ia: Boolean(j.ia), nivel: j.nivel || 2, cor: j.cor, avatar: j.avatar || 0, ...(j.visual && { visual: j.visual }),
      equipe: m.equipes ? i % m.equipes : i, mao: vazio(), saque: 0,
      // Quem não escolheu capitão recebe um sorteado, sem repetir.
      capitao: capitaes ? (Object.hasOwn(CAPITAES, j.capitao) ? j.capitao : capitaesLivres.pop()) : null,
      missao: null, missoes: [],
    })),
    navios: [], proximoNavio: 1,
    fase: 'escolha', ordemEscolha: [], rodada: 0,
    turno: { jogador: null, dado: null, pontos: 0, tratados: [], trocasAliado: [], ofertas: 0, tentou: false },
    pendente: null, diario: [], seq: 0, feitos: {}, fim: null,
  };

  const nx = (tamanho && !desenho ? porte.xs : duelo ? 2 : jogadores.length >= 5 ? 4 : 3) + (MAPAS[tema].xExtra || 0);
  for (let i = 0; i < nx; i += 1) s.xs.push(roletaX(s, rand));
  const portos1 = s.ilhas.filter((i) => i.caveiras === 1).flatMap((i) => i.portos);
  // Em mapa apertado pode não haver canto sem porto inicial: depois de 300 tentativas, fica onde caiu.
  let tentativas = 0;
  do { s.tempestade = roleta(s, rand); tentativas += 1; } while (tentativas < 300 && portos1.some((p) => naTempestade(s, p)));

  if (tema === 'gelo') {
    const perto = new Set(s.ilhas.flatMap((i) => i.portos).flatMap((p) => [p, ...vizinhas(s, p)]));
    const livres = embaralhar(s.casas.flatMap((v, i) => (v < 0 && !perto.has(i) ? [i] : [])), rand);
    const alvo = Math.round(s.casas.length * 0.09);
    for (const c of livres) {
      if (s.gelo.length >= alvo) break;
      // O mar sem gelo continua todo ligado: ninguém é obrigado a encalhar para chegar a um porto.
      const casas = s.casas.map((v, i) => (i === c || s.gelo.includes(i) ? 99 : v));
      if (mapaNavegavel({ ...s, casas })) s.gelo.push(c);
    }
  }
  if (tema === 'vulcao') {
    const meio = (c) => Math.abs(Math.floor(c / s.colunas) - (linhasDe(s) - 1) / 2) + Math.abs((c % s.colunas) - (s.colunas - 1) / 2);
    const v = s.ilhas.filter((i) => i.caveiras >= 2).sort((a, b) => meio(a.casas[0]) - meio(b.casas[0]))[0]; // a mais central
    if (v) { s.vulcao = v.id; v.nome = 'Ilha do Vulcão'; }
  }
  dividirMapa(s, rand);
  if (modoVitoria(s) === 'coroa') { // a ilha mais defendida e mais central, fora das de início
    const ilhas = s.ilhas.filter((i) => i.tipo === 'recurso');
    const meio = (i) => ilhas.reduce((t, o) => t + distancia(s, i.casas[0], o.casas[0]), 0);
    const alvo = ilhas.sort((a, b) => Math.min(b.caveiras, 2) - Math.min(a.caveiras, 2) || meio(a) - meio(b))[0];
    s.coroa = alvo.id;
    if (alvo.id !== s.vulcao) alvo.nome = 'Ilha da Coroa';
    s.posse = null;
  }
  if (missoes) for (const j of s.jogadores) novaMissao(s, j, rand);

  let rolagens;
  let maior;
  do {
    rolagens = s.jogadores.map(() => dado(rand));
    maior = Math.max(...rolagens);
  } while (rolagens.filter((x) => x === maior).length > 1);
  const n = s.jogadores.length;
  const inicio = rolagens.indexOf(maior);
  s.ordemEscolha = s.jogadores.map((_, i) => s.jogadores[(inicio - i + n) % n].id);
  anotar(s, 'inicio', `${s.jogadores[inicio].nome} tirou ${maior} e escolhe a primeira ilha.`, { quem: s.jogadores[inicio].id });
  return s;
}

const roleta = (s, rand) => sorteio(rand, s.casas.length);
/** Casa para um X: mar, ou terra com mar encostado. Miolo de ilha (só em mapa do editor) ninguém alcança para cavar. */
function roletaX(s, rand) {
  let c;
  let tentativas = 0;
  do { c = roleta(s, rand); tentativas += 1; } while (tentativas < 300 && s.casas[c] >= 0 && !vizinhas(s, c).some((v) => s.casas[v] < 0 && ligadas(s, c, v)));
  return c;
}

export function anotar(s, tipo, texto, dados = {}) {
  s.seq += 1;
  s.diario.push({ seq: s.seq, tipo, texto, ...dados });
  contarFeito(s, tipo, dados);
  if (s.diario.length > 80) s.diario.shift();
}

// ---------------------------------------------------------------- missões e eventos

const FEITO = {
  frota: (s, j) => naviosDe(s, j.id).length >= 3,
  armada: (s, j) => naviosDe(s, j.id).some((n) => n.canhoes >= 2 && n.mastros >= 2),
  imperio: (s, j) => ilhasDe(s, j.id).length >= 3,
  fortaleza: (s, j) => ilhasDe(s, j.id).some((i) => i.caveiras >= 2),
  fartura: (s, j) => RECURSOS.every((r) => j.mao[r] >= 2),
};
const cumpriu = (s, j, m) => (MISSOES[m.id].conta ? m.n >= MISSOES[m.id].alvo : FEITO[m.id](s, j));

/** Sorteia uma missão que o jogador ainda não fez e que não esteja cumprida de saída. */
function novaMissao(s, j, rand) {
  const l = limitesDe(s);
  const impossivel = { frota: l.navios < 3, armada: l.canhoes < 2 || l.mastros < 2 };
  const livres = Object.keys(MISSOES).filter((id) => !impossivel[id] && !j.missoes.includes(id) && !cumpriu(s, j, { id, n: 0 }));
  j.missao = j.missoes.length < MAX_MISSOES && livres.length ? { id: livres[sorteio(rand, livres.length)], n: 0 } : null;
}

/** Soma um feito (cavou, afundou, trocou, cruzou) na missão de quem o fez, se for o que ela pede. */
function marcar(s, id, feito) {
  const m = jogador(s, id)?.missao;
  if (m && MISSOES[m.id].conta === feito) m.n += 1;
}

function conferirMissoes(s, rand) {
  if (s.fim) return;
  for (const j of s.jogadores) {
    if (!j.missao || !cumpriu(s, j, j.missao)) continue;
    j.missoes.push(j.missao.id);
    j.saque += 1;
    anotar(s, 'missao', `${j.nome} cumpriu a missão "${MISSOES[j.missao.id].titulo}" e ganhou 1 Ponto de Saque.`, { quem: j.id, missao: j.missao.id });
    novaMissao(s, j, rand);
  }
}

function sortearEvento(s, rand) {
  const ids = Object.keys(EVENTOS).filter((id) => id !== s.evento?.id);
  const id = ids[sorteio(rand, ids.length)];
  s.evento = { id, rodada: s.rodada };
  anotar(s, 'evento', `${EVENTOS[id].titulo}. ${textoNaRegra(s, id, EVENTOS[id].efeito)}`, { evento: id });
  if (id === 'generosa') for (const j of s.jogadores) if (!j.fora) comprar(s, j, rand);
  if (id === 'mares') s.xs = s.xs.map(() => roletaX(s, rand));
  if (id === 'tormenta') moverTempestade(s, rand);
  if (id === 'kraken') {
    const alvos = s.navios.filter((n) => n.vidas > 1); // o Kraken fere, mas não afunda
    if (!alvos.length) return;
    const n = alvos[sorteio(rand, alvos.length)];
    n.vidas -= 1;
    anotar(s, 'kraken', `O Kraken arrancou 1 vida de um navio de ${jogador(s, n.dono).nome}.`, { quem: n.dono, casa: n.casa });
  }
}

function erupcao(s) {
  const ilha = s.ilhas[s.vulcao];
  const perto = new Set(ilha.casas.flatMap((c) => vizinhas(s, c)));
  const atingidos = s.navios.filter((n) => perto.has(n.casa));
  const quantos = atingidos.length ? ` e atingiu ${atingidos.length} ${atingidos.length === 1 ? 'navio' : 'navios'}` : '';
  anotar(s, 'erupcao', `A Ilha do Vulcão entrou em erupção${quantos}.`, { casa: ilha.casas[0] });
  for (const n of atingidos) if (ferir(s, n, null)) passarCarga(s, n, null);
}

// ---------------------------------------------------------------- cartas

function comprar(s, j, rand) {
  if (soma(s.baralho) === 0) {
    for (const r of RECURSOS) {
      const sobra = Math.max(0, s.banco[r] - PILHA_ABERTA);
      s.banco[r] -= sobra;
      s.baralho[r] += sobra;
    }
  }
  const total = soma(s.baralho);
  if (!total) return null;
  let k = sorteio(rand, total);
  const r = RECURSOS.find((x) => { k -= s.baralho[x]; return k < 0; });
  s.baralho[r] -= 1;
  j.mao[r] += 1;
  return r;
}

/** Ilha com recurso próprio: a carta sai do baralho e, se lá acabou, da pilha aberta. */
function colher(s, j, r) {
  const monte = s.baralho[r] ? s.baralho : s.banco;
  if (!monte[r]) return null;
  monte[r] -= 1;
  j.mao[r] += 1;
  return r;
}

function pagar(s, j, custo) {
  if (!tem(j.mao, custo)) erro('Faltam recursos para isso.');
  for (const r of RECURSOS) { j.mao[r] -= custo[r] || 0; s.banco[r] += custo[r] || 0; }
}

function receber(s, j, cartas) {
  const veio = vazio();
  for (const r of RECURSOS) {
    veio[r] = Math.min(cartas[r] || 0, s.banco[r]);
    s.banco[r] -= veio[r];
    j.mao[r] += veio[r];
  }
  return veio;
}

/** Tira uma carta às cegas da mão. */
function tirar(j, rand) {
  const total = soma(j.mao);
  if (!total) return null;
  let k = sorteio(rand, total);
  const r = RECURSOS.find((x) => { k -= j.mao[x]; return k < 0; });
  j.mao[r] -= 1;
  return r;
}

/** Escolha automática de n cartas para pagar: tira sempre da pilha maior. */
export function maisAbundantes(mao, n) {
  const resto = { ...mao };
  const out = vazio();
  for (let i = 0; i < n; i += 1) {
    const r = RECURSOS.reduce((a, b) => (resto[b] > resto[a] ? b : a));
    if (!resto[r]) break;
    resto[r] -= 1;
    out[r] += 1;
  }
  return out;
}

// ---------------------------------------------------------------- navios

function porNavio(s, j, casa) {
  const parado = s.fase === 'livre';
  const l = limitesDe(s);
  const mastros = Math.min(l.mastros, j.capitao === 'carpinteiro' ? 1 : 0);
  s.navios.push({ id: s.proximoNavio, dono: j.id, casa, vidas: l.vidas, mastros, canhoes: 0, vento: 0, parado, atacou: [] });
  s.proximoNavio += 1;
}

/** Casa de mar livre mais próxima da sorteada (o manual manda usar a vizinha). */
function casaLivrePerto(s, alvo) {
  const vis = new Set([alvo]);
  let fila = [alvo];
  while (fila.length) {
    const livre = fila.find((c) => s.casas[c] < 0 && !navioEm(s, c));
    if (livre != null) return livre;
    fila = fila.flatMap((c) => vizinhas(s, c)).filter((c) => !vis.has(c) && vis.add(c));
  }
  return erro('Não há casa livre no mar.');
}

/** Tira 1 vida. Se afundar e houver vencedor com direito a prêmio, ele ganha o ponto. */
function ferir(s, n, premiado) {
  n.vidas -= 1;
  if (n.vidas > 0) return false;
  s.navios = s.navios.filter((x) => x.id !== n.id);
  const dono = jogador(s, n.dono);
  const quem = premiado?.coroa ? null : premiado; // a Coroa não ganha prêmio
  const premio = [];
  if (n.classe) partiu(s, n.classe);
  if (quem) {
    marcar(s, quem.id, 'afundou');
    saquear(s, quem);
    if (n.classe === 'galeao') {
      const veio = receber(s, quem, { ouro: 3 });
      premio.push(`${veio.ouro} Ouro`);
    } else { quem.saque += 1; premio.push('1 Ponto de Saque'); }
  }
  if (dono.recompensa) {
    if (quem) {
      const veio = receber(s, quem, { ouro: dono.recompensa });
      if (veio.ouro) premio.push(`${veio.ouro} Ouro de recompensa`);
    }
    dono.recompensa = 0;
  }
  anotar(s, 'afundou', `${n.classe ? FROTAS[n.classe].nome : `Um navio de ${dono.nome}`} afundou${premio.length ? `. ${quem.nome} ganhou ${premio.join(' e ')}` : ''}.`, { quem: dono.id, por: quem?.id ?? null, casa: n.casa, ...(n.classe && { classe: n.classe }) });
  return true;
}

/** Galeão do tesouro: a carga passa para o navio que venceu. Sem vencedor pirata (carta, vulcão, patrulha), ela se perde e outro galeão vem. */
function passarCarga(s, de, para) {
  if (!de.carga) return;
  const dono = para && jogador(s, para.dono);
  if (!dono || dono.coroa) { if (!s.navios.includes(de)) { partiu(s, 'galeao'); anotar(s, 'carga', 'O tesouro do galeão foi para o fundo.', { casa: de.casa }); } return; }
  delete de.carga;
  para.carga = true;
  anotar(s, 'carga', `${dono.nome} tomou a carga do galeão. Agora precisa chegar a um porto próprio.`, { quem: dono.id, casa: para.casa });
}

// ---------------------------------------------------------------- turno

function comecarTurno(s, id, rand) {
  const j = jogador(s, id);
  if (id === s.primeiro) {
    s.rodada += 1;
    if (limiteDe(s) && s.rodada > limiteDe(s)) { s.turno.jogador = id; encerrar(s, s.jogadores.map((x) => x.id).sort(porChegada(s))[0], 'limite'); return; }
    if (s.rodada > 1 && (quantos(s, 'patrulha') || quantos(s, 'galeao'))) navegarFrotas(s, rand);
    if (s.opcoes?.eventos && s.rodada > 1) sortearEvento(s, rand);
  }
  s.turno = { jogador: id, dado: null, pontos: 0, tratados: [], trocasAliado: [], ofertas: 0, tentou: false };
  s.pendente = null;
  s.navios.forEach((x) => { x.atacou = []; x.vento = 0; x.parado = false; });
  let veio = 0;
  const secas = [];
  for (const i of ilhasDe(s, id)) {
    if (i.portos.every((p) => naTempestade(s, p))) secas.push(i.nome);
    else if (i.recurso ? colher(s, j, i.recurso) : comprar(s, j, rand)) veio += 1;
  }
  // Região inteira do lado: quem está na vez e tem ilha nela recebe o bônus.
  for (const r of s.regioes || []) {
    if (!regiaoDoLado(s, r, id) || !r.ilhas.some((i) => s.ilhas[i].dono === id)) continue;
    for (let k = 0; k < s.regras.regioes.bonus; k += 1) if (colher(s, j, r.recurso)) veio += 1;
  }
  if (s.posse?.quem === id) {
    s.posse.rodadas += 1;
    anotar(s, 'posse', `${j.nome} segura ${s.ilhas[s.coroa].nome}: ${s.posse.rodadas} de ${s.regras.vitoria.rodadas}.`, { quem: id, ilha: s.coroa });
  }
  anotar(s, 'turno', `Vez de ${j.nome}. Coletou ${veio} ${veio === 1 ? 'carta' : 'cartas'}${secas.length ? `. A Tempestade parou ${secas.join(' e ')}` : ''}.`, { quem: id });
  if (naviosDe(s, id).length) {
    s.fase = 'antes';
  } else {
    s.fase = 'naufrago';
    if (!ilhasDe(s, id).length && !j.saque) s.pendente = { tipo: 'auxilio', quem: id };
  }
}

function passarVez(s, rand) {
  comecarTurno(s, proximoDe(s, s.turno.jogador), rand);
}
/** Quem joga depois deste, pulando quem saiu da partida. */
function proximoDe(s, id) {
  const i = s.jogadores.findIndex((j) => j.id === id);
  return [...s.jogadores.slice(i + 1), ...s.jogadores.slice(0, i + 1)].find((j) => !j.fora).id;
}

/** Eliminação: sem navio e sem ilha, a pessoa sai. As cartas dela vão para quem está na vez ou, se ele caiu sozinho, para o banco. */
function conferirForas(s) {
  if (s.fim || s.fase === 'escolha' || !temEliminacao(s)) return;
  for (const j of s.jogadores) {
    if (j.fora || naviosDe(s, j.id).length || ilhasDe(s, j.id).length) continue;
    const algoz = aliados(s, j.id, s.turno.jogador) ? null : jogador(s, s.turno.jogador);
    for (const r of RECURSOS) { (algoz ? algoz.mao : s.banco)[r] += j.mao[r]; j.mao[r] = 0; }
    j.fora = true;
    j.missao = null;
    if (s.primeiro === j.id) s.primeiro = proximoDe(s, j.id);
    anotar(s, 'fora', `${j.nome} ficou sem navio e sem ilha e saiu da partida${algoz ? `. ${algoz.nome} ficou com as cartas` : ''}.`, { quem: j.id, por: algoz?.id ?? null });
  }
}

/** Ilha da Coroa: a conta de rodadas é de quem a tomou e zera quando ela muda de lado. */
function conferirPosse(s) {
  if (s.fim || s.coroa == null) return;
  const { dono } = s.ilhas[s.coroa];
  if (!dono) s.posse = null;
  else if (!s.posse || !aliados(s, s.posse.quem, dono)) s.posse = { quem: dono, rodadas: 0 };
}

/** Galeão do tesouro: a carga conta quando o navio está em um porto do lado dele, fora da Tempestade. */
function conferirCarga(s) {
  const n = s.navios.find((x) => x.carga && !x.classe);
  if (s.fim || !n || naTempestade(s, n.casa) || !s.ilhas.some((i) => i.dono && aliados(s, i.dono, n.dono) && i.portos.includes(n.casa))) return;
  const j = jogador(s, n.dono);
  delete n.carga;
  j.cargas = (j.cargas || 0) + 1;
  partiu(s, 'galeao');
  anotar(s, 'carga', `${j.nome} desembarcou a carga do galeão.`, { quem: j.id, casa: n.casa, entregue: true });
}

function conferirVitoria(s) {
  if (s.fim || s.fase === 'escolha') return;
  const atual = s.turno.jogador;
  const ordem = [atual, ...s.jogadores.map((j) => j.id).filter((id) => id !== atual)];
  const v = ordem.find((id) => { const { feito, de } = progresso(s, id); return !jogador(s, id).fora && feito >= de; })
    ?? (temEliminacao(s) && ordem.find((id) => s.jogadores.every((j) => j.fora || aliados(s, j.id, id))));
  if (v) encerrar(s, v, modoVitoria(s) === 'pontos' ? 'meta' : modoVitoria(s));
}

/** O fim da frase "Fulano venceu...", conforme o modo. */
function comoVenceu(s, id, motivo) {
  const { feito } = progresso(s, id);
  if (motivo === 'limite') return ` no limite de ${limiteDe(s)} rodadas: era quem estava mais perto do objetivo (no empate, contam os pontos)`;
  return {
    ilhas: ` com ${feito} ilhas`, dominacao: ` e domina o mar, com ${feito} ilhas`, eliminacao: ': é o último no mar', coroa: `: segurou ${s.ilhas[s.coroa]?.nome} até o fim`,
    regioes: ` com ${feito} ${feito === 1 ? 'região inteira' : 'regiões inteiras'}`, tesouro: ` com o tesouro do galeão em porto seguro`,
  }[motivo] ?? ` com ${pontosDoLado(s, id)} pontos`;
}

function encerrar(s, vencedor, motivo) {
  const lado = s.jogadores.filter((j) => aliados(s, j.id, vencedor));
  s.fim = { vencedores: lado.map((j) => j.id), motivo, placar: s.jogadores.map((j) => ({ id: j.id, pontos: pontos(s, j.id) })) };
  s.fase = 'fim';
  s.pendente = null;
  anotar(s, 'fim', `${lado.map((j) => j.nome).join(' e ')} ${lado.length > 1 ? 'venceram' : 'venceu'}${comoVenceu(s, vencedor, motivo)}.`, { quem: vencedor });
}

/** Se o dono do turno ficou sem navios no meio dele, o turno acaba. */
function conferirNaufragio(s, rand) {
  if (s.fim || s.fase !== 'livre' || naviosDe(s, s.turno.jogador).length) return;
  anotar(s, 'fimTurno', `${jogador(s, s.turno.jogador).nome} ficou sem navios e o turno terminou.`, { quem: s.turno.jogador });
  conferirVitoria(s);
  if (!s.fim) passarVez(s, rand);
}

// ---------------------------------------------------------------- batalha

function dadosDoAlvo(s, alvo) {
  if (alvo.navio != null) {
    const n = s.navios.find((x) => x.id === alvo.navio);
    return { dono: n.dono, nome: n.classe ? FROTAS[n.classe].nome : `um navio de ${jogador(s, n.dono).nome}`, casa: n.casa };
  }
  const i = s.ilhas[alvo.ilha];
  return { dono: i.dono, nome: i.nome, casa: i.casas[0] };
}

export function batalhar(s, navioId, alvo, rand) {
  const n = s.navios.find((x) => x.id === navioId);
  const eu = jogador(s, n.dono);
  const d = dadosDoAlvo(s, alvo);
  const rival = d.dono ? jogador(s, d.dono) : null;
  n.atacou.push(chave(alvo));
  const f = forcas(s, n, alvo);
  // por dados, vale o maior de cada lado e não há bônus
  const rolagem = porDados(s) && f.map((quantos) => Array.from({ length: quantos }, () => dado(rand)).sort((x, y) => y - x));
  const [a, b] = rolagem ? rolagem.map((l) => l[0]) : [dado(rand), dado(rand)];
  const [fa, fd] = rolagem ? [0, 0] : f;
  const empate = empateDoAtaque(s, n, alvo) ? 'ataque' : 'defesa';
  const venceu = a + fa > b + fd || (a + fa === b + fd && empate === 'ataque');
  anotar(s, 'batalha', `${eu.nome} atacou ${d.nome}: ${a + fa} contra ${b + fd}. ${venceu ? 'Ataque venceu' : 'Defesa venceu'}.`, {
    quem: eu.id, rival: d.dono, ilha: alvo.ilha ?? null, ataque: [a, fa], defesa: [b, fd], ...(rolagem && { rolagem }), empate, venceu, casa: d.casa,
  });
  if (!venceu) { if (ferir(s, n, rival)) passarCarga(s, n, alvo.navio != null ? s.navios.find((x) => x.id === alvo.navio) : null); }
  else if (alvo.navio != null) {
    const carta = eu.capitao === 'abordadora' ? tirar(rival, rand) : null;
    if (carta) {
      eu.mao[carta] += 1;
      anotar(s, 'roubo', `${eu.nome} abordou o navio e levou 1 carta de ${rival.nome}.`, { quem: eu.id, rival: rival.id });
    }
    const o = s.navios.find((x) => x.id === alvo.navio);
    const afundou = ferir(s, o, eu);
    if (afundou || !o.classe) passarCarga(s, o, n); // de pirata para pirata basta vencer; do galeão, só afundando
  } else {
    if (rival) saquear(s, eu);
    s.ilhas[alvo.ilha].dono = eu.id;
    anotar(s, 'conquista', `${eu.nome} fincou bandeira em ${d.nome}.`, { quem: eu.id, ilha: alvo.ilha });
  }
}

// ---------------------------------------------------------------- tesouro

function resolverTesouro(s, n, rand) {
  const j = jogador(s, n.dono);
  const id = s.tesouros.shift();
  s.tesouros.push(id);
  const t = TESOUROS.find((x) => x.id === id);
  const { fx } = t;
  anotar(s, 'tesouro', `${j.nome} cavou "${t.titulo}": ${t.efeito}`, { quem: j.id, carta: id });
  if (t.tom === 'ruim' && j.capitao === 'cacadora') {
    anotar(s, 'escapou', `${j.nome} é Caça-Tesouros: a carta ruim não fez efeito.`, { quem: j.id });
    return false;
  }
  if (fx.ganha) receber(s, j, fx.ganha);
  if (fx.saque) j.saque += fx.saque;
  if (fx.peca && n[fx.peca] < limitesDe(s)[fx.peca]) n[fx.peca] += 1;
  if (fx.movimentos) s.turno.pontos += fx.movimentos;
  if (fx.perde) for (let i = 0; i < fx.perde; i += 1) { const r = tirar(j, rand); if (r) s.banco[r] += 1; }
  if (fx.perdeOuro) { s.banco.ouro += j.mao.ouro; j.mao.ouro = 0; }
  if (fx.dano && ferir(s, n, null)) passarCarga(s, n, null);
  if (fx.sorteia) { n.casa = -1; n.casa = casaLivrePerto(s, roleta(s, rand)); }
  if (fx.tempestade) moverTempestade(s, rand);
  const rivais = s.jogadores.filter((o) => !aliados(s, o.id, j.id) && !emTratado(s, o.id));
  if (fx.tributo) for (const o of rivais) { const r = tirar(o, rand); if (r) j.mao[r] += 1; }
  if (fx.roubar) {
    const opcoes = rivais.filter((o) => soma(o.mao)).map((o) => o.id);
    if (opcoes.length) s.pendente = { tipo: 'roubar', quem: j.id, n: fx.roubar, opcoes };
  }
  if (fx.tiro) {
    const vistas = casasVistas(s, j.id); // na Névoa, só dá para mirar no que se vê
    const opcoes = s.navios.filter((x) => rivais.some((o) => o.id === x.dono) && (!vistas || vistas.has(x.casa))).map((x) => x.id);
    if (opcoes.length) s.pendente = { tipo: 'tiro', quem: j.id, opcoes };
  }
  return Boolean(fx.fim);
}

function moverTempestade(s, rand) {
  s.tempestade = roleta(s, rand);
  anotar(s, 'tempestade', `A Tempestade foi para ${coord(s, s.tempestade)}.`, { casa: s.tempestade });
}

// ---------------------------------------------------------------- comércio

function transferir(s, p) {
  const a = jogador(s, p.de);
  const b = jogador(s, p.quem);
  if (!tem(a.mao, p.da) || !tem(b.mao, p.quer)) erro('Alguém não tem mais essas cartas.');
  for (const r of RECURSOS) {
    a.mao[r] += p.quer[r] - p.da[r];
    b.mao[r] += p.da[r] - p.quer[r];
  }
}

function conferirTrocaAliada(s, a, b, da, quer) {
  if (!aliados(s, a, b)) return;
  if (Math.abs(soma(da) - soma(quer)) > 1) erro('Entre aliados, ninguém pode ganhar mais de 1 carta na troca.');
}

// ---------------------------------------------------------------- ações

const ACOES = {
  escolherIlha(s, j, { ilha }, rand) {
    if (s.fase !== 'escolha') erro('A escolha das ilhas já terminou.');
    const i = s.ilhas[ilha];
    if (!i || i.caveiras !== 1 || i.dono) erro('Escolha uma ilha de 1 caveira que esteja livre.');
    i.dono = j.id;
    porNavio(s, j, i.portos[0]);
    for (let k = 0; k < 3; k += 1) comprar(s, j, rand);
    anotar(s, 'conquista', `${j.nome} começa em ${i.nome}.`, { quem: j.id, ilha });
    s.ordemEscolha.shift();
    if (!s.ordemEscolha.length) { s.primeiro = j.id; comecarTurno(s, j.id, rand); }
  },

  construir(s, j, { item, navio, casa }) {
    if (!['antes', 'livre'].includes(s.fase)) erro('Agora não dá para construir.');
    const limites = limitesDe(s);
    if (item === 'navio') {
      if (naviosDe(s, j.id).length >= limites.navios) erro(`Sua frota já tem ${limites.navios} ${limites.navios === 1 ? 'navio' : 'navios'}.`);
      if (!casasParaNavio(s, j.id).includes(casa)) erro('O navio precisa entrar em um porto livre seu ou ao lado de outro navio seu.');
      pagar(s, j, custosDe(s).navio);
      porNavio(s, j, casa);
      anotar(s, 'construiu', `${j.nome} lançou um navio novo.`, { quem: j.id, casa, item });
      return;
    }
    const campo = { mastro: 'mastros', canhao: 'canhoes', vida: 'vidas' }[item] || erro('Item desconhecido.');
    const n = s.navios.find((x) => x.id === navio && x.dono === j.id) || erro('Escolha um navio seu.');
    if (n[campo] >= limites[campo]) erro('Este navio já está no limite.');
    pagar(s, j, custosDe(s)[item]);
    n[campo] += 1;
    anotar(s, 'construiu', `${j.nome} pôs ${{ mastro: 'um mastro', canhao: 'um canhão', vida: 'uma vida' }[item]} em um navio.`, { quem: j.id, casa: n.casa, item });
  },

  enterrar(s, j) {
    if (!['antes', 'livre', 'naufrago'].includes(s.fase)) erro('Agora não dá para enterrar ouro.');
    pagar(s, j, custosDe(s).enterrar);
    j.saque += 1;
    anotar(s, 'enterrou', `${j.nome} enterrou 5 Ouro e ganhou 1 Ponto de Saque.`, { quem: j.id });
  },

  rolar(s, j, _a, rand) {
    if (s.fase !== 'antes') erro('O dado de navegação já foi rolado.');
    const d = dado(rand);
    s.fase = 'livre';
    const ev = eventoAtual(s);
    s.turno.dado = d;
    s.turno.pontos = Math.max(1, d + (j.capitao === 'navegador' ? 1 : 0) + (ev === 'ventos' ? 2 : 0) - (ev === 'calmaria' ? 1 : 0));
    naviosDe(s, j.id).forEach((n) => { n.vento = n.mastros; });
    anotar(s, 'dado', `${j.nome} tirou ${d} na navegação.`, { quem: j.id, dado: d });
    if (d === 1) moverTempestade(s, rand);
    if (d === 6 && s.vulcao != null) erupcao(s);
  },

  mover(s, j, { navio, caminho: passos, paga }) {
    if (s.fase !== 'livre') erro('Role o dado de navegação antes de mover.');
    const n = s.navios.find((x) => x.id === navio && x.dono === j.id) || erro('Escolha um navio seu.');
    const encalhado = 'O navio encalhou no gelo e só volta a andar no próximo turno.';
    if (n.parado) erro(s.gelo?.includes(n.casa) ? encalhado : 'Navio construído depois do dado só se move no próximo turno.');
    if (!Array.isArray(passos) || !passos.length || passos.length > 40) erro('Caminho inválido.');
    const nevoa = s.mapa === 'nevoa';
    for (const [k, c] of passos.entries()) {
      if (n.parado) erro(encalhado);
      // O passo é conferido antes de olhar quem está na casa: só a casa vizinha pode revelar um navio.
      if (!Number.isInteger(c) || s.casas[c] !== -1 || !ligadas(s, n.casa, c)) erro('O navio não passa por aí.');
      if (navioEm(s, c)) {
        if (!nevoa) erro('O navio não passa por aí.');
        if (k === 0) erro('Um navio surgiu da névoa no caminho.');
        // Na Névoa o caminho foi traçado sem ver tudo: se surge um navio à frente, o seu para onde está.
        anotar(s, 'nevoa', `Um navio de ${j.nome} parou ao avistar outro na névoa.`, { quem: j.id, casa: n.casa });
        break;
      }
      if (n.vento + s.turno.pontos < 1) erro('Acabaram os movimentos.');
      if (naTempestade(s, n.casa) !== naTempestade(s, c)) {
        marcar(s, j.id, 'cruzou');
        if (j.capitao !== 'tempestade') {
          const custo = paga ? limpar(paga) : maisAbundantes(j.mao, 2);
          if (soma(custo) !== 2) erro('Cruzar a borda da Tempestade custa 2 cartas.');
          pagar(s, j, custo);
          anotar(s, 'pedagio', `${j.nome} pagou 2 cartas para cruzar a Tempestade.`, { quem: j.id });
        }
      }
      if (n.vento) n.vento -= 1; else s.turno.pontos -= 1;
      n.casa = c;
      if (s.gelo?.includes(c)) n.parado = true;
    }
  },

  atacar(s, j, { navio, alvo }, rand) {
    const n = s.navios.find((x) => x.id === navio && x.dono === j.id) || erro('Escolha um navio seu.');
    const a = alvosDe(s, n).find((x) => alvo && x.navio === alvo.navio && x.ilha === alvo.ilha) || erro('Esse alvo não pode ser atacado agora.');
    const { dono } = dadosDoAlvo(s, a);
    if (dono && soma(jogador(s, dono).mao) > 0) {
      s.pendente = { tipo: 'suborno', etapa: 'oferta', quem: dono, atacante: j.id, defensor: dono, navio, alvo: a, da: vazio(), vezes: 0 };
      return;
    }
    batalhar(s, navio, a, rand);
  },

  cavar(s, j, { navio, x }, rand) {
    const n = s.navios.find((k) => k.id === navio && k.dono === j.id) || erro('Escolha um navio seu.');
    if (!tesourosDe(s, n).includes(x)) erro('Não há um X ao alcance deste navio.');
    marcar(s, j.id, 'cavou');
    const acabou = resolverTesouro(s, n, rand);
    s.xs[x] = roletaX(s, rand);
    if (acabou) { conferirVitoria(s); if (!s.fim) passarVez(s, rand); }
  },

  banco(s, j, { da, quer }) {
    if (!['livre', 'naufrago'].includes(s.fase)) erro('Role o dado antes de negociar.');
    if (!podeBanco(s, j.id)) erro('Atraque em uma Ilha Mercante para trocar com o banco.');
    const custo = limpar(da);
    if (soma(custo) !== 2) erro('O banco troca 2 cartas por 1.');
    if (!RECURSOS.includes(quer)) erro('Escolha o recurso que quer receber.');
    pagar(s, j, custo);
    if (!soma(receber(s, j, { [quer]: 1 }))) erro('O banco está sem esse recurso.');
    marcar(s, j.id, 'trocou');
    anotar(s, 'troca', `${j.nome} trocou ${textoCartas(custo)} por 1 ${NOME[quer]} no banco.`, { quem: j.id });
  },

  propor(s, j, { para, da, quer, ameaca }) {
    if (!['livre', 'naufrago'].includes(s.fase) || (s.fase === 'naufrago' && !s.turno.tentou)) erro('Agora não dá para negociar.');
    const o = jogador(s, para) || erro('Escolha com quem negociar.');
    if (ameaca ? !podeAmeacar(s, j.id, para) : !podeNegociar(s, j.id, para)) erro('Seus navios não estão em posição para isso.');
    if (ameaca && emTratado(s, para)) erro('Vocês têm um tratado neste turno.');
    if (aliados(s, j.id, para) && s.turno.trocasAliado.includes(para)) erro('Você já negociou com este aliado neste turno.');
    const a = limpar(da);
    const b = limpar(quer);
    if (soma(a) + soma(b) === 0) erro('A proposta está vazia.');
    conferirTrocaAliada(s, j.id, para, a, b);
    if (!tem(j.mao, a)) erro('Você não tem essas cartas.');
    // Teto por turno, como o da contraproposta e o do suborno: 6 dá uma proposta por rival na mesa cheia.
    if (s.turno.ofertas >= 6) erro('Você já fez propostas demais neste turno.');
    s.turno.ofertas += 1;
    s.pendente = { tipo: 'troca', quem: para, de: j.id, da: a, quer: b, ameaca: Boolean(ameaca), vezes: 0 };
    anotar(s, 'proposta', `${j.nome} ${ameaca ? 'ameaçou' : 'fez uma proposta a'} ${o.nome}: dá ${textoCartas(a)} e quer ${textoCartas(b)}.`, { quem: j.id, rival: para });
  },

  /** Resposta a qualquer situação pendente. */
  responder(s, j, a, rand) {
    const p = s.pendente || erro('Não há nada para responder.');
    s.pendente = null;
    if (p.tipo === 'auxilio') {
      if (!RECURSOS.includes(a.recurso) || !s.banco[a.recurso]) erro('Escolha um recurso disponível no banco.');
      receber(s, j, { [a.recurso]: 1 });
      anotar(s, 'auxilio', `${j.nome} recebeu 1 ${NOME[a.recurso]} de auxílio.`, { quem: j.id });
    } else if (p.tipo === 'roubar') {
      if (!p.opcoes.includes(a.rival)) erro('Escolha um dos rivais.');
      const o = jogador(s, a.rival);
      let n = 0;
      for (; n < p.n; n += 1) { const r = tirar(o, rand); if (!r) break; j.mao[r] += 1; }
      anotar(s, 'roubo', `${j.nome} roubou ${n} ${n === 1 ? 'carta' : 'cartas'} de ${o.nome}.`, { quem: j.id, rival: o.id });
    } else if (p.tipo === 'tiro') {
      if (!p.opcoes.includes(a.navio)) erro('Escolha um dos navios.');
      const atingido = s.navios.find((n) => n.id === a.navio);
      if (ferir(s, atingido, null)) passarCarga(s, atingido, null);
    } else if (p.tipo === 'doar') {
      if (a.aceita) {
        s.ilhas[p.ilha].dono = p.para;
        anotar(s, 'conquista', `${j.nome} cedeu ${s.ilhas[p.ilha].nome} a ${jogador(s, p.para).nome}.`, { quem: p.para, ilha: p.ilha, cedida: true });
      }
    } else if (p.tipo === 'troca') {
      const outro = p.de;
      if (a.aceita) {
        transferir(s, p);
        marcar(s, p.de, 'trocou');
        marcar(s, j.id, 'trocou');
        const parceiro = p.de === s.turno.jogador ? p.quem : p.de;
        if (aliados(s, parceiro, s.turno.jogador)) s.turno.trocasAliado.push(parceiro);
        else s.turno.tratados.push(parceiro);
        anotar(s, 'tratado', `${j.nome} aceitou. Tratado de paz com ${jogador(s, parceiro).nome} até o fim do turno.`, { quem: j.id, rival: outro });
      } else if (a.contra) {
        if (p.vezes >= 4) erro('Chega de contrapropostas: aceite ou recuse.');
        const da = limpar(a.contra.da);
        const quer = limpar(a.contra.quer);
        if (soma(da) + soma(quer) === 0) erro('A proposta está vazia.');
        if (!tem(j.mao, da)) erro('Você não tem essas cartas.');
        conferirTrocaAliada(s, j.id, outro, da, quer);
        s.pendente = { ...p, quem: outro, de: j.id, da, quer, ameaca: false, vezes: p.vezes + 1 };
        anotar(s, 'proposta', `${j.nome} fez uma contraproposta: dá ${textoCartas(da)} e quer ${textoCartas(quer)}.`, { quem: j.id, rival: outro });
      } else {
        anotar(s, 'recusa', `${j.nome} recusou.`, { quem: j.id, rival: outro });
      }
    } else if (p.tipo === 'suborno') {
      if (p.etapa === 'oferta') {
        const da = limpar(a.da);
        if (!soma(da)) { batalhar(s, p.navio, p.alvo, rand); return; }
        if (!tem(j.mao, da)) erro('Você não tem essas cartas.');
        s.pendente = { ...p, etapa: 'resposta', quem: p.atacante, da, vezes: p.vezes + 1 };
        anotar(s, 'suborno', `${j.nome} ofereceu ${textoCartas(da)} para não ser atacado.`, { quem: j.id, rival: p.atacante });
      } else if (a.aceita) {
        transferir(s, { de: p.defensor, quem: p.atacante, da: p.da, quer: vazio() });
        s.turno.tratados.push(p.defensor);
        anotar(s, 'tratado', `${j.nome} aceitou o suborno e desistiu do ataque.`, { quem: j.id, rival: p.defensor, suborno: true });
      } else if (p.vezes < 3) {
        s.pendente = { ...p, etapa: 'oferta', quem: p.defensor };
        anotar(s, 'recusa', `${j.nome} recusou o suborno.`, { quem: j.id, rival: p.defensor });
      } else {
        batalhar(s, p.navio, p.alvo, rand);
      }
    }
  },

  /** Equipes: pedir a ilha de um aliado estando no porto dela. */
  pedirIlha(s, j, { ilha }) {
    const i = s.ilhas[ilha];
    if (s.fase !== 'livre' || !i?.dono || i.dono === j.id || !aliados(s, i.dono, j.id) || !noPorto(s, j.id, i)) {
      erro('Atraque no porto do aliado para pedir a ilha.');
    }
    s.pendente = { tipo: 'doar', quem: i.dono, para: j.id, ilha };
  },

  /** Sem navios: tentativa grátis com dois dados. */
  tentarSorte(s, j, _a, rand) {
    if (s.fase !== 'naufrago' || s.turno.tentou) erro('A tentativa grátis já foi usada.');
    s.turno.tentou = true;
    const a = dado(rand);
    const b = dado(rand);
    anotar(s, 'sorte', `${j.nome} tirou ${a} e ${b}${a === b ? ': dupla, ganhou um navio' : ''}.`, { quem: j.id, dados: [a, b] });
    if (a === b) voltarAoMar(s, j, null, rand);
  },

  resgatar(s, j, { como, ilha, casa }, rand) {
    if (s.fase !== 'naufrago' || !s.turno.tentou) erro('Tente a sorte nos dados primeiro.');
    if (como === 'custo') pagar(s, j, custosDe(s).navio);
    else if (como === 'ouro') pagar(s, j, { ouro: 5 });
    else if (como === 'ponto') { if (!j.saque) erro('Você não tem Carta de Ponto de Saque.'); j.saque -= 1; }
    else if (como === 'ilha') {
      const i = s.ilhas[ilha];
      if (i?.dono !== j.id) erro('Escolha uma ilha sua.');
      i.dono = null;
    } else erro('Forma de resgate desconhecida.');
    voltarAoMar(s, j, casa, rand);
  },

  passar(s, j, _a, rand) {
    if (s.fase === 'antes') erro('Role o dado de navegação antes de encerrar.');
    if (s.fase === 'naufrago' && !s.turno.tentou) erro('Tente a sorte nos dados primeiro.');
    if (!['livre', 'naufrago'].includes(s.fase)) erro('Agora não dá para encerrar o turno.');
    passarVez(s, rand);
  },
};

function voltarAoMar(s, j, casa, rand) {
  const portos = portosLivres(s, j.id);
  const onde = portos.length ? (portos.includes(casa) ? casa : portos[0]) : casaLivrePerto(s, roleta(s, rand));
  porNavio(s, j, onde);
  s.fase = 'antes';
  anotar(s, 'construiu', `${j.nome} voltou ao mar em ${coord(s, onde)}.`, { quem: j.id, casa: onde, item: 'navio' });
}

/**
 * Aplica uma ação. Nunca muda o estado recebido.
 * @param {object} estado
 * @param {string} quem   id do jogador que está agindo
 * @param {{tipo:string}} acao
 */
export function aplicar(estado, quem, acao, { rand = Math.random, agora = Date.now() } = {}) {
  if (estado.fim) erro('A partida já terminou.');
  const s = structuredClone(estado);
  if (acao?.tipo === 'tempoEsgotado') {
    if (!s.terminaEm || agora < s.terminaEm) erro('O tempo ainda não acabou.');
    if (s.fase === 'escolha') erro('A partida só termina por tempo depois da escolha das ilhas.');
    // Desempate (o manual não define): mais Cartas de Ponto de Saque, depois mais navios.
    encerrar(s, s.jogadores.map((j) => j.id).sort(porChegada(s))[0], 'tempo');
    return s;
  }
  if (!Object.hasOwn(ACOES, acao?.tipo)) erro('Jogada desconhecida.');
  if (quemDecide(s) !== quem) erro('Não é a sua vez.');
  if (s.pendente && acao.tipo !== 'responder') erro('Responda primeiro à situação aberta.');
  ACOES[acao.tipo](s, jogador(s, quem), acao, rand);
  conferirPosse(s);
  conferirCarga(s);
  conferirForas(s);
  conferirMissoes(s, rand);
  conferirNaufragio(s, rand);
  conferirVitoria(s);
  return s;
}

/** Estado sem os segredos: mão e missão dos outros, baralhos fechados e, na Névoa, os navios longe da vista. */
export function visao(estado, id) {
  const { baralho, tesouros, ...resto } = estado;
  const vistas = casasVistas(estado, id);
  // Na Névoa, o que acontece com navios longe dos seus olhos não chega ao seu diário.
  const longe = (d) => ['batalha', 'nevoa', 'construiu', 'kraken', 'afundou'].includes(d.tipo) && d.ilha == null && d.casa != null
    && !vistas.has(d.casa) && ![d.quem, d.rival, d.por].some((x) => x && id && aliados(estado, x, id));
  return {
    ...resto,
    ...(vistas ? { diario: estado.diario.filter((d) => !longe(d)) } : {}),
    noBaralho: soma(baralho),
    navios: vistas ? estado.navios.filter((n) => vistas.has(n.casa)) : estado.navios,
    jogadores: estado.jogadores.map(({ mao, missao, ...j }) => ({
      ...j, cartas: soma(mao), mao: j.id === id ? mao : null, missao: j.id === id ? missao ?? null : null,
      ...(vistas ? { frota: naviosDe(estado, j.id).length } : {}),
    })),
  };
}
