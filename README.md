# Maré de Saque

Jogo de estratégia pirata para 2 a 6 capitães: contra a IA, com a turma no mesmo aparelho, online em salas ou em tabuleiro impresso. O nome é provisório.

## Rodar no computador

Precisa de Node 24.

```bash
npm install
npm run dev
```

Sem Firebase configurado, tudo o que é local funciona e as telas online avisam que estão desligadas.

## Testes

| Comando | O que confere |
| --- | --- |
| `npm test` | Regras, partidas inteiras entre IAs em todos os modos e força dos níveis |
| `npm run test:servidor` | Salas, amigos, torneios, temporadas, painel e regras do Firestore, no emulador (precisa de `npm i -g firebase-tools` e Java 25) |
| `node scripts/duelo-ia.mjs` | Porcentagem de vitórias entre níveis de IA |

## Motivos para voltar

- **Tutorial** (`/tutorial`): uma partida de verdade com lições. O roteiro está em `src/game/tutorial.js`.
- **Conquistas e visuais** (`src/engine/premios.js`): contra a IA valem no aparelho. Online valem na conta, em partidas com pelo menos duas pessoas até o fim.
- **Temporadas**: cada mês, no horário de Brasília. Vitória vale 3 pontos e jogar até o fim vale 1. A faxina diária fecha o mês e dá a bandeira Coroa aos três primeiros.
- **Amigos, convites e revanche** (`functions/social.js`).
- **Torneios** (`functions/torneios.js`): mata-mata de 3 a 32 capitães. A cada 5 minutos o servidor joga por quem estourou o tempo.
- **Replay e plateia**: o servidor grava só a visão pública, comprimida, em `partidas/{id}/lances`. Salas públicas podem ser assistidas.
- **Avisos**: o sino funciona com o jogo aberto. Com ele fechado, usa Firebase Cloud Messaging e `public/sw.js`. No iPhone, só com o jogo na Tela de Início.

O emulador não entrega notificação. Depois de publicar, ligue os avisos em um aparelho e confira se chegam com o jogo fechado.

## O que cada pessoa encontra

- **Visitante**: joga sem conta, com "Jogar já" em um toque. O link de uma sala privada (`/salas?codigo=ABC123`) passa pelo cadastro e cai dentro da sala.
- **Jogador com conta**: o início mostra o que espera por ele. Há partida rápida, perfil público (`/capitao/:id`), histórico com replay, cópia dos próprios dados e pedido de revisão de punição.
- **Quem cria a sala**: muda as regras sem refazer a sala, troca as equipes, completa com IA, passa o comando e tira alguém. Quem foi tirado só volta com convite (`functions/salas.js`).
- **Quem precisa de outra leitura**: em `/ajustes`, letra maior, mais contraste, menos movimento e número em cada navio e ilha, para não depender da cor.
- **Administrador**: fila de denúncias com a conversa da mesa, ficha de cada conta, aviso sem punição, troca de nome impróprio e auditoria que sai em planilha.
- **Admin master**: tudo isso e mais nomear, remover e punir administradores.

A navegação fica em `src/core/navegacao.jsx`: menu no topo em tela larga, barra embaixo no celular.

## Ligar o modo online

1. Crie um projeto no Firebase com plano Blaze e ative Authentication (Google e e-mail/senha) e Firestore em `southamerica-east1`.
2. Crie um app web e copie `.env.example` para `.env`.
3. Em `functions/`, rode `npm install` e crie `functions/.env` com `DONO_EMAIL=` e o e-mail do admin master. Esse arquivo não vai para o Git.
4. Publique com `npm run build` e `firebase deploy`.

A conta master precisa ter o e-mail confirmado. Entrar com Google já confirma.

Para publicar pelo GitHub, configure os segredos listados em `.github/workflows/publicar.yml` e rode "Publicar" na aba Actions. A publicação nunca acontece sozinha.

## Onde fica cada coisa

| Pasta | Conteúdo |
| --- | --- |
| `src/engine` | Regras, dados do jogo e IA. Sem tela e sem rede. As variedades (mapas, capitães, eventos e missões) ficam em `extras.js` e só valem quando ligadas |
| `src/game` | Mesa, tabuleiro, partida local, visual dos mapas (`Tema.jsx`) e capítulos da campanha (`campanha.js`) |
| `src/pages` | Páginas do site, campanha, editor de mapas e painel |
| `src/core` | Firebase, conta, perfil, amigos, avisos e o que fica guardado no aparelho |
| `functions` | Servidor: partidas, amigos, torneios, avisos, painel, exclusão de conta e faxina |
| `firestore.rules` | O que cada pessoa pode ler e gravar |
| `scripts` | PDF do tabuleiro (`npm run kit`) e demonstração em arquivo único (`npm run build:demo`) |

