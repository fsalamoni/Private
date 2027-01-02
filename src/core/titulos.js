/** Título da aba do navegador em cada página. */
const TITULOS = {
  conheca: 'Conheça o jogo', nova: 'Montar partida', campanha: 'Campanha', editor: 'Criar mapa', partida: 'Partida', tutorial: 'Tutorial', regras: 'Regras', imprimir: 'Tabuleiro para imprimir',
  salas: 'Salas', sala: 'Sala', torneios: 'Torneios', torneio: 'Torneio', ranking: 'Ranking', amigos: 'Amigos', conquistas: 'Conquistas', replay: 'Replay',
  entrar: 'Entrar', perfil: 'Seu perfil', capitao: 'Capitão', privacidade: 'Privacidade', ajustes: 'Ajustes', admin: 'Painel',
};
export const tituloDe = (pathname) => { const t = TITULOS[pathname.split('/')[1]]; return t ? `${t} | Maré de Saque` : 'Maré de Saque'; };
