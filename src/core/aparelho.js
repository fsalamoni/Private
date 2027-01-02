/** O que o jogo lembra neste aparelho, com ou sem conta: feitos contra a IA, mapas, visual escolhido e tutorial. */
import { pontos } from '../engine/engine.js';
import { conquistasDe, feitosDaPartida, somarFeitos, visualValido } from '../engine/premios.js';

const memoria = {}; // sem localStorage (janela anônima), vale até fechar a página
export const lembrado = (k) => { try { return JSON.parse(localStorage.getItem(`mare:${k}`)) ?? memoria[k]; } catch { return memoria[k]; } };
export const lembrar = (k, v) => { memoria[k] = v; try { localStorage.setItem(`mare:${k}`, JSON.stringify(v)); } catch { /* segue só na memória */ } };

const ouvintes = new Set();
/** Avisa quando a pessoa avança em algo que acompanha a conta (veja guardado.js). */
export const aoMudar = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };
export const mudou = () => ouvintes.forEach((f) => f());

const sorteio = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const novoAparelho = () => { const id = sorteio(); lembrar('aparelho', id); return id; };
const esteAparelho = () => lembrado('aparelho') || novoAparelho();

/** Feitos contra a IA, somando todos os aparelhos da conta. Cada um tem a sua conta para a soma nunca repetir partida. */
export const feitosLocais = () => {
  const antigos = lembrado('feitos'); // formato de antes da conta
  if (antigos) { lembrar('feitosPor', { ...lembrado('feitosPor'), [esteAparelho()]: antigos }); lembrar('feitos', null); }
  return Object.values(lembrado('feitosPor') || {}).reduce(somarFeitos, {});
};

/** Mapas desenhados, com os apagados: sem essa marca, o mapa apagado aqui voltaria de outro aparelho. */
export function todosOsMapas() {
  const lista = lembrado('mapas:v1') || [];
  if (lista.every((m) => m.id)) return lista;
  const com = lista.map((m, i) => (m.id ? m : { ...m, id: sorteio(), em: 1, criado: i }));
  lembrar('mapas:v1', com);
  return com;
}
export const meusMapas = () => todosOsMapas().filter((m) => !m.apagado);
/** Recebe a lista como a tela a mostra; o que sumiu dela foi apagado. */
export function guardarMapas(lista) {
  const antes = todosOsMapas();
  const em = Date.now();
  const novos = lista.map((m) => {
    const velho = antes.find((x) => x.id === m.id);
    if (!velho) return { ...m, id: sorteio(), em, criado: em };
    return velho.nome === m.nome && velho.clima === m.clima && velho.linhas.join() === m.linhas.join() ? velho : { ...m, criado: velho.criado, em };
  });
  const fora = antes.filter((x) => !novos.some((m) => m.id === x.id)).map((x) => (x.apagado ? x : { id: x.id, apagado: true, criado: x.criado, em }));
  lembrar('mapas:v1', [...novos, ...fora]);
  mudou();
}
export const visualLocal = () => visualValido(lembrado('visual'), feitosLocais());
export const rostoLocal = () => lembrado('rosto') || 0;
/** Capitão, navio e dado que valem neste aparelho, com ou sem conta. */
export const guardarVisual = ({ avatar, visual }) => { lembrar('rosto', avatar); lembrar('visual', visual); };

/** As últimas 50 partidas contra a IA, da mais nova para a mais velha. */
export const diarioLocal = () => lembrado('diario') || [];
const paraODiario = (s, eu) => ({
  id: sorteio(), em: Date.now(), venceu: s.fim.vencedores.includes(eu), mapa: s.mapa || 'classico', modo: s.modo, rodada: s.rodada, capitulo: lembrado('capitulo') ?? null,
  mesa: s.jogadores.map((j) => ({ nome: j.nome, avatar: j.avatar || 0, cor: j.cor, pontos: pontos(s, j.id), eu: j.id === eu })),
});

/** Soma a partida que acabou e devolve as conquistas novas. Só vale com uma pessoa contra a IA. */
export function registrarPartida(s) {
  const gente = s.jogadores.filter((j) => !j.ia);
  if (gente.length !== 1) return [];
  const antes = feitosLocais();
  const feita = paraODiario(s, gente[0].id);
  // as somas por mapa andam junto com os feitos: crescem por aparelho e nunca se repetem
  const partida = { ...feitosDaPartida(s, gente[0].id), [`em_${feita.mapa}`]: 1, [`venceu_${feita.mapa}`]: Number(feita.venceu) };
  lembrar('diario', [feita, ...diarioLocal()].slice(0, 50));
  const depois = somarFeitos(antes, partida);
  const por = lembrado('feitosPor') || {};
  const eu = esteAparelho();
  lembrar('feitosPor', { ...por, [eu]: somarFeitos(por[eu], partida) });
  mudou();
  const tinha = conquistasDe(antes);
  return conquistasDe(depois).filter((c) => !tinha.includes(c));
}