## 3D, animações e som

| Arquivo | O que faz |
| --- | --- |
| `src/game/navio3d.js` | Modelo do navio em three.js, feito de geometria simples. Mastros, canhões e vidas mudam o desenho |
| `src/game/Cena3D.jsx` | Camada transparente sobre o mapa: navios, tiros, fumaça, naufrágio e baú. Só lê o estado e o diário |
| `src/game/Abertura.jsx` | Cena de abertura da página inicial. Passa uma vez por visita e pode ser pulada |
| `src/game/som.js` | Sons, música e vibração, sintetizados com Web Audio, e os ajustes da pessoa |

### Modelos prontos

`public/modelos` guarda navios, ilhas, peças e cenário feitos no Blender pelos scripts de `scripts/modelos`. Não há arquivo de terceiros. `src/game/modelos.js` baixa e copia cada miniatura, e `tests/modelos.test.js` confere nomes, medidas e peso.

Para mudar um modelo, edite o script e gere de novo (Blender 5; usa a placa de vídeo se houver):

```bash
blender --background --factory-startup --python scripts/modelos/gerar.py -- navio-mapa --ver pasta-das-fotos
```

As palmeiras, pedras e plantas das ilhas têm pintura. `mata.py` modela cada folha e esculpe cada pedra, fotografa tudo na placa de vídeo e guarda duas figuras ao lado dele: `mata.webp` (folhas, casca e pedras) e `chao.webp` (o desenho de areia, capim e rocha do terreno). As duas vão dentro de `ilhas.glb.gz`. Ao mudar uma folha ou pedra, pinte de novo e depois gere `ilhas`:

```bash
blender --background --factory-startup --python scripts/modelos/mata.py
blender --background --factory-startup --python scripts/modelos/gerar.py -- figuras
```

Construções, icebergs, baús, moldura e as outras peças seguem o traço das figuras dos navios e personagens: contorno a tinta, veio na madeira, lasca na pedra e brilho no metal. `traco.py` desenha um quadro para cada matéria em `traco.webp`, e `malha.py` leva cada tábua, bloco ou aro ao quadro dele pela cor da peça. Os quadros são claros, e a cor continua vindo da peça. `figuras.glb.gz` carrega as três figuras até o jogo uma vez só; os arquivos `ilhas`, `pecas` e `cenario` saem apenas com o nome do material. Para mudar o desenho, rode `traco.py` e depois `gerar.py -- figuras`. Os vídeos e as cartas não usam esse traço.

O relevo das ilhas é feito em `src/game/vista.js`, que também espalha capim, samambaias, moitas e pedrinhas, em menor número nos aparelhos simples. O vento que balança as folhas está em `src/game/modelos.js` e para quando a pessoa pede menos movimento.

Sem nome, gera os cinco arquivos: `navio` (abertura), `navio-mapa`, `ilhas`, `pecas` e `cenario` (rosa dos ventos, monstros, recifes, moldura e enfeites da mesa).

O three.js só é baixado quando a mesa ou a abertura abrem. Sem WebGL, ou com o 3D desligado em Ajustes, o mapa usa os navios em SVG. Quem pede menos movimento no sistema começa com o 3D e a abertura desligados.

### Personagens

`public/modelos/personagens` guarda os 16 piratas em 3D, gerados a partir das figuras de `public/personagens`. Cada um tem duas versões com o mesmo nome da figura:

| Arquivo | Triângulos | Textura | Peso |
| --- | --- | --- | --- |
| `NN_nome.glb.gz` | até 12 mil | 1024 px | até 700 KB |
| `NN_nome.leve.glb.gz` | até 2,5 mil | 512 px | até 200 KB |

