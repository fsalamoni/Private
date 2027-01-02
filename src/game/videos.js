// No site os vídeos saem de /videos; a demonstração diz em VIDEOS a pasta ao lado dela, para só baixar o clipe que for passar.
export const fonte = (nome, ext) => `${globalThis.VIDEOS ?? '/videos/'}${nome}.${ext}`;

/**
 * Qual vídeo de public/videos cabe em cada acontecimento do diário.
 * Devolve os candidatos do mais marcante para o menos: a mesa passa o primeiro que ainda não
 * passou nesta partida. Vitória e derrota vêm sozinhas, porque passam sempre.
 */
export const TITULO = {
  vitoria: 'Vitória!', derrota: 'Fim de partida', naufragio: 'Navio a pique!', conquista: 'Ilha conquistada!', abordagem: 'Abordagem!',
  avaria: 'Navio avariado!', tesouro: 'Tesouro!', canhoes: 'Fogo!', tempestade: 'A tempestade mudou de lugar',
  abertura: 'Maré de Saque', // não vem do diário: é para a tela de abertura
};
const ORDEM = ['naufragio', 'conquista', 'abordagem', 'avaria', 'tesouro', 'canhoes', 'tempestade'];

/** `novos` são as linhas do diário que chegaram agora; `s` é a visão de quem assiste e `eu` o id dele (falta na plateia). */
export function videosDe(novos, s, eu) {
  if (novos.some((d) => d.tipo === 'fim')) return [!eu || s.fim?.vencedores.includes(eu) ? 'vitoria' : 'derrota'];
  const meu = (d) => !eu || d.quem === eu || d.rival === eu || d.por === eu; // batalha dos outros não interrompe a minha partida
  const achados = new Set();
  novos.filter(meu).forEach((d) => {
    if (d.tipo === 'afundou') achados.add('naufragio');
    else if (d.tipo === 'tesouro') achados.add('tesouro');
    else if (d.tipo === 'batalha') {
      achados.add('canhoes');
      if (d.venceu && d.ilha != null) achados.add('conquista');
      // navio contra navio, com o vencido ainda boiando: é a mesma condição da abordagem no mapa
      else if (d.venceu && s.navios.some((n) => n.casa === d.casa && n.dono !== d.quem)) achados.add('abordagem');
      if (eu && (d.venceu ? d.rival : d.quem) === eu) achados.add('avaria');
    }
  });
  if (novos.some((d) => d.tipo === 'tempestade')) achados.add('tempestade');
  return ORDEM.filter((v) => achados.has(v));
}
