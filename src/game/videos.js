import { naTempestade } from '../engine/engine.js';
import { cascoDe, NAVIOS } from './navios.js';

// No site os vídeos saem de /videos; a demonstração diz em VIDEOS a pasta ao lado dela, para só baixar o clipe que for passar.
export const fonte = (nome, ext) => `${globalThis.VIDEOS ?? '/videos/'}${nome}.${ext}`;

/**
 * Qual vídeo de public/videos cabe em cada acontecimento do diário.
 * Devolve os candidatos do mais marcante para o menos: a mesa passa o primeiro que ainda não
 * passou nesta partida. Vitória e derrota vêm sozinhas, porque passam sempre.
 * Canhões, avaria, naufrágio, Kraken e estaleiro têm um vídeo por navio (canhoes_03_brigue): o de quem atira, o do atingido, o do que afundou, o atacado e o novo.
 */
export const TITULO = {
  vitoria: 'Vitória!', derrota: 'Fim de partida', naufragio: 'Navio a pique!', conquista: 'Ilha conquistada!', abordagem: 'Abordagem!',
  avaria: 'Navio avariado!', tesouro: 'Tesouro!', canhoes: 'Fogo!', tempestade: 'A tempestade mudou de lugar',
  kraken: 'O Kraken atacou!', erupcao: 'O vulcão acordou!', tratado: 'Tratado assinado!', suborno: 'Suborno aceito', missao: 'Missão cumprida!',
  estaleiro: 'Navio ao mar!', roubo: 'Ladrão!', enterro: 'Ouro enterrado',
  ventos: 'Ventos a favor', calmaria: 'Calmaria', polvora: 'Pólvora molhada', patrulha: 'Patrulha da Coroa', feira: 'Feira no porto', generosa: 'Maré generosa', mares: 'Os X mudaram de lugar', // eventos da rodada
  abertura: 'Maré de Saque', // não vem do diário: é para a tela de abertura
};
const EVENTOS = ['ventos', 'calmaria', 'polvora', 'patrulha', 'feira', 'generosa', 'mares'];
const FORTES = ['naufragio', 'kraken', 'conquista', 'abordagem', 'avaria', 'erupcao', 'missao', 'tesouro', 'canhoes'];
const ORDEM = [...FORTES, 'estaleiro', 'roubo', 'enterro', 'suborno', 'tratado', ...EVENTOS, 'tempestade'];
/** Com a cena 3D ligada a ação acontece primeiro no mapa: o vídeo espera estes milissegundos. */
export const DEPOIS_DA_CENA = {
  canhoes: 3700, avaria: 3700, naufragio: 3700, conquista: 3700, tesouro: 4600, kraken: 3500, erupcao: 3500, enterro: 3500,
  missao: 5200, // pode vir junto de uma abordagem, que é a cena mais longa
  estaleiro: 2400, roubo: 2400, suborno: 2400, tratado: 2400, ventos: 2400, generosa: 2400, mares: 2400, tempestade: 2400,
};
const RESPIRO = 20000; // entre o fim de um vídeo e o começo de outro

/**
 * Dos candidatos, o que passa agora. Cada um passa uma vez por partida, nunca dois seguidos; os mais leves
 * (tratado, evento, navio novo) só passam em rodada que ainda não teve vídeo. `ultimo` é { rodada, fim } do vídeo anterior.
 */
export const escolher = (nomes, passou, ultimo, rodada, agora) => (agora - ultimo.fim < RESPIRO ? undefined
  : nomes.find((v) => !passou.has(v) && (FORTES.includes(v.split('_')[0]) || rodada !== ultimo.rodada)));

/** Título pela situação, com ou sem o navio no nome. */
export const tituloDe = (nome) => TITULO[nome.split('_')[0]];

/** A Tempestade parou em cima de um navio ou do porto de uma ilha de `eu`. Longe dele, o relâmpago no mapa já conta. */
const pegou = (s, eu) => !eu || s.navios.some((n) => n.dono === eu && naTempestade(s, n.casa))
  || s.ilhas.some((i) => i.dono === eu && i.portos.some((p) => naTempestade(s, p)));

/**
 * `novos` são as linhas do diário que chegaram agora; `s` é a visão de quem assiste e `eu` o id dele (falta na plateia).
 * `vivo`: a cena 3D está ligada e mostra a abordagem ali no mapa, com os navios e piratas certos; nenhum vídeo da batalha passa por cima.
 */
export function videosDe(novos, s, eu, vivo = false) {
  if (novos.some((d) => d.tipo === 'fim')) return [!eu || s.fim?.vencedores.includes(eu) ? 'vitoria' : 'derrota'];
  const meu = (d) => !eu || d.quem === eu || d.rival === eu || d.por === eu; // batalha dos outros não interrompe a minha partida
  const achados = new Map(); // situação → dono do navio que aparece
  novos.filter(meu).forEach((d) => {
    if (d.tipo === 'afundou') achados.set('naufragio', d.quem);
    else if (d.tipo === 'tesouro') achados.set('tesouro');
    else if (d.tipo === 'roubo' && !novos.some((x) => x.tipo === 'batalha')) achados.set('roubo'); // na batalha o saque já aparece na abordagem
    else if (d.tipo === 'kraken') achados.set('kraken', d.quem);
    else if (d.tipo === 'missao' && (!eu || d.quem === eu)) achados.set('missao');
    else if (d.tipo === 'enterrou') achados.set('enterro');
    else if (d.tipo === 'construiu' && d.item === 'navio') achados.set('estaleiro', d.quem);
    else if (d.tipo === 'tratado') achados.set(d.suborno ? 'suborno' : 'tratado');
    else if (d.tipo === 'batalha') {
      achados.set('canhoes', d.quem);
      if (d.venceu && d.ilha != null) achados.set('conquista');
      // navio contra navio, com o vencido ainda boiando: é a mesma condição da abordagem no mapa
      else if (d.venceu && s.navios.some((n) => n.casa === d.casa && n.dono !== d.quem)) achados.set('abordagem');
      if (eu && (d.venceu ? d.ilha == null && d.rival : d.quem) === eu) achados.set('avaria', eu); // ilha perdida não é navio avariado
    }
  });
  novos.forEach((d) => { // o que atinge a mesa toda
    if (d.tipo === 'erupcao' || (d.tipo === 'tempestade' && pegou(s, eu))) achados.set(d.tipo);
    else if (d.tipo === 'evento' && EVENTOS.includes(d.evento)) achados.set(d.evento);
  });
  if (vivo && achados.has('abordagem')) ['abordagem', 'avaria', 'canhoes'].forEach((v) => achados.delete(v));
  return ORDEM.filter((v) => achados.has(v)).map((v) => {
    const dono = s.jogadores?.find((j) => j.id === achados.get(v));
    const navio = dono && NAVIOS[cascoDe(s, dono)];
    return navio ? `${v}_${navio.arquivo}` : v;
  });
}
