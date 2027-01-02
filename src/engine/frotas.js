/**
 * Navios das Coroas e Procurado. Criação nossa, desligada no jogo do manual.
 * Opções em `modos.js`: quantos navios de cada Coroa ficam no mar e se saquear dá recompensa pela cabeça.
 * Os navios andam sozinhos no começo de cada rodada, a partir da segunda. Entram em `s.navios` com `classe` e com um dono de COROAS,
 * que não é jogador: não tem vez, mão nem pontos.
 */
import { alcance, anotar, batalhar, caminho, distancia, interagem, naviosDe, vizinhas } from './engine.js';
import { COROAS, FROTAS, MAX_RECOMPENSA, modoVitoria } from './modos.js';
import { porChegada } from './vitoria.js';

export const ehCoroa = (id) => typeof id === 'string' && Object.hasOwn(COROAS, id);
/** Um "jogador" de mentira, sempre novo, para quem pergunta pelo dono de um navio da Coroa. */
export const comoJogador = (id) => ({
  id, nome: COROAS[id].nome, cor: id, avatar: 7, coroa: true, ia: true, saque: 0, mao: { madeira: 0, ferro: 0, rum: 0, ouro: 0 }, missoes: [], visual: { casco: COROAS[id].casco },
});

/** Quantos navios desta classe o mapa deve ter. O modo Galeão do tesouro sempre tem um galeão, mesmo com as frotas desligadas. */
export const quantos = (s, classe) => Math.max(s.regras?.frotas?.[classe] || 0, classe === 'galeao' && modoVitoria(s) === 'tesouro' ? 1 : 0);

/** Procurado: soma à recompensa de quem saqueou. */
export function saquear(s, j) {
  if (s.regras?.frotas?.procurado && !j.coroa) j.recompensa = Math.min(MAX_RECOMPENSA, (j.recompensa || 0) + 1);
}

/** Rodadas até outro navio aparecer no lugar do que saiu do mapa. */
const VOLTA = 2;
export const partiu = (s, classe) => { (s.volta ??= []).push({ classe, rodada: s.rodada + VOLTA }); };

/** Mar aberto na beira do mapa, fora de porto e sem navio. */
function beiras(s) {
  const portos = new Set(s.ilhas.flatMap((i) => i.portos));
  const cheia = Math.max(...s.casas.map((_, c) => vizinhas(s, c).length));
  return s.casas.flatMap((v, c) => (v < 0 && vizinhas(s, c).length < cheia && !portos.has(c) && !s.navios.some((n) => n.casa === c) ? [c] : []));
}

function chegar(s, classe, rand) {
  const f = FROTAS[classe];
  const casas = beiras(s).filter((c) => !s.navios.some((n) => distancia(s, n.casa, c) < 3));
  if (!casas.length) return false; // sem espaço: tenta de novo na rodada seguinte
  const casa = casas[Math.floor(rand() * casas.length)];
  const destino = classe === 'galeao' ? beiras(s).reduce((a, b) => (distancia(s, casa, b) > distancia(s, casa, a) ? b : a), casa) : null;
  const carga = classe === 'galeao' && modoVitoria(s) === 'tesouro' && !s.navios.some((n) => n.carga);
  s.navios.push({
    id: s.proximoNavio, dono: f.dono, classe, destino, casa, vidas: f.vidas, mastros: f.mastros, canhoes: f.canhoes, vento: 0, parado: false, atacou: [], ...(carga && { carga }),
  });
  s.proximoNavio += 1;
  anotar(s, 'frota', `${f.nome} à vista${carga ? ', com o tesouro a bordo' : ''}.`, { quem: f.dono, casa, classe });
  return true;
}

/** Anda até `passos` casas na direção de `alvo`, contornando ilhas e navios. */
function rumar(s, n, alvo, passos) {
  const mapa = alcance(s, n.casa);
  // O alvo pode estar ocupado ou cercado: vale a casa alcançável mais perto dele.
  let destino = n.casa;
  let perto = distancia(s, n.casa, alvo);
  for (const [c, { dist }] of mapa) {
    const d = distancia(s, c, alvo);
    if (d < perto || (d === perto && dist < mapa.get(destino).dist)) { destino = c; perto = d; }
  }
  const rota = caminho(mapa, destino).slice(0, passos);
  if (rota.length) n.casa = rota.at(-1);
}

/** Quem a patrulha persegue: com Procurado, a maior recompensa (ninguém, se todas são zero); sem ele, quem está na frente. */
export function cacado(s) {
  const procurado = s.regras?.frotas?.procurado;
  const lista = s.jogadores.filter((j) => naviosDe(s, j.id).length > 1 && (!procurado || j.recompensa > 0)).map((j) => j.id).sort(porChegada(s));
  return procurado ? lista.sort((a, b) => s.jogadores.find((j) => j.id === b).recompensa - s.jogadores.find((j) => j.id === a).recompensa)[0] : lista[0];
}

function patrulhar(s, n, rand) {
  const id = cacado(s);
  if (!id) return;
  const alvo = naviosDe(s, id).reduce((a, b) => (distancia(s, n.casa, b.casa) < distancia(s, n.casa, a.casa) ? b : a));
  rumar(s, n, alvo.casa, FROTAS.patrulha.passos);
  const vitima = naviosDe(s, id).filter((o) => interagem(s, n.casa, o.casa)).sort((a, b) => a.vidas - b.vidas)[0];
  if (vitima) { n.atacou = []; batalhar(s, n.id, { navio: vitima.id }, rand); }
}

/** A vez das Coroas: move cada navio e repõe quem falta. */
export function navegarFrotas(s, rand) {
  for (const { id } of s.navios.filter((n) => n.classe)) {
    const n = s.navios.find((x) => x.id === id);
    if (!n) continue;
    if (n.classe === 'patrulha') { patrulhar(s, n, rand); continue; }
    rumar(s, n, n.destino, FROTAS[n.classe].passos);
    if (distancia(s, n.casa, n.destino) <= 1) {
      s.navios = s.navios.filter((x) => x.id !== n.id);
      partiu(s, n.classe);
      anotar(s, 'frota', 'O galeão espanhol chegou ao destino e sumiu no horizonte.', { quem: n.dono, casa: n.casa, classe: n.classe, saiu: true });
    }
  }
  for (const classe of Object.keys(FROTAS)) {
    const esperando = (s.volta || []).filter((v) => v.classe === classe && v.rodada > s.rodada).length;
    // Carga a bordo de um pirata: o próximo galeão do tesouro só vem depois que ela for entregue ou perdida.
    const levada = classe === 'galeao' && modoVitoria(s) === 'tesouro' && s.navios.some((n) => n.carga && !n.classe) ? 1 : 0;
    for (let k = s.navios.filter((n) => n.classe === classe).length + esperando + levada; k < quantos(s, classe); k += 1) if (!chegar(s, classe, rand)) break;
  }
  if (s.volta) s.volta = s.volta.filter((v) => v.rodada > s.rodada);
}
