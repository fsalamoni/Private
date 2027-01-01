/**
 * Gerador de nomes piratas em português. Puro: o acaso entra por `rand`.
 * Serve ao jogador que não quer pensar em nome e aos capitães da IA, no aparelho e no servidor.
 */

// [nome, gênero]
const NOMES = [
  ['Bento', 'm'], ['Tonho', 'm'], ['Gaspar', 'm'], ['Tião', 'm'], ['Zeca', 'm'], ['Quincas', 'm'], ['Baltazar', 'm'], ['Jerônimo', 'm'],
  ['Chico', 'm'], ['Nuno', 'm'], ['Anselmo', 'm'], ['Raimundo', 'm'], ['Valdo', 'm'], ['Lourenço', 'm'], ['Simão', 'm'], ['Caetano', 'm'],
  ['Manuel', 'm'], ['Tobias', 'm'], ['Horácio', 'm'], ['Damião', 'm'], ['Firmino', 'm'], ['Juca', 'm'], ['Olavo', 'm'], ['Rufino', 'm'],
  ['Zefa', 'f'], ['Rosa', 'f'], ['Lua', 'f'], ['Catarina', 'f'], ['Dandara', 'f'], ['Iara', 'f'], ['Joana', 'f'], ['Benta', 'f'],
  ['Mariquinha', 'f'], ['Tereza', 'f'], ['Filó', 'f'], ['Anita', 'f'], ['Jacira', 'f'], ['Quitéria', 'f'], ['Nazaré', 'f'], ['Chica', 'f'],
  ['Leonor', 'f'], ['Isaura', 'f'], ['Dora', 'f'], ['Salomé', 'f'], ['Bárbara', 'f'], ['Maroca', 'f'], ['Celeste', 'f'], ['Tonha', 'f'],
];
// Alcunhas que servem a qualquer pessoa.
const ALCUNHAS = [
  'Sem-Dente', 'Navalha', 'Maresia', 'Pólvora', 'Ferrugem', 'Perna-de-Pau', 'Mão-de-Gancho', 'Olho-de-Vidro', 'Barba-de-Alga',
  'Quebra-Mastro', 'Sete-Mares', 'Rabo-de-Arraia', 'Boca-de-Canhão', 'Pé-de-Vento', 'Unha-de-Siri', 'Dente-de-Ouro', 'Tapa-Olho',
  'Mar-Bravo', 'Trovoada', 'Caveirinha', 'Craca', 'Tempestade', 'Sardinha', 'Papagaio', 'Cicatriz', 'Carranca', 'Marujada',
  'Vela-Rota', 'Gole-Seco', 'Nó-Cego', 'Sal-Grosso', 'Bala-Perdida', 'Água-Viva', 'Espinha-de-Peixe', 'Costa-Brava', 'Fogo-Grego',
  'Maré-Cheia', 'Tubarão', 'Barracuda', 'Arpão', 'Bucha-de-Canhão', 'Rum-Azedo', 'Casco-Furado', 'Sangue-Frio', 'Vento-Sul',
];
// [masculino, feminino]
const ADJETIVOS = [
  ['Terrível', 'Terrível'], ['Temido', 'Temida'], ['Caolho', 'Caolha'], ['Maldito', 'Maldita'], ['Sanguinário', 'Sanguinária'],
  ['Ligeiro', 'Ligeira'], ['Sortudo', 'Sortuda'], ['Risonho', 'Risonha'], ['Furioso', 'Furiosa'], ['Esfomeado', 'Esfomeada'],
  ['Teimoso', 'Teimosa'], ['Destemido', 'Destemida'], ['Banguela', 'Banguela'], ['Implacável', 'Implacável'], ['Desalmado', 'Desalmada'],
  ['Sorrateiro', 'Sorrateira'], ['Valente', 'Valente'], ['Encardido', 'Encardida'], ['Barulhento', 'Barulhenta'], ['Zarolho', 'Zarolha'],
  ['Danado', 'Danada'], ['Insaciável', 'Insaciável'], ['Sem-Pressa', 'Sem-Pressa'], ['Azarado', 'Azarada'], ['Ardiloso', 'Ardilosa'],
];
const TITULOS = { m: ['Capitão', 'Mestre', 'Velho', 'Seu'], f: ['Capitã', 'Mestra', 'Dona', 'Sinhá'] };

const um = (lista, rand) => lista[Math.floor(rand() * lista.length)];

/** Um nome pirata de até 24 letras, o limite do nome de capitão. */
export function nomePirata(rand = Math.random) {
  for (;;) {
    const [nome, g] = um(NOMES, rand);
    const forma = rand();
    const texto = forma < 0.5 ? `${nome} ${um(ALCUNHAS, rand)}`
      : forma < 0.8 ? `${nome}, ${g === 'm' ? 'o' : 'a'} ${um(ADJETIVOS, rand)[g === 'm' ? 0 : 1]}`
        : `${um(TITULOS[g], rand)} ${um(ALCUNHAS, rand)}`;
    if (texto.length <= 24) return texto;
  }
}

/** `n` nomes diferentes entre si e dos que já estão na mesa. */
export function nomesPiratas(n, rand = Math.random, usados = []) {
  const out = [];
  while (out.length < n) { const x = nomePirata(rand); if (!out.includes(x) && !usados.includes(x)) out.push(x); }
  return out;
}
