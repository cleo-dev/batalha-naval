# 05 · Testes

## 1. Camadas

- **Regras (Vitest):** rápidos, sem navegador. Cobrem todas as regras de [01-regras.md](01-regras.md).
- **Partida e protocolo (Vitest):** duas partidas ligadas por um canal falso, que pode atrasar, repetir e derrubar mensagens.
- **Navegador (Playwright):** dois navegadores reais jogando entre si, com um servidor PeerJS local. Rodam sobre o jogo **compilado**, igual ao publicado, porque o compilador de CSS pode mudar o resultado.
- **Manual:** arte, som, celular e redes de verdade.

## 2. Regras

| Teste | Regra | Cenário e resultado esperado |
|---|---|---|
| T-01 | R-01, R-02 | Frota tem 6 navios e 3 boias, somando 29 casas de navio e 32 no total |
| T-02 | R-03 | 10 mil frotas sorteadas: todas válidas |
| T-03 | R-04 | Navios encostados: aceitos. Sobrepostos ou fora do tabuleiro: recusados |
| T-04 | R-05, R-06 | Prazo zera com peça na mão: volta à última posição válida e fica pronto |
| T-05 | R-07 | Mesmos números geram o mesmo sorteio nos dois lados; a revanche inverte |
| T-06 | R-08 | Turno 1 com 6 ordens: aceito |
| T-07 | R-09, R-10 | Porta-Aviões e Cruzador usam especiais na mesma salva: aceito. Duas ordens do mesmo navio: recusado |
| T-08 | R-11 | Tempo zera com 2 miras e 1 especial sem alvo: 2 ordens saem. Sem mira: `ordens` vazio e a vez passa |
| T-09 | R-12 | Ordens embaralhadas são resolvidas do maior para o menor navio |
| T-10 | R-13 | Após um acerto, casa vizinha pode ser atingida no turno seguinte do mesmo jogador |
| T-11 | R-14, R-15 | Ataque padrão em casa já atingida: recusado. Artilharia sobre casa atingida: ignora só essa casa |
| T-12 | R-16 | Corveta com 2 acertos: afunda e aparece em `afundados`. Com 1: só `acerto` |
| T-13 | R-17 | Boia no canto A1: identificada só após A2 e B1 serem atingidas |
| T-14 | R-18 | Navio com 950 que ganha 200 fica com 1000. Especial sem energia: recusado |
| T-15 | R-19 | Passar o turno dá +75 a cada navio vivo e nada aos afundados |
| T-16 | R-20, R-21 | Primeiro acerto em navio ou boia: +200. Segundo no mesmo navio: +75 |
| T-17 | R-22 | Ganho por casa atingida: 83, 200, 250, 333, 333, 500 |
| T-18 | R-23 | Água na diagonal de um navio: +20. A 2 casas: 0 |
| T-19 | R-24, R-25 | Tiro no escudo não dá energia. `resultado` nunca contém energia |
| T-20 | R-26, R-27 | `CRUZ21` tem 21 casas e `DISCO37` tem 37. Centradas em A1, sobram 8 e 13 |
| T-21 | R-28 | Linha 1x8 mirada na borda é deslocada e mantém 8 casas |
| T-22 | R-29 | Ordem de impacto: centro primeiro; empates por linha e coluna |
| T-23 | R-30, R-32, R-33 | Atingem 8, 4 e 9 casas |
| T-24 | R-31 | Pulso no turno 7: o mesmo jogador ataca no 9, e o rival não ganha +75 pelo turno perdido |
| T-25 | R-34 | Cargas sobre Submarino e Cruzador: só o Submarino sofre; casas vazias não são marcadas |
| T-26 | R-35, R-39 | Submarino na área: Radar não marca, Sonar marca. Nenhum informa o tipo |
| T-27 | R-36 | Semente fixa gera sempre as mesmas casas. Em 10 mil sementes, a média fica entre 29% e 31% |
| T-28 | R-37 | Míssil só em água: a Fragata é revelada assim mesmo |
| T-29 | R-38 | Torpedo passa por boia e destroços, para no primeiro navio vivo e fura o escudo |
| T-30 | R-38 | Linha sem navios: `parouEm` nulo e nenhuma casa marcada como atingida |
| T-31 | R-40 | Artilharia Pesada (9 casas) sobre o escudo: 5 absorvidos e 4 passam, na ordem da R-29 |
| T-32 | R-40 | Escudo sobre a Corveta: recusado. Segundo escudo: cancela o primeiro |
| T-33 | R-41 | Uma casa do Porta-Aviões na área: peça inteira revelada. Submarino: não aparece |
| T-34 | R-42 | Sexto navio afundado encerra, mesmo com boias intactas |
| T-35 | R-43, R-44 | Desistir encerra. Três turnos seguidos vazios por tempo liberam o encerramento ao rival, sem forçar |

