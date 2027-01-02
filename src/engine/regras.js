/**
 * Regras que o admin pode trocar: grade do mapa, dados da batalha, empate, preços e limites.
 * Sem `regras` no estado, vale o manual, então partida salva antes disto continua igual.
 * A partida guarda a cópia com que começou: mudar no painel só afeta as próximas.
 */
import { CUSTOS, LIMITES, RECURSOS } from './data.js';
import { FROTAS_PADRAO, lerFrotas, lerRegioes, lerVitoria, mudancasDosModos, REGIOES_PADRAO, VITORIA_PADRAO } from './modos.js';

/** Cada opção, com o nome e a explicação que aparecem no painel e na Ajuda. A primeira é sempre a do manual. */
export const OPCOES = {
  grade: {
    quadrada: ['Quadrados', 'Casas de 4 lados, como no manual.'],
    hexagonal: ['Hexágonos', 'Casas de 6 lados. O navio anda e ataca em 6 direções, e a Tempestade cobre 7 casas em vez de 9.'],
  },
  dados: {
    bonus: ['1 dado mais bônus', 'Cada lado rola 1 dado e soma 1 por canhão ou caveira, como no manual.'],
    soma: ['1 dado do navio e 1 por canhão', 'O navio já nasce com 1 dado e cada canhão dá mais 1. A ilha rola 1 dado por caveira. Vale o maior dado de cada lado.'],
    porCanhao: ['1 dado por canhão', 'Navio com 0 ou 1 canhão rola 1 dado, com 2 rola 2 e com 3 rola 3. A ilha rola 1 por caveira. Vale o maior dado de cada lado. O primeiro canhão não muda nada.'],
  },
  empate: {
    ataque: ['Do ataque', 'Empate é de quem ataca, como no manual.'],
    defesa: ['Da defesa', 'Empate é de quem defende, como no War.'],
    vento: ['De quem tem o vento', 'O dado de navegação também aponta o vento. Quem ataca a favor dele leva o empate. Fora isso, o empate é da defesa.'],
  },
};
/** Menor e maior valor aceitos para cada limite. */
export const FAIXAS = { navios: [1, 6], mastros: [0, 4], canhoes: [0, 4], vidas: [1, 6] };
export const PRECO_MAXIMO = 9;
/** As peças com preço ajustável. Enterrar ouro segue sempre o manual. */
export const PECAS = ['navio', 'canhao', 'mastro', 'vida'];

const erro = (m) => { throw new Error(m); };
export const MANUAL = {
  grade: 'quadrada', dados: 'bonus', empate: 'ataque',
  custos: Object.fromEntries(PECAS.map((p) => [p, Object.fromEntries(RECURSOS.map((r) => [r, CUSTOS[p][r] || 0]))])),
  limites: { ...LIMITES },
  vitoria: VITORIA_PADRAO, regioes: REGIOES_PADRAO, frotas: FROTAS_PADRAO,
};

/** Confere o que veio do painel ou da rede e devolve as regras completas, em objeto novo. O que falta vale como no manual. */
export function lerRegras(r) {
  const x = r ?? {};
  if (typeof x !== 'object' || Array.isArray(x)) erro('Regras inválidas.');
  const out = {};
  for (const k of Object.keys(OPCOES)) {
    out[k] = x[k] ?? MANUAL[k];
    if (typeof out[k] !== 'string' || !Object.hasOwn(OPCOES[k], out[k])) erro('Regra desconhecida.');
  }
  out.custos = {};
  for (const p of PECAS) {
    out.custos[p] = {};
    for (const c of RECURSOS) {
      const n = x.custos?.[p] ? x.custos[p][c] ?? 0 : MANUAL.custos[p][c];
      if (!Number.isInteger(n) || n < 0 || n > PRECO_MAXIMO) erro(`Cada recurso do preço vai de 0 a ${PRECO_MAXIMO}.`);
      out.custos[p][c] = n;
    }
    if (!RECURSOS.some((c) => out.custos[p][c])) erro('Toda peça precisa custar pelo menos 1 carta.');
  }
  out.limites = {};
  for (const [k, [de, ate]] of Object.entries(FAIXAS)) {
    const n = x.limites?.[k] ?? MANUAL.limites[k];
    if (!Number.isInteger(n) || n < de || n > ate) erro(`O limite de ${k === 'canhoes' ? 'canhões' : k} vai de ${de} a ${ate}.`);
    out.limites[k] = n;
  }
  out.vitoria = lerVitoria(x.vitoria);
  out.regioes = lerRegioes(x.regioes);
  out.frotas = lerFrotas(x.frotas);
  if (out.vitoria.modo === 'regioes') out.regioes.modo = 'regioes'; // esse objetivo só existe com o mapa dividido
  return out;
}

/** As regras são as do manual, sem nenhuma troca? `lerRegras` devolve as chaves sempre na mesma ordem. */
export const ehManual = (r) => JSON.stringify(lerRegras(r)) === JSON.stringify(lerRegras());

