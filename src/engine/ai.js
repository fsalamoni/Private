/**
 * Capitães controlados pelo computador.
 * Recebem só a `visao` do próprio jogador: a IA não espia a mão de ninguém.
 * nivel 1 = Grumete, 2 = Contramestre, 3 = Capitão.
 */
import { RECURSOS } from './data.js';
import {
  alcance, alvosDe, aliados, caminho, cartasDe, cartasDeTravessia, casasParaNavio, chanceDe, emTratado, ilhasDe, jogador,
  maisAbundantes, movimentosDe, naTempestade, naviosDe, podeBanco, podeNegociar, podePagar, pontosDoLado, tesourosDe,
  totalCartas, vizinhas,
} from './engine.js';
import { custosDe, limitesDe } from './regras.js';
import { modoVitoria } from './modos.js';
import { limiteDe, progresso } from './vitoria.js';

const VALOR = { madeira: 1, ferro: 1.1, rum: 0.9, ouro: 1.35 };
const valor = (c) => RECURSOS.reduce((t, r) => t + (c[r] || 0) * VALOR[r], 0);
/** Turnos em que a IA se distrai e só navega o dado fora: é o que separa os níveis. Fixo por rodada. */
const DISTRACAO = { 1: 45, 2: 18, 3: 0 };
const distraida = (v, eu) => (v.rodada * 37 + eu.id.charCodeAt(eu.id.length - 1) * 61) % 100 < DISTRACAO[eu.nivel];
const melhor = (lista, nota) => lista.reduce((a, b) => (a === undefined || nota(b) > nota(a) ? b : a), undefined);

/** Missão que a IA persegue. O Grumete nem lê a carta. */
const missaoDe = (eu) => (eu.nivel > 1 ? eu.missao?.id : null);

/** Quanto falta para este lado vencer, no objetivo desta partida. */
const faltaDo = (v, id) => { const { feito, de } = progresso(v, id); return de - feito; };
/** Lado que precisa ser parado. Na Ilha da Coroa e no galeão, só quem já conta alguma coisa. */
const perigoso = (v, id, folga = 2) => faltaDo(v, id) <= folga && (modoVitoria(v) === 'pontos' || progresso(v, id).feito > 0);

/** Próxima compra que faz sentido guardar cartas para fazer. */
function objetivo(v, eu) {
  const frota = naviosDe(v, eu.id);
  const lim = limitesDe(v);
  if (frota.length < lim.navios) return 'navio';
  if (lim.canhoes && frota.some((n) => !n.canhoes)) return 'canhao';
  if (modoVitoria(v) === 'pontos') return 'enterrar';
  return frota.some((n) => n.canhoes < lim.canhoes) ? 'canhao' : frota.some((n) => n.mastros < lim.mastros) ? 'mastro' : 'vida';
}

function comprar(v, eu) {
  const frota = naviosDe(v, eu.id);
  const falta = v.meta - pontosDoLado(v, eu.id);
  // Fora do jogo por pontos, enterrar só serve de desempate: fica para o fim ou para ouro sobrando.
  const vale = modoVitoria(v) === 'pontos' ? falta <= 1 || frota.length >= 3 || eu.mao.ouro >= 7 : v.rodada >= limiteDe(v) - 1 || eu.mao.ouro >= 9;
  if (podePagar(v, eu.mao, 'enterrar') && vale) return { tipo: 'enterrar' };
  if (frota.length < limitesDe(v).navios && podePagar(v, eu.mao, 'navio')) {
    const casas = casasParaNavio(v, eu.id);
    const casa = casas.find((c) => !naTempestade(v, c)) ?? casas[0];
    if (casa != null) return { tipo: 'construir', item: 'navio', casa };
  }
  if (eu.nivel === 1 && v.rodada % 2) return null; // o Grumete esquece de gastar
  const guardando = frota.length < limitesDe(v).navios && totalCartas(eu.mao) < 6 && eu.nivel === 2;
  const ferido = frota.find((n) => n.vidas === 1);
  if (ferido && limitesDe(v).vidas > 1 && podePagar(v, eu.mao, 'vida')) return { tipo: 'construir', item: 'vida', navio: ferido.id };
  if (guardando) return null;
  if (missaoDe(eu) === 'armada') { // concentra as peças no navio mais equipado
    const nau = melhor(frota, (n) => n.canhoes + n.mastros);
    const item = nau && ['canhao', 'mastro'].find((x) => nau[x === 'canhao' ? 'canhoes' : 'mastros'] < limitesDe(v)[x === 'canhao' ? 'canhoes' : 'mastros'] && podePagar(v, eu.mao, x));
    if (item) return { tipo: 'construir', item, navio: nau.id };
  }
  const semCanhao = melhor(frota.filter((n) => n.canhoes < limitesDe(v).canhoes), (n) => n.vidas * 2 - n.canhoes);
  if (semCanhao && podePagar(v, eu.mao, 'canhao')) return { tipo: 'construir', item: 'canhao', navio: semCanhao.id };
  const semMastro = melhor(frota.filter((n) => n.mastros < Math.min(limitesDe(v).mastros, eu.nivel === 3 ? 2 : 1)), (n) => n.canhoes - n.mastros);
  if (semMastro && podePagar(v, eu.mao, 'mastro')) return { tipo: 'construir', item: 'mastro', navio: semMastro.id };
  return null;
}

