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
  RECURSOS, CARTAS_RECURSO, PILHA_ABERTA, CUSTOS, LIMITES, MODOS, PLACAS, NOMES_ILHAS, TESOUROS,
} from './data.js';
import { contarFeito } from './premios.js';

const LADO = 6;
export const LINHAS = 12;
const LETRAS = 'ABCDEFGHIJKL';

const erro = (msg) => { throw new Error(msg); };
const soma = (m) => RECURSOS.reduce((t, r) => t + (m?.[r] || 0), 0);
export const totalCartas = soma;
const vazio = () => ({ madeira: 0, ferro: 0, rum: 0, ouro: 0 });
const tem = (mao, custo) => RECURSOS.every((r) => (mao[r] || 0) >= (custo[r] || 0));
export const podePagar = (mao, item) => Boolean(mao) && tem(mao, CUSTOS[item]);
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

export function montarMapa(disposicao, colunas) {
  const casas = Array(LINHAS * colunas).fill(-1);
  const ilhas = [];
  const muros = [];
  const porTile = colunas / LADO;
  disposicao.forEach(({ placa, face, giro }, i) => {
    const dr = Math.floor(i / porTile) * LADO;
    const dc = (i % porTile) * LADO;
    const { casas: g, muros: m } = girar(PLACAS[placa][face], giro);
    const pos = (r, c) => (r + dr) * colunas + c + dc;
    const visto = new Set();
    const viz = (r, c) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]
      .filter(([y, x]) => y >= 0 && x >= 0 && y < LADO && x < LADO);
    for (let r = 0; r < LADO; r += 1) {
      for (let c = 0; c < LADO; c += 1) {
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
    for (const [a, b] of m) muros.push(muroId(pos(...a), pos(...b)));
  });
  return { colunas, casas, ilhas, muros };
}

function mapaNavegavel(m) {
  const mar = m.casas.flatMap((v, i) => (v < 0 ? [i] : []));
  return alcance({ ...m, navios: [] }, mar[0], {}).size === mar.length;
}

function sortearMapa(duelo, rand) {
  const colunas = duelo ? 12 : 18;
  for (let t = 0; t < 500; t += 1) {
    const usadas = duelo ? [0, 1, 2, 3] : [0, 1, 2, 3, 4, 5];
    const disposicao = embaralhar(usadas, rand)
      .map((placa) => ({ placa, face: rand() < 0.5 ? 'a' : 'b', giro: sorteio(rand, 4) }));
    const m = montarMapa(disposicao, colunas);
    if (mapaNavegavel(m)) return { ...m, disposicao };
  }
  return erro('Não foi possível montar o mapa.');
}

// ---------------------------------------------------------------- consultas (servem ao motor, à IA e à tela)

export const coord = (s, casa) => `${LETRAS[Math.floor(casa / s.colunas)]}-${(casa % s.colunas) + 1}`;

export function vizinhas(s, casa) {
  const r = Math.floor(casa / s.colunas);
  const c = casa % s.colunas;
  const out = [];
  if (r > 0) out.push(casa - s.colunas);
  if (r < LINHAS - 1) out.push(casa + s.colunas);
  if (c > 0) out.push(casa - 1);
  if (c < s.colunas - 1) out.push(casa + 1);
  return out;
}

export const naTempestade = (s, casa) => s.tempestade != null
  && Math.abs(Math.floor(casa / s.colunas) - Math.floor(s.tempestade / s.colunas)) <= 1
  && Math.abs((casa % s.colunas) - (s.tempestade % s.colunas)) <= 1;

/** Casas vizinhas na ortogonal, sem barreira terrestre entre elas. */
export const ligadas = (s, a, b) => vizinhas(s, a).includes(b) && !s.muros.includes(muroId(a, b));
/** Como `ligadas`, mas também sem a borda da Tempestade no meio. */
export const interagem = (s, a, b) => ligadas(s, a, b) && naTempestade(s, a) === naTempestade(s, b);

export const jogador = (s, id) => s.jogadores.find((j) => j.id === id);
export const naviosDe = (s, id) => s.navios.filter((n) => n.dono === id);
export const ilhasDe = (s, id) => s.ilhas.filter((i) => i.dono === id);
export const navioEm = (s, casa) => s.navios.find((n) => n.casa === casa);
export const pontos = (s, id) => naviosDe(s, id).length + ilhasDe(s, id).length + jogador(s, id).saque;
export const aliados = (s, a, b) => a === b || (s.equipes > 0 && jogador(s, a)?.equipe === jogador(s, b)?.equipe);
export const pontosDoLado = (s, id) => s.jogadores.filter((j) => aliados(s, j.id, id)).reduce((t, j) => t + pontos(s, j.id), 0);
export const emTratado = (s, id) => s.turno.tratados.some((t) => aliados(s, t, id));
export const cartasDe = (j) => (j.mao ? soma(j.mao) : j.cartas);
export const movimentosDe = (s, n) => (n.parado || s.fase !== 'livre' ? 0 : s.turno.pontos + n.vento);

/** Casas alcançáveis → { dist, de }. Navios bloqueiam. `cartas` limita as travessias da Tempestade. */
export function alcance(s, origem, { max = Infinity, cartas = Infinity } = {}) {
  const vis = new Map([[origem, { dist: 0, de: null, cartas }]]);
  let fila = [origem];
  while (fila.length) {
    const prox = [];
    for (const a of fila) {
      const v = vis.get(a);
      if (v.dist >= max) continue;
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

/** As 5 posições de comércio do manual. */
export function podeNegociar(s, a, b) {
  if (a === b) return false;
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
    if (i.tipo === 'recurso' && i.portos.includes(n.casa) && !(i.dono && (aliados(s, i.dono, n.dono) || emTratado(s, i.dono)))) {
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

/** Chance (0 a 1) de o atacante vencer, com empate a favor dele. */
export function chance(bonusAtaque, bonusDefesa) {
  let v = 0;
  for (let a = 1; a <= 6; a += 1) for (let d = 1; d <= 6; d += 1) if (a + bonusAtaque >= d + bonusDefesa) v += 1;
  return v / 36;
}

/** De quem é a vez de decidir agora (pode não ser o dono do turno). */
export function quemDecide(s) {
  if (s.fim) return null;
  if (s.pendente) return s.pendente.quem;
  if (s.fase === 'escolha') return s.ordemEscolha[0];
  return s.turno.jogador;
}

// ---------------------------------------------------------------- partida nova

export function novaPartida({ modo = 'livre', jogadores, meta, minutos = 0 }, rand = Math.random, agora = Date.now()) {
  const m = MODOS[modo] || erro('Modo de jogo inválido.');
  if (!m.jogadores.includes(jogadores?.length)) erro('Número de jogadores inválido para este modo.');
  const duelo = jogadores.length === 2;
  const mapa = sortearMapa(duelo, rand);
  const nomes = embaralhar(NOMES_ILHAS, rand);
  mapa.ilhas.forEach((i) => { i.nome = nomes[i.id % nomes.length]; });

  const s = {
    v: 1, modo, equipes: m.equipes, meta: meta || m.meta, terminaEm: minutos ? agora + minutos * 60000 : null,
    ...mapa,
    xs: [], tempestade: null,
    banco: Object.fromEntries(RECURSOS.map((r) => [r, PILHA_ABERTA])),
    baralho: Object.fromEntries(RECURSOS.map((r) => [r, CARTAS_RECURSO[r] - PILHA_ABERTA])),
    tesouros: embaralhar(TESOUROS.flatMap((t) => Array(t.n).fill(t.id)), rand),
    jogadores: jogadores.map((j, i) => ({
      id: j.id, nome: j.nome, ia: Boolean(j.ia), nivel: j.nivel || 2, cor: j.cor, avatar: j.avatar || 0, ...(j.visual && { visual: j.visual }),
      equipe: m.equipes ? i % m.equipes : i, mao: vazio(), saque: 0,
    })),
    navios: [], proximoNavio: 1,
    fase: 'escolha', ordemEscolha: [], rodada: 0,
    turno: { jogador: null, dado: null, pontos: 0, tratados: [], trocasAliado: [], ofertas: 0, tentou: false },
    pendente: null, diario: [], seq: 0, feitos: {}, fim: null,
  };

  const nx = duelo ? 2 : jogadores.length >= 5 ? 4 : 3;
  for (let i = 0; i < nx; i += 1) s.xs.push(roleta(s, rand));
  const portos1 = s.ilhas.filter((i) => i.caveiras === 1).flatMap((i) => i.portos);
  do { s.tempestade = roleta(s, rand); } while (portos1.some((p) => naTempestade(s, p)));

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

const roleta = (s, rand) => sorteio(rand, LINHAS * s.colunas);

function anotar(s, tipo, texto, dados = {}) {
  s.seq += 1;
  s.diario.push({ seq: s.seq, tipo, texto, ...dados });
  contarFeito(s, tipo, dados);
  if (s.diario.length > 80) s.diario.shift();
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
  s.navios.push({ id: s.proximoNavio, dono: j.id, casa, vidas: 3, mastros: 0, canhoes: 0, vento: 0, parado, atacou: [] });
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
  if (premiado) premiado.saque += 1;
  anotar(s, 'afundou', `Um navio de ${dono.nome} afundou${premiado ? `. ${premiado.nome} ganhou 1 Ponto de Saque` : ''}.`, { quem: dono.id, por: premiado?.id ?? null, casa: n.casa });
  return true;
}

// ---------------------------------------------------------------- turno

function comecarTurno(s, id, rand) {
  const j = jogador(s, id);
  if (id === s.primeiro) s.rodada += 1;
  s.turno = { jogador: id, dado: null, pontos: 0, tratados: [], trocasAliado: [], ofertas: 0, tentou: false };
  s.pendente = null;
  s.navios.forEach((x) => { x.atacou = []; x.vento = 0; x.parado = false; });
  let veio = 0;
  const secas = [];
  for (const i of ilhasDe(s, id)) {
    if (i.portos.every((p) => naTempestade(s, p))) secas.push(i.nome);
    else if (comprar(s, j, rand)) veio += 1;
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
  const i = s.jogadores.findIndex((j) => j.id === s.turno.jogador);
  comecarTurno(s, s.jogadores[(i + 1) % s.jogadores.length].id, rand);
}

function conferirVitoria(s) {
  if (s.fim || s.fase === 'escolha') return;
  const atual = s.turno.jogador;
  const ordem = [atual, ...s.jogadores.map((j) => j.id).filter((id) => id !== atual)];
  const v = ordem.find((id) => pontosDoLado(s, id) >= s.meta);
  if (v) encerrar(s, v, 'meta');
}

function encerrar(s, vencedor, motivo) {
  const lado = s.jogadores.filter((j) => aliados(s, j.id, vencedor));
  s.fim = { vencedores: lado.map((j) => j.id), motivo, placar: s.jogadores.map((j) => ({ id: j.id, pontos: pontos(s, j.id) })) };
  s.fase = 'fim';
  s.pendente = null;
  anotar(s, 'fim', `${lado.map((j) => j.nome).join(' e ')} ${lado.length > 1 ? 'venceram' : 'venceu'} com ${pontosDoLado(s, vencedor)} pontos.`, { quem: vencedor });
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
    return { dono: n.dono, bonus: n.canhoes, nome: `um navio de ${jogador(s, n.dono).nome}`, casa: n.casa };
  }
  const i = s.ilhas[alvo.ilha];
  return { dono: i.dono, bonus: i.caveiras, nome: i.nome, casa: i.casas[0] };
}

function batalhar(s, navioId, alvo, rand) {
  const n = s.navios.find((x) => x.id === navioId);
  const eu = jogador(s, n.dono);
  const d = dadosDoAlvo(s, alvo);
  const rival = d.dono ? jogador(s, d.dono) : null;
  n.atacou.push(chave(alvo));
  const a = dado(rand);
  const b = dado(rand);
  const venceu = a + n.canhoes >= b + d.bonus;
  anotar(s, 'batalha', `${eu.nome} atacou ${d.nome}: ${a + n.canhoes} contra ${b + d.bonus}. ${venceu ? 'Ataque venceu' : 'Defesa venceu'}.`, {
    quem: eu.id, rival: d.dono, ilha: alvo.ilha ?? null, ataque: [a, n.canhoes], defesa: [b, d.bonus], venceu, casa: d.casa,
  });
  if (!venceu) ferir(s, n, rival);
  else if (alvo.navio != null) ferir(s, s.navios.find((x) => x.id === alvo.navio), eu);
  else {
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
  if (fx.ganha) receber(s, j, fx.ganha);
  if (fx.saque) j.saque += fx.saque;
  if (fx.peca && n[fx.peca] < LIMITES[fx.peca]) n[fx.peca] += 1;
  if (fx.movimentos) s.turno.pontos += fx.movimentos;
  if (fx.perde) for (let i = 0; i < fx.perde; i += 1) { const r = tirar(j, rand); if (r) s.banco[r] += 1; }
  if (fx.perdeOuro) { s.banco.ouro += j.mao.ouro; j.mao.ouro = 0; }
  if (fx.dano) ferir(s, n, null);
  if (fx.sorteia) { n.casa = -1; n.casa = casaLivrePerto(s, roleta(s, rand)); }
  if (fx.tempestade) moverTempestade(s, rand);
  const rivais = s.jogadores.filter((o) => !aliados(s, o.id, j.id) && !emTratado(s, o.id));
  if (fx.tributo) for (const o of rivais) { const r = tirar(o, rand); if (r) j.mao[r] += 1; }
  if (fx.roubar) {
    const opcoes = rivais.filter((o) => soma(o.mao)).map((o) => o.id);
    if (opcoes.length) s.pendente = { tipo: 'roubar', quem: j.id, n: fx.roubar, opcoes };
  }
  if (fx.tiro) {
    const opcoes = s.navios.filter((x) => rivais.some((o) => o.id === x.dono)).map((x) => x.id);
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
    if (item === 'navio') {
      if (naviosDe(s, j.id).length >= LIMITES.navios) erro('Sua frota já tem 3 navios.');
      if (!casasParaNavio(s, j.id).includes(casa)) erro('O navio precisa entrar em um porto livre seu ou ao lado de outro navio seu.');
      pagar(s, j, CUSTOS.navio);
      porNavio(s, j, casa);
      anotar(s, 'construiu', `${j.nome} lançou um navio novo.`, { quem: j.id, casa });
      return;
    }
    const campo = { mastro: 'mastros', canhao: 'canhoes', vida: 'vidas' }[item] || erro('Item desconhecido.');
    const n = s.navios.find((x) => x.id === navio && x.dono === j.id) || erro('Escolha um navio seu.');
    if (n[campo] >= LIMITES[campo]) erro('Este navio já está no limite.');
    pagar(s, j, CUSTOS[item]);
    n[campo] += 1;
    anotar(s, 'construiu', `${j.nome} pôs ${{ mastro: 'um mastro', canhao: 'um canhão', vida: 'uma vida' }[item]} em um navio.`, { quem: j.id, casa: n.casa });
  },

  enterrar(s, j) {
    if (!['antes', 'livre', 'naufrago'].includes(s.fase)) erro('Agora não dá para enterrar ouro.');
    pagar(s, j, CUSTOS.enterrar);
    j.saque += 1;
    anotar(s, 'enterrou', `${j.nome} enterrou 5 Ouro e ganhou 1 Ponto de Saque.`, { quem: j.id });
  },

  rolar(s, j, _a, rand) {
    if (s.fase !== 'antes') erro('O dado de navegação já foi rolado.');
    const d = dado(rand);
    s.fase = 'livre';
    s.turno.dado = d;
    s.turno.pontos = d;
    naviosDe(s, j.id).forEach((n) => { n.vento = n.mastros; });
    anotar(s, 'dado', `${j.nome} tirou ${d} na navegação.`, { quem: j.id, dado: d });
    if (d === 1) moverTempestade(s, rand);
  },

  mover(s, j, { navio, caminho: passos, paga }) {
    if (s.fase !== 'livre') erro('Role o dado de navegação antes de mover.');
    const n = s.navios.find((x) => x.id === navio && x.dono === j.id) || erro('Escolha um navio seu.');
    if (n.parado) erro('Navio construído depois do dado só se move no próximo turno.');
    if (!Array.isArray(passos) || !passos.length || passos.length > 40) erro('Caminho inválido.');
    for (const c of passos) {
      if (!Number.isInteger(c) || s.casas[c] !== -1 || navioEm(s, c) || !ligadas(s, n.casa, c)) erro('O navio não passa por aí.');
      if (n.vento + s.turno.pontos < 1) erro('Acabaram os movimentos.');
      if (naTempestade(s, n.casa) !== naTempestade(s, c)) {
        const custo = paga ? limpar(paga) : maisAbundantes(j.mao, 2);
        if (soma(custo) !== 2) erro('Cruzar a borda da Tempestade custa 2 cartas.');
        pagar(s, j, custo);
        anotar(s, 'pedagio', `${j.nome} pagou 2 cartas para cruzar a Tempestade.`, { quem: j.id });
      }
      if (n.vento) n.vento -= 1; else s.turno.pontos -= 1;
      n.casa = c;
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
    const acabou = resolverTesouro(s, n, rand);
    s.xs[x] = roleta(s, rand);
    if (acabou) { conferirVitoria(s); if (!s.fim) passarVez(s, rand); }
  },

  banco(s, j, { da, quer }) {
    if (!['livre', 'naufrago'].includes(s.fase)) erro('Role o dado antes de negociar.');
    if (!noMercante(s, j.id)) erro('Atraque em uma Ilha Mercante para trocar com o banco.');
    const custo = limpar(da);
    if (soma(custo) !== 2) erro('O banco troca 2 cartas por 1.');
    if (!RECURSOS.includes(quer)) erro('Escolha o recurso que quer receber.');
    pagar(s, j, custo);
    if (!soma(receber(s, j, { [quer]: 1 }))) erro('O banco está sem esse recurso.');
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
      ferir(s, s.navios.find((n) => n.id === a.navio), null);
    } else if (p.tipo === 'doar') {
      if (a.aceita) {
        s.ilhas[p.ilha].dono = p.para;
        anotar(s, 'conquista', `${j.nome} cedeu ${s.ilhas[p.ilha].nome} a ${jogador(s, p.para).nome}.`, { quem: p.para, ilha: p.ilha });
      }
    } else if (p.tipo === 'troca') {
      const outro = p.de;
      if (a.aceita) {
        transferir(s, p);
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
        anotar(s, 'tratado', `${j.nome} aceitou o suborno e desistiu do ataque.`, { quem: j.id, rival: p.defensor });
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
    if (como === 'custo') pagar(s, j, CUSTOS.navio);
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
  anotar(s, 'construiu', `${j.nome} voltou ao mar em ${coord(s, onde)}.`, { quem: j.id, casa: onde });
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
    if (!s.terminaEm || agora < s.terminaEm || s.fase === 'escolha') erro('O tempo ainda não acabou.');
    // Desempate (o manual não define): mais Cartas de Ponto de Saque, depois mais navios.
    const ordem = s.jogadores.map((j) => j.id).sort((a, b) => pontosDoLado(s, b) - pontosDoLado(s, a)
      || jogador(s, b).saque - jogador(s, a).saque || naviosDe(s, b).length - naviosDe(s, a).length);
    encerrar(s, ordem[0], 'tempo');
    return s;
  }
  if (!Object.hasOwn(ACOES, acao?.tipo)) erro('Jogada desconhecida.');
  if (quemDecide(s) !== quem) erro('Não é a sua vez.');
  if (s.pendente && acao.tipo !== 'responder') erro('Responda primeiro à situação aberta.');
  ACOES[acao.tipo](s, jogador(s, quem), acao, rand);
  conferirNaufragio(s, rand);
  conferirVitoria(s);
  return s;
}

/** Estado sem os segredos: mão dos outros, baralhos fechados. */
export function visao(estado, id) {
  const { baralho, tesouros, ...resto } = estado;
  return {
    ...resto,
    noBaralho: soma(baralho),
    jogadores: estado.jogadores.map(({ mao, ...j }) => ({ ...j, cartas: soma(mao), mao: j.id === id ? mao : null })),
  };
}