Todos medem 1 de altura, pisam na origem e olham para +Z. Levam um material só, com a textura de cor em WebP dentro do arquivo, sem transparência. O esqueleto é o mesmo: `raiz`, `quadril`, `tronco`, `cabeca` e, de cada lado (`_e` e `_d`), `braco`, `antebraco`, `coxa` e `canela`. As animações são `parado`, `andar`, `pular`, `lutar`, `comemorar`, `cavar` e `cair`, a 24 quadros por segundo; `pular` e `cair` não são em laço. Os nomes são os mesmos para todos, mas cada pirata faz do jeito dele, com duração própria: a tabela `JEITOS` e a função `_gestos` de `scripts/modelos/personagens.py` dizem quem luta de sabre, esgrima, soco ou feitiço, quem dança e quem faz reverência. Os golpes de `lutar` acertam sempre em 25% e 71% do clipe, para a faísca da cena. As figuras de origem são as de frente e braços abertos (pose em A), por isso os braços giram no ombro. Sabre e colher são um objeto à parte do GLB, de nome `acessorio`, filho do osso `antebraco_d`, para a cena poder escondê-lo (ao cavar, por exemplo). A arara do contramestre e o macaco do ladino ficam na malha do corpo, presos ao tronco. Todos têm formas simples e usam um canto da mesma textura; o campo `item` ou `bicho` de `juntas.json` diz quem leva o quê.

A malha e a pintura vêm do Hunyuan3D-2mini, que roda no motor local do Gerador3D. A licença dele não vale na União Europeia, no Reino Unido e na Coreia do Sul, e este jogo é de uso particular. O caminho, em `scripts/modelos/gerados`:

```bash
python scripts/modelos/gerados/gerar.py figura.png brutos/NN_nome.glb hunyuan-mini textura   # com o motor aberto na porta 8766
BLENDER=blender bash scripts/modelos/gerados/tudo.sh brutos                                  # reduz, prende ao esqueleto, anima e exporta
```

`reduzir.py` solda a malha, corta para 12 mil triângulos e copia a pintura para um UV novo. `maos.py` calcula, no modelo pronto, os ângulos que levam a mão de cada figura à cintura, à testa ou ao queixo e grava `maos.json`; só precisa rodar de novo se o corpo de alguém mudar. `armar.py` cria os ossos com as alturas de `juntas.json` (pescoço, quadril e joelho de cada figura), acha ombro e mão na própria malha, grava as animações de `scripts/modelos/personagens.py` e exporta as duas versões. O `.glb` bruto de cada personagem tem uns 4 MB e não fica no repositório. `tests/personagens.test.js` confere esqueleto, animações, textura, peso e altura.

### Navios das figuras

`public/modelos/navios` guarda os oito navios em 3D, gerados a partir das figuras (recortadas em `public/navios/NN_nome.webp`): `01_chalupa`, `02_escuna`, `03_brigue`, `04_fragata`, `05_galeao`, `06_fantasma`, `07_junco` e `08_couracado`. `NN_nome.glb.gz` tem pintura de 1024 px e até 600 KB; `NN_nome.leve.glb.gz`, para o mapa e o celular, tem 512 px e até 230 KB.

A escala é a do `navio-mapa`: proa em +X, bombordo em +Y no Blender e linha d'água em 0. As melhorias são nós, e só aparece o de número igual ao que o navio tem:

- `mastreacao_0/1/2` e `bandeira_0/1/2_0`: sem mastro comprado fica só a vela baixa; com um, o mastro grande inteiro; com dois, todos os mastros. As malhas são as mesmas nos três grupos.
- `canhoes_1/2`: um ou dois canhões por bordo, no metal de cada navio. Os canhões pintados na figura viraram portinholas fechadas (`tampas`), para só contar o que foi comprado.
- `dano_1/2`: rombos perto da linha d'água, longe dos canhões.
- Pontos vazios para as cenas: `conves` e `tombadilho` (onde se pisa), `amurada_b/e` (por onde se pula), `boca_b1/b2/e1/e2` (de onde sai o tiro; `b` é bombordo e `e` é estibordo), `popa`, `bombordo` e `estibordo`.

Materiais: `figura` (casco) e `velame` (mastros e velas) usam a mesma textura; `pintura` (friso) e `bandeira` recebem a cor do dono; `solido` traz cor por vértice.

```bash
python scripts/modelos/gerados/limpar.py figuras limpas                                                   # tira o branco entre as cordas
python scripts/modelos/gerados/gerar.py limpas/05_galeao_tesouro.png bruto.glb hunyuan-mini textura 21     # o último número é a semente
blender -b --factory-startup -P scripts/modelos/gerados/barco.py -- bruto.glb 05_galeao saida.glb 12000 1024   # versão leve: 6000 512
```

A figura só mostra um bordo, por isso `barco.py` espelha o casco desse lado para o outro. Os cortes de cada navio (borda do casco, mastro grande, portinholas, canhões) estão em `navios.json`, medidos na vista de lado do modelo bruto; ao gerar de novo, confira as medidas. `tests/navios.test.js` confere nós, peso, triângulos e textura.

### Vídeos das situações

