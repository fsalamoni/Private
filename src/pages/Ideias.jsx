/** Ideias combinadas com o dono do jogo que ainda não têm código. Ao construir uma, tire-a daqui e ponha a opção na aba Regras. */
export const PLANEJADAS = [
  ['Rei dos Piratas', 'Jeito de vencer', 'Ganha quem juntar mais fama em um número de rodadas, por batalhas, saques e ilhas.'],
  ['Objetivo secreto', 'Jeito de vencer', 'Cada capitão recebe uma meta escondida, como no War, e vence quem cumprir a sua primeiro.'],
  ['Carta de corso', 'Mundo vivo', 'Você trabalha para uma coroa, ganha a proteção dela e vira inimigo da outra.'],
  ['Navios negreiros', 'Mundo vivo', 'O jogador intercepta o navio e liberta os cativos, que escolhem se entram para a tripulação. Pessoas nunca são carga, recurso ou ganho de venda.'],
  ['Porto livre', 'Mapa', 'Uma ilha neutra onde todos negociam. Quem a controla cobra taxa.'],
  ['Moral da tripulação', 'A bordo', 'Derrotas seguidas podem causar motim. Dividir o saque com a tripulação evita.'],
];

export default function Ideias() {
  return (
    <>
      <p>Ideias guardadas para construir depois. Elas ainda não podem ser ligadas.</p>
      <ul className="salas">{PLANEJADAS.map(([nome, tipo, texto]) => (
        <li key={nome}><div><b>{nome}</b> <span className="etiqueta">Planejada</span><small>{tipo}. {texto}</small></div></li>
      ))}</ul>
    </>
  );
}