/** Peso a mais de um navio como alvo: prêmio da Coroa, carga do galeão, recompensa e rival perto de sair da partida. */
function pesoNavio(v, o) {
  if (o.carga) return o.classe && o.vidas > 1 ? 1.2 : 3;
  if (o.classe) return 0;
  const dono = jogador(v, o.dono);
  const ultimo = o.vidas === 1 ? (dono.recompensa || 0) * 0.25 : 0;
  return ultimo + (modoVitoria(v) === 'eliminacao' ? 1 / Math.max(1, naviosDe(v, o.dono).length + ilhasDe(v, o.dono).length) : 0);
}

/** Peso a mais de uma ilha como alvo: o objetivo da partida, a região e o recurso que falta. */
function pesoIlha(v, i, id) {
  const modo = modoVitoria(v);
  let peso = 0;
  if (['ilhas', 'dominacao'].includes(modo)) peso += i.dono && perigoso(v, i.dono) ? 1.4 : 0.7;
  if (modo === 'eliminacao' && i.dono) peso += 0.5 + 1 / (naviosDe(v, i.dono).length + ilhasDe(v, i.dono).length);
  if (v.coroa === i.id) peso += 1.5 + (v.posse ? v.posse.rodadas : 0);
  const r = v.regioes?.[i.regiao];
  if (r) {
    const de = (x) => r.ilhas.filter((k) => v.ilhas[k].dono && aliados(v, v.ilhas[k].dono, x)).length;
    const k = modo === 'regioes' ? 1.6 : 0.5;
    peso += k * ((de(id) + 1) / r.ilhas.length);
    if (i.dono && de(i.dono) === r.ilhas.length) peso += k; // quebra a região completa do rival
  }
  if (i.recurso && !ilhasDe(v, id).some((x) => x.recurso === i.recurso)) peso += 0.3;
  return peso;
}

/** Quanto vale atacar: ganho provável menos o risco de perder vida ou navio. */
function valorAtaque(v, n, alvo, nivel, missao, casa) {
  const risco = nivel === 1 ? 0.1 : n.vidas === 1 ? 1.7 : 0.3;
  const p = chanceDe(v, n, alvo, casa);
  if (alvo.navio != null) {
    const o = v.navios.find((x) => x.id === alvo.navio);
    const lider = !o.classe && perigoso(v, o.dono) ? 0.5 : 0;
    return p * ((o.vidas === 1 ? 1.8 + (missao === 'terror' ? 0.8 : 0) : 0.45) + lider + pesoNavio(v, o)) - (1 - p) * risco;
  }
  const i = v.ilhas[alvo.ilha];
  const bonus = (missao === 'fortaleza' && i.caveiras > 1) || (missao === 'imperio' && ilhasDe(v, n.dono).length === 2) ? 0.8 : 0;
  return p * ((i.dono ? 1.7 : 1.4) * (v.vulcao === i.id ? 1.6 : 1) + bonus + pesoIlha(v, i, n.dono)) - (1 - p) * risco; // o Vulcão vale 2 pontos
}

