# Batalha Naval

Batalha 1v1 online, por turnos, com navios que acumulam energia e disparam especiais. Inspirada nas regras do Mega Batalha Naval, com visual próprio de pintura a óleo em uma cidade portuária em ruínas.

**Situação:** em construção. Já dá para jogar a partida completa, com energia, os 12 especiais, sons, conferência e revanche. Falta calibrar os valores jogando.

**Endereço:** https://cleo-dev.github.io/batalha-naval/

## O jogo em resumo

- Tabuleiros de 14x14, 6 navios e 3 boias por jogador.
- Cada navio age uma vez por turno, com ataque padrão ou um dos 12 especiais.
- Turnos de 60 s. Ao zerar, o que estiver mirado é disparado; sem mira, a vez passa.
- Partida entre amigos por link de convite, sem cadastro.
- Conexão direta entre os navegadores (P2P), com o site no GitHub Pages.

## Documentação

1. [Regras](docs/01-regras.md): fonte da verdade, com cada regra numerada.
2. [Experiência](docs/02-experiencia.md): telas, estilo visual, celular e acessibilidade.
3. [Arquitetura](docs/03-arquitetura.md): tecnologias, pastas e publicação.
4. [Multiplayer](docs/04-multiplayer.md): convite, mensagens, quedas e trapaça.
5. [Testes](docs/05-testes.md): cenários e critérios de lançamento.
6. [Roteiro](docs/06-roteiro.md): etapas, do primeiro protótipo ao lançamento.

## Desenvolvimento

Precisa do Node 24.

- `npm ci` instala as dependências.
- `npm run dev` abre o jogo no computador.
- `npm run tipos`, `npm run teste` e `npm run build` verificam tipos, regras e construção.
- `npm run arte` refaz as imagens dos navios e do porto a partir dos modelos em `arte/`.
- `npm run teste:navegador` joga com dois navegadores reais. No Windows usa o Edge já instalado. Com `SEM_GPU=1`, imita um computador sem placa de vídeo.

Cada envio para `main` roda tudo isso e, se passar, publica o site.

Ao mudar uma regra, atualizar primeiro o `01-regras.md`, depois os testes e, por fim, o código.
