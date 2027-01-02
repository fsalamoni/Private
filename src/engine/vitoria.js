/** Como se vence cada modo: a conta de quanto falta e as frases do objetivo. Textos e limites ficam em `modos.js`. */
import { aliados, ilhasDe, jogador, pontosDoLado } from './engine.js';
import { modoVitoria, VITORIAS } from './modos.js';

/** Modos em que ficar sem navio e sem ilha tira a pessoa da partida. */
export const temEliminacao = (s) => ['dominacao', 'eliminacao'].includes(modoVitoria(s));
/** Última rodada da partida, ou null quando ela só acaba por pontos ou pelo relógio. */
export const limiteDe = (s) => (modoVitoria(s) === 'pontos' ? null : s.regras.vitoria.limite);

const doLado = (s, dono, id) => Boolean(dono) && aliados(s, dono, id);
export const regiaoDoLado = (s, r, id) => r.ilhas.every((i) => doLado(s, s.ilhas[i].dono, id));

/** Quanto o lado deste jogador já fez do objetivo: { feito, de }. Vence quem chega a `de`. */
export function progresso(s, id) {
  const v = s.regras?.vitoria;
  const lado = s.jogadores.filter((j) => aliados(s, j.id, id));
  const minhas = lado.reduce((t, j) => t + ilhasDe(s, j.id).length, 0);
  const todas = s.ilhas.filter((i) => i.tipo === 'recurso').length;
  switch (modoVitoria(s)) {
    case 'ilhas': return { feito: minhas, de: Math.min(v.ilhas, todas) };
    case 'dominacao': return { feito: minhas, de: Math.ceil((todas * v.parte) / 100) };
    case 'coroa': return { feito: s.posse && aliados(s, s.posse.quem, id) ? Math.min(s.posse.rodadas, v.rodadas) : 0, de: v.rodadas };
    case 'regioes': return { feito: s.regioes.filter((r) => regiaoDoLado(s, r, id)).length, de: Math.min(v.regioes, s.regioes.length) };
    case 'tesouro': return { feito: lado.reduce((t, j) => t + (j.cargas || 0), 0), de: v.cargas };
    case 'eliminacao': {
      const rivais = s.jogadores.filter((j) => !aliados(s, j.id, id));
      return { feito: jogador(s, id).fora ? 0 : rivais.filter((j) => j.fora).length, de: rivais.length };
    }
    default: return { feito: pontosDoLado(s, id), de: s.meta };
  }
}

const conta = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;
const faltam = (k, um, varios) => `${k === 1 ? 'Falta' : 'Faltam'} ${conta(k, um, varios)}.`;

/** O objetivo desta partida em uma frase. */
export function objetivoDe(s) {
  const { de } = progresso(s, s.jogadores[0].id);
  return {
    pontos: `Chegue a ${conta(de, 'ponto', 'pontos')}.`,
    ilhas: `Tenha ${conta(de, 'ilha', 'ilhas')} ao mesmo tempo.`,
    dominacao: `Domine ${conta(de, 'ilha', 'ilhas')}${s.regras?.vitoria?.parte === 100 ? ', o mapa inteiro' : ''}.`,
    coroa: `Conquiste ${s.ilhas[s.coroa]?.nome} e segure por ${conta(de, 'rodada', 'rodadas')}.`,
    regioes: `Domine ${conta(de, 'região inteira', 'regiões inteiras')}.`,
    tesouro: `Tome a carga do galeão espanhol e leve ${conta(de, 'carga', 'cargas')} a um porto seu.`,
    eliminacao: 'Seja o último no mar: tire todos os navios e ilhas dos rivais.',
  }[modoVitoria(s)];
}

/** O que falta para este jogador, em uma frase curta. */
export function faltaPara(s, id) {
  const { feito, de } = progresso(s, id);
  const k = Math.max(0, de - feito);
  const ilha = s.ilhas[s.coroa];
  const carga = s.navios.find((n) => n.carga);
  switch (modoVitoria(s)) {
    case 'pontos': return faltam(k, 'ponto', 'pontos');
    case 'eliminacao': return k === 1 ? 'Resta 1 rival.' : `Restam ${k} rivais.`;
    case 'coroa':
      if (!ilha.dono) return `${ilha.nome} ainda não tem dono.`;
      return doLado(s, ilha.dono, id) ? `Segure por mais ${conta(k, 'rodada', 'rodadas')}.` : `${ilha.nome} está com ${jogador(s, ilha.dono).nome}.`;
    case 'regioes': { // a região mais perto de ficar completa
      const sobra = (r) => r.ilhas.filter((i) => !doLado(s, s.ilhas[i].dono, id)).length;
      const perto = s.regioes.filter((r) => sobra(r)).sort((a, b) => sobra(a) - sobra(b) || b.ilhas.length - a.ilhas.length)[0];
      return `${faltam(k, 'região', 'regiões')}${perto ? ` ${perto.nome}: ${sobra(perto) === 1 ? 'falta' : 'faltam'} ${conta(sobra(perto), 'ilha', 'ilhas')}.` : ''}`;
    }
    case 'tesouro':
      if (!carga) return `${faltam(k, 'carga', 'cargas')} Nenhum galeão à vista.`;
      if (carga.classe) return `${faltam(k, 'carga', 'cargas')} O galeão está no mar.`;
      return doLado(s, carga.dono, id) ? 'A carga está a bordo: leve-a a um porto seu.' : `A carga está com ${jogador(s, carga.dono).nome}.`;
    default: return faltam(k, 'ilha', 'ilhas');
  }
}

/** Ordem de chegada sem objetivo cumprido: quem ainda joga, objetivo, pontos, Cartas de Ponto de Saque e navios. */
const chegada = (s, id) => {
  const j = jogador(s, id);
  return [j.fora ? 0 : 1, progresso(s, id).feito, pontosDoLado(s, id), j.saque, s.navios.filter((n) => n.dono === id).length];
};
export const porChegada = (s) => (a, b) => {
  const [x, y] = [chegada(s, a), chegada(s, b)];
  const k = x.findIndex((v, i) => v !== y[i]);
  return k < 0 ? 0 : y[k] - x[k];
};

/** Quem ficou em cada lugar, do vencedor ao último. Nos pontos, a ordem é a de sempre. */
export function podioDe(s) {
  const venceu = (x) => (s.fim.vencedores.includes(x.id) ? 1 : 0);
  const chegou = porChegada(s);
  return [...s.fim.placar].sort((a, b) => venceu(b) - venceu(a) || (modoVitoria(s) === 'pontos' ? b.pontos - a.pontos : chegou(a.id, b.id)));
}
/** "2 ilhas", "1 rodada": a unidade do objetivo desta partida. */
export const naUnidade = (s, n) => conta(n, ...VITORIAS[modoVitoria(s)].unidade);
