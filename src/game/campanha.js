/** Campanha contra a IA: oito capítulos que apresentam as variedades, uma de cada vez. O progresso fica no aparelho. */
import { CORES } from '../engine/data.js';

const ia = (nome, nivel, capitao) => ({ nome, nivel, capitao });

/** `rivais` na ordem da mesa. Em equipes (2x2) os lugares se alternam: você, rival, aliado, rival. */
export const CAPITULOS = [
  {
    titulo: 'Primeira maré', mapa: 'classico', meta: 7, rivais: [ia('Bento Sem-Dente', 1)],
    historia: 'Você herdou um navio remendado e uma ilha pequena. Bento Sem-Dente jura que a baía inteira é dele.',
  },
  {
    titulo: 'Mil ilhotas', mapa: 'arquipelago', meta: 8, rivais: [ia('Zefa Navalha', 1), ia('Tonho Maresia', 2)],
    historia: 'Ao sul, o mar é um colar de ilhotas. Quem fincar bandeira mais depressa fica com as melhores.',
  },
  {
    titulo: 'Batismo de capitão', mapa: 'classico', meta: 9, capitaes: true, rivais: [ia('Rosa Pólvora', 2, 'artilheira'), ia('Gaspar Torto', 2, 'mercador')],
    historia: 'Seu nome já corre pelas tavernas. Escolha que tipo de capitão você é, porque os rivais já escolheram.',
  },
  {
    titulo: 'Mar de Gelo', mapa: 'gelo', meta: 9, capitaes: true, eventos: true, rivais: [ia('Nuno Vento-Largo', 2, 'navegador'), ia('Mestre Cavilha', 2, 'carpinteiro')],
    historia: 'A rota do norte rende o dobro, mas o gelo prende os cascos e o tempo muda a cada rodada.',
  },
  {
    titulo: 'Ordens seladas', mapa: 'nevoa', meta: 9, capitaes: true, missoes: true, rivais: [ia('Catarina Gancho', 3, 'abordadora')],
    historia: 'Uma carta lacrada, uma missão secreta e névoa fechada. Catarina Gancho também recebeu a dela.',
  },
  {
    titulo: 'Boca do Vulcão', mapa: 'vulcao', meta: 10, capitaes: true, eventos: true, missoes: true,
    rivais: [ia('Dona Muralha', 2, 'guardia'), ia('Iara Trovão', 3, 'artilheira'), ia('Velho Jonas', 2, 'tempestade')],
    historia: 'A ilha que vale por duas fica no meio do mapa e acorda quando menos se espera.',
  },
  {
    titulo: 'Aliança de ocasião', mapa: 'arquipelago', modo: '2x2', meta: 16, capitaes: true, eventos: true, missoes: true,
    rivais: [ia('Iara Trovão', 3, 'artilheira'), ia('Baltazar Pechincha', 2, 'mercador'), ia('Catarina Gancho', 3, 'abordadora')],
    historia: 'Sozinho você não passa pela frota das duas. Baltazar Pechincha oferece aliança, e cobra por ela.',
  },
  {
    titulo: 'A lenda dos sete mares', mapa: 'nevoa', meta: 10, capitaes: true, eventos: true, missoes: true,
    rivais: [ia('Dandara Pá-de-Ouro', 3, 'cacadora'), ia('Velho Jonas', 3, 'tempestade'), ia('Dona Muralha', 3, 'guardia')],
    historia: 'Três lendas vivas, névoa por todo lado e um só trono. Quem somar 10 pontos vira história.',
  },
];

const CHAVE = 'mare:campanha:v1';
let naMemoria = 0;
/** Quantos capítulos a pessoa já venceu. O capítulo de índice igual a esse número é o próximo. */
export const capitulosVencidos = () => { try { return Math.max(naMemoria, Number(localStorage.getItem(CHAVE)) || 0); } catch { return naMemoria; } };
export function concluir(k) {
  naMemoria = Math.max(capitulosVencidos(), k + 1);
  try { localStorage.setItem(CHAVE, String(naMemoria)); } catch { /* sem armazenamento: vale só nesta visita */ }
}

/** Configuração de `novaPartida` para o capítulo `k`. Quem joga é sempre `j0`. */
export function configDe(k, { nome = 'Você', avatar = 0, capitao } = {}) {
  const c = CAPITULOS[k];
  const lugares = [{ nome, avatar, capitao: capitao || undefined }, ...c.rivais.map((r, i) => ({ ...r, avatar: (avatar + i + 1) % 16, ia: true }))];
  return {
    modo: c.modo || 'livre', meta: c.meta, mapa: c.mapa, capitaes: c.capitaes, eventos: c.eventos, missoes: c.missoes,
    jogadores: lugares.map((l, i) => ({ id: `j${i}`, cor: CORES[i].id, ia: false, ...l })),
  };
}
