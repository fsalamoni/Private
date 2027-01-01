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
| `npm run test:servidor` | Salas, painel e regras do Firestore, no emulador (precisa de `npm i -g firebase-tools` e Java 25) |
| `node scripts/duelo-ia.mjs` | Porcentagem de vitórias entre níveis de IA |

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
| `src/engine` | Regras, dados do jogo e IA. Sem tela e sem rede |
| `src/game` | Mesa, tabuleiro e partida local |
| `src/pages` | Páginas do site e painel |
| `src/core` | Firebase, conta e perfil |
| `functions` | Servidor: partidas, painel, exclusão de conta e faxina |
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

`public/modelos` guarda navios, ilhas e peças feitos no Blender pelos scripts de `scripts/modelos`. Não há arquivo de terceiros. `src/game/modelos.js` baixa e copia cada miniatura, e `tests/modelos.test.js` confere nomes, medidas e peso.

Para mudar um modelo, edite o script e gere de novo (Blender 5; usa a placa de vídeo se houver):

```bash
blender --background --factory-startup --python scripts/modelos/gerar.py -- navio-mapa --ver pasta-das-fotos
```

Sem nome, gera os quatro arquivos: `navio` (abertura), `navio-mapa`, `ilhas` e `pecas`.

O three.js só é baixado quando a mesa ou a abertura abrem. Sem WebGL, ou com o 3D desligado em Ajustes, o mapa usa os navios em SVG. Quem pede menos movimento no sistema começa com o 3D e a abertura desligados.

## Antes de abrir ao público

As regras são muito próximas das de um jogo comercial, Plunder: A Pirate's Life. Nome, textos, mapas e cartas daqui são próprios, mas consulte um advogado de propriedade intelectual. Confirme também a origem de `public/mapa.jpg`, que saiu do manual.