const NOME_RECURSO = { madeira: 'Madeira', ferro: 'Ferro', rum: 'Rum', ouro: 'Ouro' };
export const NOME_PECA = { navio: 'Navio', canhao: 'Canhão', mastro: 'Mastro', vida: 'Vida' };
export const textoCusto = (c) => RECURSOS.filter((r) => c[r]).map((r) => `${c[r]} ${NOME_RECURSO[r]}`).join(', ');
/** O que estas regras mudam em relação ao manual, uma frase por mudança. Lista vazia = manual. */
export function mudancas(regras) {
  const r = lerRegras(regras);
  return [
    r.grade !== MANUAL.grade && `Mapa de ${OPCOES.grade[r.grade][0].toLowerCase()}`,
    r.dados !== MANUAL.dados && `Batalha: ${OPCOES.dados[r.dados][0]}`,
    r.empate !== MANUAL.empate && `Empate ${OPCOES.empate[r.empate][0].toLowerCase()}`,
    ...PECAS.map((p) => textoCusto(r.custos[p]) !== textoCusto(MANUAL.custos[p]) && `${NOME_PECA[p]} custa ${textoCusto(r.custos[p])}`),
    ...[['navios', 'navio', 'navios', 'frota'], ['canhoes', 'canhão', 'canhões', 'navio'], ['mastros', 'mastro', 'mastros', 'navio'], ['vidas', 'vida', 'vidas', 'navio']]
      .map(([k, um, varios, por]) => r.limites[k] !== MANUAL.limites[k] && `Até ${r.limites[k]} ${r.limites[k] === 1 ? um : varios} por ${por}`),
    ...mudancasDosModos(r),
  ].filter(Boolean);
}

export const custosDe = (s) => (s?.regras ? { ...s.regras.custos, enterrar: CUSTOS.enterrar } : CUSTOS);
export const limitesDe = (s) => s?.regras?.limites || LIMITES;
/** A batalha rola vários dados e vale o maior? Senão é 1 dado mais o bônus. */
export const porDados = (s) => Boolean(s?.regras) && s.regras.dados !== 'bonus';

/** Poderes e eventos escritos em "+1" viram dados quando a batalha é por dados. */
const EM_DADOS = {
  artilheira: 'Rola 1 dado a mais ao atacar navios.',
  guardia: 'As ilhas dela rolam 1 dado a mais na defesa.',
  polvora: 'Nesta rodada, os canhões não dão dados em nenhuma batalha.',
};
/** O que um canhão e uma caveira fazem nesta regra, para completar "O canhão ...". */
export const efeitoCanhao = (s) => (!porDados(s) ? 'soma 1 ao dado deste navio no ataque e na defesa'
  : s.regras.dados === 'soma' ? 'dá mais 1 dado a este navio no ataque e na defesa'
    : 'faz este navio rolar 1 dado por canhão no ataque e na defesa. O primeiro não muda nada, porque todo navio já rola 1');
export const efeitoCaveira = (s) => (porDados(s) ? 'rola 1 dado na defesa da ilha' : 'soma 1 ao dado da ilha');
/** De quem é o empate, em uma frase. */
export const fraseEmpate = (s) => ({
  defesa: 'Empate é da defesa.', vento: 'Empate é de quem ataca a favor do vento. Contra ele ou de lado, é da defesa.',
})[s?.regras?.empate] || 'Empate é do atacante.';
/** Texto de um capitão ou evento na regra desta partida. */
export const textoNaRegra = (s, id, texto) => (porDados(s) && EM_DADOS[id]) || texto;

/**
 * Chance (0 a 1) de o atacante vencer. Sem opções é a do manual: 1 dado mais bônus, empate do ataque.
 * Com `dados`, `a` e `d` são quantos dados cada lado rola, e vale o maior de cada um.
 */
export function chance(a, d, { dados = false, empate = true } = {}) {
  let v = 0;
  for (let x = 1; x <= 6; x += 1) {
    for (let y = 1; y <= 6; y += 1) {
      const dif = dados ? x - y : x + a - y - d;
      // de quantos jeitos o maior de n dados é k: kⁿ − (k−1)ⁿ. Conta inteira, para não sobrar resto de arredondamento.
      if (dif > 0 || (dif === 0 && empate)) v += dados ? (x ** a - (x - 1) ** a) * (y ** d - (y - 1) ** d) : 1;
    }
  }
  return v / (dados ? 6 ** (a + d) : 36);
}
/** Chance que o ataque tinha em uma batalha do diário. Batalha antiga não traz `rolagem` nem `empate`. */
export const chanceDaBatalha = (d) => {
  const empate = d.empate !== 'defesa';
  return d.rolagem ? chance(d.rolagem[0].length, d.rolagem[1].length, { dados: true, empate }) : chance(d.ataque[1], d.defesa[1], { empate });
};