function tarefas(v, eu, n) {
  const out = [];
  const missao = missaoDe(eu);
  const livre = (c) => c === n.casa || !v.navios.some((x) => x.casa === c);
  if (n.carga) { // com o tesouro a bordo, só interessa um porto do lado dele
    for (const i of v.ilhas) if (i.dono && aliados(v, i.dono, eu.id)) for (const casa of i.portos) if (livre(casa) && casa !== n.casa && !naTempestade(v, casa)) out.push({ casa, nota: 6 });
  }
  const coroa = v.coroa != null && v.ilhas[v.coroa].dono === eu.id ? v.ilhas[v.coroa] : null;
  const vigia = coroa?.portos.includes(n.casa); // quem guarda o porto da Ilha da Coroa não sai dele
  if (coroa && !vigia) for (const casa of coroa.portos) if (livre(casa)) out.push({ casa, nota: 1.6 });
  for (const i of v.ilhas) {
    if (i.tipo === 'recurso' && v.evento?.id !== 'patrulha' && !(i.dono && (aliados(v, i.dono, eu.id) || emTratado(v, i.dono))) && !n.atacou.includes(`i${i.id}`)) {
      for (const casa of i.portos) if (livre(casa)) out.push({ casa, nota: valorAtaque(v, n, { ilha: i.id }, eu.nivel, missao, casa), acao: { tipo: 'atacar', navio: n.id, alvo: { ilha: i.id } } });
    }
    if (i.tipo === 'mercante' && totalCartas(eu.mao) >= 6) {
      for (const casa of i.portos) if (livre(casa) && casa !== n.casa) out.push({ casa, nota: 0.55 });
    }
  }
  for (const o of v.navios) {
    if (aliados(v, o.dono, eu.id) || emTratado(v, o.dono) || n.atacou.includes(`n${o.id}`)) continue;
    for (const casa of vizinhas(v, o.casa)) {
      if (v.casas[casa] < 0 && livre(casa)) out.push({ casa, nota: valorAtaque(v, n, { navio: o.id }, eu.nivel, missao, casa), acao: { tipo: 'atacar', navio: n.id, alvo: { navio: o.id } } });
    }
  }
  v.xs.forEach((x, k) => {
    const nota = (n.vidas === 1 ? 0.3 : 0.55) + (missao === 'cacador' ? 0.5 : 0);
    const casas = v.casas[x] < 0 ? [x] : vizinhas(v, x).filter((c) => v.casas[c] < 0);
    for (const casa of casas) if (livre(casa)) out.push({ casa, nota, acao: { tipo: 'cavar', navio: n.id, x: k } });
  });
  return out.filter((t) => t.nota > 0.05 && (!vigia || t.casa === n.casa));
}

function agir(v, eu) {
  let escolha;
  for (const n of naviosDe(v, eu.id)) {
    const mov = movimentosDe(v, n);
    const mapa = alcance(v, n.casa, { cartas: cartasDeTravessia(eu) });
    for (const t of tarefas(v, eu, n)) {
      const a = mapa.get(t.casa);
      if (!a) continue;
      if (a.dist === 0) {
        const pode = t.acao.tipo === 'cavar' ? tesourosDe(v, n).includes(t.acao.x)
          : alvosDe(v, n).some((x) => x.navio === t.acao.alvo.navio && x.ilha === t.acao.alvo.ilha);
        if (!pode) continue;
      } else if (!mov) continue;
      const turnos = Math.ceil(Math.max(0, a.dist - mov) / 3.5);
      // Variação fixa por rodada: o Grumete escolhe pior, sem ficar indo e voltando.
      const ruido = eu.nivel === 1 ? ((t.casa * 7 + v.rodada * 13) % 10) / 5 : 0;
      const nota = (t.nota + ruido) / (1 + turnos) - a.dist * 0.012;
      if (!escolha || nota > escolha.nota) escolha = { ...t, nota, n, mov, a, mapa };
    }
  }
  if (!escolha) return null;
  if (escolha.a.dist === 0) return escolha.acao;
  return { tipo: 'mover', navio: escolha.n.id, caminho: caminho(escolha.mapa, escolha.casa).slice(0, escolha.mov) };
}

function falta(v, eu, item) {
  return RECURSOS.filter((r) => (eu.mao[r] || 0) < (custosDe(v)[item][r] || 0));
}
function sobra(v, eu, item) {
  return Object.fromEntries(RECURSOS.map((r) => [r, Math.max(0, eu.mao[r] - (custosDe(v)[item][r] || 0))]));
}

function negociar(v, eu) {
  const item = objetivo(v, eu);
  const quer = falta(v, eu, item);
  const extra = sobra(v, eu, item);
  if (!quer.length && missaoDe(eu) === 'feirante' && podeBanco(v, eu.id) && totalCartas(eu.mao) >= 5) {
    const pouco = RECURSOS.filter((r) => v.banco[r] > 0).sort((a, b) => eu.mao[a] - eu.mao[b])[0];
    const da = maisAbundantes(eu.mao, 2);
    if (pouco && !da[pouco]) return { tipo: 'banco', da, quer: pouco };
  }
  if (!quer.length) return null;
  if (podeBanco(v, eu.id) && totalCartas(extra) >= 2 && v.banco[quer[0]] > 0) {
    return { tipo: 'banco', da: maisAbundantes(extra, 2), quer: quer[0] };
  }
  if (eu.nivel < 2 || v.turno.ofertas || quer.length > 1 || !totalCartas(extra)) return null;
  const par = v.jogadores.find((o) => o.id !== eu.id && cartasDe(o) > 1 && podeNegociar(v, eu.id, o.id)
    && !v.turno.trocasAliado.includes(o.id));
  if (!par) return null;
  return { tipo: 'propor', para: par.id, da: maisAbundantes(extra, Math.min(2, totalCartas(extra))), quer: { [quer[0]]: 1 } };
}

