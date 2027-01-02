/**
 * Ilhas com recurso próprio e regiões parecidas com continentes. Criação nossa, desligada no jogo do manual.
 * Opções em `modos.js`. Com `ilhas` ou `regioes`, cada ilha de recursos ganha `recurso`; só `regioes` cria `s.regioes`.
 */
import { RECURSOS } from './data.js';
import { distancia } from './engine.js';

const NOMES = ['Costa dos Naufrágios', 'Mar das Sentinelas', 'Golfo do Contrabando', 'Águas do Vigário', 'Baía das Fogueiras', 'Canal dos Corvos', 'Rota do Sal', 'Enseada dos Exilados'];

const sortear = (lista, rand) => lista.map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

/** Dá um recurso a cada ilha e, no modo `regioes`, junta as vizinhas em regiões de tamanho parecido. */
export function dividirMapa(s, rand) {
  const modo = s.regras?.regioes?.modo ?? 'nao';
  if (modo === 'nao') return;
  const ilhas = s.ilhas.filter((i) => i.tipo === 'recurso');
  const ordem = sortear(RECURSOS, rand);
  if (modo === 'ilhas') { sortear(ilhas, rand).forEach((i, k) => { i.recurso = ordem[k % 4]; }); return; }
  // Uma região para cada 3 ilhas, e pelo menos 4 para haver os quatro recursos (com menos de 8 ilhas, metade delas).
  const quantas = Math.min(NOMES.length, Math.max(1, Math.min(4, Math.floor(ilhas.length / 2)), Math.round(ilhas.length / 3)));
  const longe = (a, b) => distancia(s, a.casas[0], b.casas[0]);
  const isolada = (i, sementes) => Math.min(...sementes.map((x) => longe(x, i)));
  const sementes = [ilhas[Math.floor(rand() * ilhas.length)]];
  while (sementes.length < quantas) {
    sementes.push(ilhas.filter((i) => !sementes.includes(i)).reduce((a, b) => (isolada(b, sementes) > isolada(a, sementes) ? b : a)));
  }
  // Cada ilha vai para a semente mais perto que ainda tem vaga.
  const vagas = Math.ceil(ilhas.length / quantas);
  const grupos = sementes.map((x) => [x]);
  const pares = ilhas.filter((i) => !sementes.includes(i)).flatMap((i) => sementes.map((x, k) => [longe(i, x), k, i])).sort((a, b) => a[0] - b[0]);
  for (const [, k, i] of pares) if (grupos[k].length < vagas && !grupos.some((g) => g.includes(i))) grupos[k].push(i);
  const nomes = sortear(NOMES, rand);
  s.regioes = grupos.map((g, id) => {
    const recurso = ordem[id % 4];
    for (const i of g) { i.recurso = recurso; i.regiao = id; }
    return { id, nome: nomes[id], recurso, ilhas: g.map((i) => i.id) };
  });
}
