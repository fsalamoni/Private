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
| `src/engine` | Regras, dados do jogo e IA. Sem tela e sem rede. As variedades (mapas, capitães, eventos e missões) ficam em `extras.js` e só valem quando ligadas |
| `src/game` | Mesa, tabuleiro, partida local, visual dos mapas (`Tema.jsx`) e capítulos da campanha (`campanha.js`) |
| `src/pages` | Páginas do site, campanha, editor de mapas e painel |
| `src/core` | Firebase, conta e perfil |
| `functions` | Servidor: partidas, painel, exclusão de conta e faxina |
| `firestore.rules` | O que cada pessoa pode ler e gravar |
| `scripts` | PDF do tabuleiro (`npm run kit`) e demonstração em arquivo único (`npm run build:demo`) |

## Antes de abrir ao público

As regras são muito próximas das de um jogo comercial, Plunder: A Pirate's Life. Nome, textos, mapas e cartas daqui são próprios, mas consulte um advogado de propriedade intelectual. Confirme também a origem de `public/mapa.jpg`, que saiu do manual.
