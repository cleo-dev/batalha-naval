# 01 · Regras

Fonte da verdade das regras. O código em `src/regras/` implementa este documento, e cada regra tem um código (`R-01`) citado pelos testes em [05-testes.md](05-testes.md).

**Origem de cada regra**

- **[O]** original: está na [página oficial](https://www.megajogos.com.br/mega-batalha-naval-online/regras) ou foi vista no jogo.
- **[A]** adaptada de 4 jogadores para 1v1, ou por decisão nossa.
- **[C]** a calibrar: valor proposto por nós, para ajustar jogando.

## 1. Peças e tabuleiro

- **R-01 [O]** Cada jogador tem um tabuleiro de 14x14. Linhas vão de A a N, colunas de 1 a 14. No código, `l` e `c` vão de 0 a 13.
- **R-02 [O]** Cada jogador tem 6 navios e 3 boias:

| Peça | `id` | Tamanho | Casco |
|---|---|---|---|
| Porta-Aviões | `porta_avioes` | 2x6 | 12 |
| Cruzador | `cruzador` | 1x5 | 5 |
| Destroyer | `destroyer` | 1x4 | 4 |
| Fragata | `fragata` | 1x3 | 3 |
| Submarino | `submarino` | 1x3 | 3 |
| Corveta | `corveta` | 1x2 | 2 |
| Boia (três) | `boia_1` a `boia_3` | 1x1 | 1 |

## 2. Posicionamento

- **R-03 [O]** As peças começam em posições aleatórias válidas. O jogador pode mover e girar cada uma.
- **R-04 [O]** Peças não podem se sobrepor nem sair do tabuleiro. **Podem encostar**, inclusive na diagonal.
- **R-05 [O]** O prazo é de 90 s. Ao zerar, a disposição atual vale e o jogador fica pronto. Uma peça que esteja sendo arrastada volta à última posição válida.
- **R-06 [A]** O botão "Pronto" fica sempre ativo. No original ele só libera após mexer em um navio.

## 3. Turno

- **R-07 [A]** Um sorteio define quem começa. Na revanche, começa quem não começou a anterior.
- **R-08 [A]** Não há limite no primeiro turno: todos os navios vivos podem agir em qualquer turno. (Até a versão 3, quem começava atirava com 3 navios; retirado depois de jogar.)
- **R-09 [O]** Em cada turno, cada navio vivo faz **uma** ação: ataque padrão, um especial ou nada. Navios diferentes podem usar especiais no mesmo turno. Boias não agem.
- **R-10 [O]** O jogador mira tudo e depois dispara a salva inteira com "Atirar". Só então vê os resultados.
- **R-11 [A]** O turno dura **60 s**. Ao zerar:
  - as ações já miradas são disparadas;
  - um navio com especial escolhido, mas sem alvo, não atira;
  - se nada foi mirado, o turno acaba e a vez passa ao rival. A partida continua.
- **R-12 [O]** A salva é resolvida do maior navio para o menor: Porta-Aviões, Cruzador, Destroyer, Fragata, Submarino, Corveta. O empate entre Fragata e Submarino foi decidido por nós.
- **R-13 [A]** Não existe o bloqueio das 8 casas vizinhas. No original ele dura até a vez voltar a quem acertou, o que não teria efeito no 1v1.

## 4. Tiros

- **R-14 [O]** Cada casa atingida responde `agua`, `acerto` ou `escudo`. Um `acerto` **não** diz qual navio foi atingido.
- **R-15 [A]** O ataque padrão atinge uma casa e só pode mirar casa ainda não atingida. Especiais podem cobrir casas já atingidas, que são ignoradas.
- **R-16 [O]** O navio afunda quando todas as suas casas são atingidas. O rival vê então o nome e a posição dele, e o placar é atualizado.
- **R-17 [O]** Uma boia atingida responde `acerto`, igual a um navio. Ela só é identificada quando todas as casas vizinhas na horizontal e na vertical, dentro do tabuleiro, já tiverem sido atingidas.

## 5. Energia

- **R-18 [O]** Cada navio tem energia própria, de 0 a 1000, e começa com 0. O que passar de 1000 se perde. O custo do especial é pago ao disparar.
- **R-19 [O]** Navio vivo que não atira no turno: **+75**.
- **R-20 [O/C]** Navio que acerta uma casa:
  - **+200** se for o primeiro acerto naquela peça [O];
  - **+75** nos demais acertos [C]. O original dá de 50 a 100, sem explicar o critério.
- **R-21 [A]** Boias contam como navio na R-20. Se rendessem menos, a energia revelaria a isca.
- **R-22 [O]** Navio atingido ganha **1000 ÷ casco** por casa, arredondado para baixo: 83, 200, 250, 333, 333 e 500, na ordem da tabela da R-02.
- **R-23 [C]** Tiro que cai na água a até 1 casa de um navio vivo, contando diagonais, dá **+20** a esse navio. O original só diz que o valor varia.
- **R-24 [A]** Tiro absorvido por escudo não dá energia a ninguém. Navio afundado perde toda a energia.
- **R-25 [A]** A energia de cada navio é secreta para o rival.

## 6. Áreas de efeito

- **R-26** Formatos usados pelos especiais:

```
CRUZ21 (5x5 sem os cantos)    DISCO37 (linhas de 3,5,7,7,7,5,3)
  . # # # .                     . . # # # . .
  # # # # #                     . # # # # # .
  # # X # #                     # # # # # # #
  # # # # #                     # # # X # # #
  . # # # .                     # # # # # # #
                                . # # # # # .
                                . . # # # . .
```

- **R-27 [A]** `CRUZ21`, `DISCO37` e a explosão 3x3 do Torpedo: casas fora do tabuleiro são ignoradas.
- **R-28 [A]** Áreas 2x2, 3x3 da Artilharia Pesada, 3x3 do Escudo e a linha 1x8 são deslocadas para caber inteiras no tabuleiro.
- **R-29 [O/A]** Especiais atingem do centro para as bordas [O]. Empates seguem linha e depois coluna [A]. A ordem importa porque o escudo quebra no meio da salva.

## 7. Especiais

| Código | Navio | Especial (`acao`) | Custo [O] | Efeito |
|---|---|---|---|---|
| **R-30** | Porta-Aviões | Bombardeio Linear (`bombardeio`) | 250 | Atinge 8 casas em linha, girável [O] |
| **R-31** | Porta-Aviões | Pulso Eletromagnético (`pulso`) | 1000 | O rival perde o próximo turno [A] |
| **R-32** | Cruzador | Artilharia (`artilharia`) | 50 | Atinge 2x2 [O] |
| **R-33** | Cruzador | Artilharia Pesada (`artilharia_pesada`) | 500 | Atinge 3x3 [O] |
| **R-34** | Destroyer | Cargas de Profundidade (`cargas`) | 300 | `DISCO37`, só atinge submarino [O] |
| **R-35** | Destroyer | Radar (`radar`) | 1000 | `DISCO37`, detecta navios e boias, exceto submarino [O]; tamanho [C] |
| **R-36** | Fragata | Foguetes (`foguetes`) | 400 | `DISCO37`, cada casa tem 30% de chance; tamanho e chance [C] |
| **R-37** | Fragata | Míssil Balístico (`missil`) | 750 | Atinge toda a `CRUZ21` e revela a posição da Fragata [O]; tamanho [C] |
| **R-38** | Submarino | Torpedo (`torpedo`) | 400 | Corre em linha reta e explode em 3x3 [O] |
| **R-39** | Submarino | Sonar (`sonar`) | 800 | `CRUZ21`, detecta qualquer peça, inclusive submarino [O]; tamanho [C] |
| **R-40** | Corveta | Escudo (`escudo`) | 600 | Protege 3x3 do próprio campo e absorve 5 tiros [O] |
| **R-41** | Corveta | Satélite Espião (`satelite`) | 900 | `CRUZ21`, revela peça e posição exata, exceto submarino [O] |

### Detalhes

- **R-31 Pulso:** no original dura 2 rodadas; aqui, 1. O turno perdido não rende o bônus da R-19. Escudos continuam ativos.
- **R-34 Cargas:** casas sem submarino não são marcadas nem contam como atingidas. O escudo só absorve nas casas em que há submarino.
- **R-35 Radar e R-39 Sonar:** marcam as casas ocupadas dentro da área, sem dizer que peça é. Não causam dano. Peças afundadas não aparecem.
- **R-36 Foguetes:** a página oficial fala em 50% por casa e a dica dentro do jogo em 30%. Adotamos 30%. Casas não sorteadas não são marcadas.
- **R-37 Míssil:** a Fragata é revelada mesmo que o míssil erre tudo.
- **R-38 Torpedo:**
  - o jogador escolhe um dos 4 lados do tabuleiro inimigo e uma das 14 linhas ou colunas;
  - para na primeira casa de um navio não afundado, mesmo que essa casa já tenha sido atingida;
  - ignora boias no caminho e navios afundados;
  - a explosão ignora escudos e atinge boias normalmente;
  - se não achar navio, sai do tabuleiro. O caminho livre é informado, mas não conta como atingido.
- **R-40 Escudo:**
  - não pode cobrir nenhuma casa da própria Corveta;
  - só um por vez: lançar outro cancela o anterior;
  - cada casa atingida gasta 1 dos 5 tiros. O sexto da mesma salva já passa;
  - a casa protegida não é marcada como atingida e pode ser mirada de novo;
  - continua ativo se a Corveta afundar [C];
  - o rival é avisado de que há um escudo, mas não de onde.
- **R-41 Satélite:** basta uma casa da peça estar na área para ela ser revelada inteira.

## 8. Fim da partida

- **R-42 [O]** Vence quem afundar os 6 navios do rival. Boias não contam. Não há empate, pois só um jogador atira por vez.
- **R-43 [A]** O jogador pode desistir a qualquer momento, com confirmação.
- **R-44 [A]** Se um jogador passar 3 turnos seguidos por tempo sem mirar nada, o rival **pode** encerrar e vencer, ou continuar esperando.
- **R-45 [A]** Queda de conexão segue o prazo definido em [04-multiplayer.md](04-multiplayer.md#7-queda-e-retorno).

## 9. O que calibrar primeiro

Todos os valores [C] ficam em `src/regras/constantes.ts`. Observar nas primeiras partidas:

1. Duração: a meta é de 10 a 15 minutos.
2. Foguetes: em média, 11 das 37 casas por 400 de energia. Pode estar barato demais.
3. Vantagem de quem começa: sem o limite antigo da R-08, ela é maior. O sorteio e a revanche alternada compensam entre partidas; se passar de 55% das vitórias em 40 partidas ou mais, pensar em outra compensação, como energia inicial para o segundo.
4. Radar: custa mais que o Satélite e informa menos por casa. Só compensa se a área for bem maior.
