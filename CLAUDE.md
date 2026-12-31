# Maré de Saque

- Tudo em português do Brasil: telas, código, commits e documentos.
- Regra de jogo só muda em `src/engine`. `functions/engine` é cópia gerada por `npm --prefix functions run preparar`; não edite.
- O motor é puro: `aplicar(estado, quem, acao)` devolve um estado novo ou lança erro com a frase que a pessoa lê.
- Toda informação secreta passa por `visao(estado, id)`. A IA e o cliente nunca recebem o estado completo.
- O cliente não grava partida, ranking, papéis nem auditoria. Regra nova no Firestore pede teste em `tests/servidor`.
- Ação de admin que muda algo exige motivo quando atinge alguém e sempre vai para a auditoria.
- E-mail do admin master fica em `functions/.env` (`DONO_EMAIL`), nunca no código.
- Mexeu na IA: rode `node scripts/duelo-ia.mjs`. O nível maior precisa vencer o menor com folga.
- Mexeu na tela: confira em 360 px, 390 px e computador, e jogue uma partida até o fim.