## 3. Protocolo

| Teste | Cenário e resultado esperado |
|---|---|
| T-40 | 300 partidas automáticas até o fim: os dois lados terminam com o mesmo estado e a conferência correta |
| T-41 | Mensagens repetidas: nenhum efeito é aplicado duas vezes |
| T-42 | 300 partidas com quedas e recargas em pontos aleatórios do turno, inclusive entre `ataque` e `resultado`: a partida é retomada igual (R-45) |
| T-43 | Página recarregada durante a vez: o prazo não reinicia |
| T-44 | Frota trocada após o `lacre`, ou `agua` no lugar de `acerto`: a conferência aponta o turno, ou a frota trocada |
| T-45 | Mensagens inválidas, enormes, fora do turno ou com nome em HTML: recusadas ou exibidas como texto |
| T-46 | Terceiro jogador na sala: `recusa`. Versões diferentes: `recusa` com aviso para recarregar |
| T-47 | Inspeção de tudo o que foi enviado antes de `revelar`: nenhuma posição não descoberta aparece |

## 4. Navegador

- **T-50** Criar sala, entrar pelo link, posicionar, jogar até o fim e pedir revanche.
- **T-51** Fechar e reabrir uma das abas no meio da partida.
- **T-52** Deixar o tempo zerar com e sem miras.
- **T-53** Partida completa só pelo teclado.
- **T-54** Vista plana em tela de 360 px: mirar, ajustar na lupa e fixar.
- **T-68** Ao mirar, o tracejado liga o navio ao alvo; e o tiro aparece mesmo com as animações do sistema desligadas, a menos que se desligue no jogo.
- **T-55** Com animação, o resultado só aparece quando o tiro cai.
- **T-56** Os 12 especiais em uma partida real, com recarga no meio e conferência certa.
- **T-58** Na vista isométrica, clicar em qualquer parte visível de uma peça, até no mastro, escolhe essa peça.
- **T-59** Arrastar nas duas vistas: a peça segue o ponteiro mesmo fora da grade, gira no caminho e nunca sobrepõe outra.
- **T-60** Escolher e clicar em casa livre move; clicar de novo na peça gira.
- **T-63** Nas duas vistas, cada peça fica exatamente sobre as próprias casas.
- **T-61, T-62** (Vitest) Conversão entre tela e casa, e busca da vaga mais próxima.
- **T-57** Verificação automática de acessibilidade em todas as telas, no computador e no celular.
- **T-64** Os símbolos escolhidos aparecem dos dois lados e continuam após recarregar.
- **T-65** Um clique pula a animação e mostra o resultado.
- **T-66** Segurar o dedo abre a lupa; soltar escolhe a casa do centro.
- **T-69** Os painéis mostram o casco ferido, o ataque em uso e o que falta para cada especial, sem passar da altura da janela.
- **T-70** No ataque os painéis saem, a tela treme no acerto e o navio atingido continua na vista certa até o tiro cair.
- **T-71** (Vitest) Acerto sacode mais que disparo, água não sacode, e a salva mais longa, com a passagem da câmera, cabe na folga do relógio.
- **T-72** A câmera vai de uma baía à outra sem voltar nem saltar, e os painéis só aparecem quando ela chega.
- **T-73** Os navios balançam sem sair da casa, e desligar as animações para tudo.
- **T-67** Os sons saem de fato após o primeiro gesto; o mudo cala tudo e é lembrado.

## 5. Manual, antes de cada versão

- Duas casas diferentes, com Wi-Fi nos dois lados.
- Um lado no 4G: conecta ou mostra o aviso correto em 20 s.
- Celular Android e iPhone reais.
- Casas e marcadores legíveis sobre a pintura, inclusive em escala de cinza.

## 6. Pronto para lançar quando

1. Todos os testes automáticos passam no GitHub Actions.
2. Dois amigos terminam 5 partidas seguidas sem erro.
3. Uma pessoa que nunca jogou faz a primeira salva sem ajuda em até 2 minutos.