`public/videos` guarda um vídeo de 5 segundos por situação da partida, sem som, feito no Blender com os mesmos modelos da mesa. Cada `nome.mp4` tem um `nome.webp` com o último quadro: use como imagem final e no lugar do vídeo para quem pede menos movimento. O casco e as velas são de cor neutra, porque o jogador pode ter qualquer cor.

| Vídeo | Situação |
| --- | --- |
| `abertura` | O capitão ergue o sabre na proa e a câmera abre até o galeão inteiro (para a tela de abertura) |
| `vitoria` | O navio entra no porto, o baú se abre e há fogos |
| `derrota` | O navio afunda no pôr do sol, e ficam o mastro e a bandeira |
| `abordagem` | Dois navios lado a lado, com ganchos e piratas saltando |
| `tempestade` | Tromba d'água e raios quando a tempestade muda de lugar |
| `canhoes` | O costado dispara em sequência, e a fumaça cobre o navio |
| `avaria` | Os tiros acertam o navio: rombos, tábuas no ar e fogo |
| `naufragio` | Noite de lua: o navio afunda, e a tripulação escapa no bote |
| `tesouro` | Dois piratas cavam no X, e o baú sobe da areia e se abre |
| `conquista` | A tripulação iça a bandeira no alto da ilha |
| `kraken` | Os braços do Kraken sobem em volta do navio e quebram o convés (acontecimento `kraken`) |
| `erupcao` | O vulcão explode, e a escuna foge das pedras de fogo (`erupcao`) |
| `tratado` | Dois capitães apertam as mãos, e os navios dão uma salva (`tratado`) |
| `suborno` | Um saco de ouro muda de mão, à luz do lampião (`tratado` que vem de um suborno aceito) |
| `missao` | O capitão ergue a caveira de ouro, e a tripulação festeja (`missao`) |
| `estaleiro` | O navio novo desce a rampa e entra no mar (`construiu` com o item `navio`) |
| `roubo` | O ladino leva o saco de ouro enquanto o cozinheiro descansa (`roubo`) |
| `enterro` | O baú some na areia, e um X marca o lugar (`enterrou`) |
| `ventos`, `calmaria`, `polvora`, `patrulha`, `feira`, `generosa`, `mares` | O evento da rodada com esse mesmo nome. A `tormenta` usa `tempestade` |

`canhoes`, `avaria`, `naufragio`, `kraken` e `estaleiro` têm também uma versão para cada um dos oito navios das figuras: `canhoes_03_brigue`, `avaria_07_junco` e assim por diante. Só o navio da situação aparece, sempre com dois mastros, dois canhões e bandeira preta. O vídeo sem navio no nome é a reserva. Para regravar: `python scripts/videos/gravar.py canhoes_03_brigue`.

Quem decide o que passa é `src/game/videos.js`: só situações de quem joga ou da mesa toda, cada uma uma vez por partida e por navio, com pelo menos 20 segundos entre dois vídeos. Os mais leves (tratado, suborno, roubo, enterro, navio novo e eventos da rodada) só passam em rodada que ainda não teve vídeo. Com a cena 3D ligada, a ação acontece primeiro no mapa e o vídeo vem depois.

As cenas ficam em `scripts/videos/cenas.py` e, do `kraken` em diante, em `scripts/videos/eventos.py`. Para conferir uma cena em três quadros e depois gravar (Blender 5 e ffmpeg):

```bash
python scripts/videos/gravar.py vitoria --so 20,90,149 --quadros pasta-dos-quadros
python scripts/videos/gravar.py vitoria
```

A gravação escolhe a melhor qualidade que cabe em 900 KB. `tests/videos.test.js` confere tamanho, duração e formato.

### Ilustrações das cartas

Cada carta tem uma cena em `scripts/cartas/cartas.py`, montada com as peças, os navios e os personagens do jogo e renderizada no Cycles com a placa de vídeo. O acabamento fino (madeira com veio, ouro, moedas, caveira, barril de aduelas) fica em `scripts/cartas/fino.py` e só vale para as cartas. As imagens saem em `public/cartas/`, em WebP de 1200 por 900; o `verso` é em pé, 900 por 1200. Elas não têm moldura nem texto, porque o jogo desenha isso por cima.

```
python scripts/cartas/ilustrar.py tesouro_motim evento_kraken
```

## Antes de abrir ao público

As regras são muito próximas das de um jogo comercial, Plunder: A Pirate's Life. Nome, textos, mapas e cartas daqui são próprios, mas consulte um advogado de propriedade intelectual. Confirme também a origem de `public/mapa.jpg`, que saiu do manual.
