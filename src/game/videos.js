import { cascoDe, NAVIOS } from './navios.js';

// No site os vídeos saem de /videos; a demonstração diz em VIDEOS a pasta ao lado dela, para só baixar o clipe que for passar.
export const fonte = (nome, ext) => `${globalThis.VIDEOS ?? '/videos/'}${nome}.${ext}`;

/**
 * Qual vídeo de public/videos cabe em cada acontecimento do diário.
 * Devolve os candidatos do mais marcante para o menos: a mesa passa o primeiro que ainda não
 * passou nesta partida. Vitória e derrota vêm sozinhas, porque passam sempre.
 * Canhões, avaria e naufrágio têm um vídeo por navio (canhoes_03_brigue): o de quem atira, o do atingido e o do que afundou.
 */
export const TITULO = {
  vitoria: 'Vitória!', derrota: 'Fim de partida', naufragio: 'Navio a pique!', conquista: 'Ilha conquistada!', abordagem: 'Abordagem!',
  avaria: 'Navio avariado!', tesouro: 'Tesouro!', canhoes: 'Fogo!', tempestade: 'A tempestade mudou de lugar',
  kraken: 'O Kraken atacou!', erupcao: 'O vulcão acordou!', tratado: 'Tratado assinado!', suborno: 'Suborno aceito', missao: 'Missão cumprida!',
  estaleiro: 'Navio ao mar!', roubo: 'Ladrão!', enterro: 'Ouro enterrado',
  ventos: 'Ventos a favor', calmaria: 'Calmaria', polvora: 'Pólvora molhada', patrulha: 'Patrulha da Coroa', feira: 'Feira no porto', generosa: 'Maré generosa', mares: 'Os X mudaram de lugar', // eventos da rodada
  abertura: 'Maré de Saque', // não vem do diário: é para a tela de abertura
};
const ORDEM = ['naufragio', 'conquista', 'abordagem', 'avaria', 'tesouro', 'canhoes', 'tempestade'];

/** Título pela situação, com ou sem o navio no nome. */
export const tituloDe = (nome) => TITULO[nome.split('_')[0]];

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
    else if (d.tipo === 'batalha') {
      achados.set('canhoes', d.quem);
      if (d.venceu && d.ilha != null) achados.set('conquista');
      // navio contra navio, com o vencido ainda boiando: é a mesma condição da abordagem no mapa
      else if (d.venceu && s.navios.some((n) => n.casa === d.casa && n.dono !== d.quem)) achados.set('abordagem');
      if (eu && (d.venceu ? d.ilha == null && d.rival : d.quem) === eu) achados.set('avaria', eu); // ilha perdida não é navio avariado
    }
  });
  if (novos.some((d) => d.tipo === 'tempestade')) achados.set('tempestade');
  if (vivo && achados.has('abordagem')) ['abordagem', 'avaria', 'canhoes'].forEach((v) => achados.delete(v));
  return ORDEM.filter((v) => achados.has(v)).map((v) => {
    const dono = s.jogadores?.find((j) => j.id === achados.get(v));
    const navio = dono && NAVIOS[cascoDe(s, dono)];
    return navio ? `${v}_${navio.arquivo}` : v;
  });
}