function responder(v, eu, rand) {
  const p = v.pendente;
  const r = (x) => ({ tipo: 'responder', ...x });
  if (p.tipo === 'auxilio') return r({ recurso: RECURSOS.find((x) => falta(v, eu, 'navio').includes(x) && v.banco[x]) || RECURSOS.find((x) => v.banco[x]) });
  if (p.tipo === 'roubar') return r({ rival: melhor(p.opcoes, (id) => cartasDe(jogador(v, id)) + pontosDoLado(v, id) / 2) });
  if (p.tipo === 'tiro') {
    return r({ navio: melhor(p.opcoes, (id) => { const n = v.navios.find((x) => x.id === id); return pontosDoLado(v, n.dono) - n.vidas * 3; }) });
  }
  if (p.tipo === 'doar') return r({ aceita: false });
  if (p.tipo === 'troca') {
    if (!RECURSOS.every((x) => eu.mao[x] >= p.quer[x])) return r({ aceita: false });
    if (p.ameaca) return r({ aceita: totalCartas(p.quer) - totalCartas(p.da) <= 2 && naviosDe(v, eu.id).some((n) => n.vidas === 1) });
    if (!aliados(v, p.de, eu.id) && perigoso(v, p.de, 1) && eu.nivel > 1) return r({ aceita: false });
    const item = objetivo(v, eu);
    const util = RECURSOS.reduce((t, x) => t + Math.min(p.da[x], Math.max(0, (custosDe(v)[item][x] || 0) - eu.mao[x])) * 0.5, 0);
    return r({ aceita: valor(p.da) + util >= valor(p.quer) * (eu.nivel === 3 ? 1.1 : 1) });
  }
  // Suborno
  if (p.etapa === 'resposta') return r({ aceita: totalCartas(p.da) >= (eu.nivel === 1 ? 1 : 2) });
  const meu = p.alvo.navio != null ? v.navios.find((n) => n.id === p.alvo.navio) : null;
  const atq = v.navios.find((n) => n.id === p.navio);
  const perigo = meu && meu.vidas > 1 ? 0 : chanceDe(v, atq, p.alvo);
  const oferta = Math.min(totalCartas(eu.mao), 2);
  if (eu.nivel > 1 && !p.vezes && perigo > 0.55 && oferta === 2 && rand() < 0.6) return r({ da: maisAbundantes(eu.mao, 2) });
  return r({ da: {} });
}

/** Próxima ação do jogador `id`. Sempre devolve uma ação válida. */
export function decidir(v, id, rand = Math.random) {
  const eu = jogador(v, id);
  if (v.pendente) return responder(v, eu, rand);
  if (v.fase === 'escolha') {
    const livres = v.ilhas.filter((i) => i.caveiras === 1 && !i.dono);
    const nota = (i) => {
      const m = alcance(v, i.portos[0], { max: 9 });
      return v.ilhas.filter((o) => o.id !== i.id && o.tipo !== 'normal' && !o.dono)
        .reduce((t, o) => t + (4 - o.caveiras) / (1 + Math.min(...o.portos.map((c) => m.get(c)?.dist ?? 30))), 0) + rand() * (4 - eu.nivel) * 0.2;
    };
    return { tipo: 'escolherIlha', ilha: melhor(livres, nota).id };
  }
  if (v.fase === 'naufrago') {
    if (!v.turno.tentou) return { tipo: 'tentarSorte' };
    if (podePagar(v, eu.mao, 'navio')) return { tipo: 'resgatar', como: 'custo' };
    if (eu.mao.ouro >= 5) return { tipo: 'resgatar', como: 'ouro' };
    if (eu.saque) return { tipo: 'resgatar', como: 'ponto' };
    const ilhas = ilhasDe(v, id).filter((i) => i.id !== v.coroa);
    if (ilhas.length > 1) return { tipo: 'resgatar', como: 'ilha', ilha: ilhas.reduce((a, b) => (b.caveiras < a.caveiras ? b : a)).id };
    return { tipo: 'passar' };
  }
  const compra = comprar(v, eu);
  if (compra) return compra;
  if (v.fase === 'antes') return { tipo: 'rolar' };
  if (distraida(v, eu)) return { tipo: 'passar' };
  return negociar(v, eu) || agir(v, eu) || { tipo: 'passar' };
}
