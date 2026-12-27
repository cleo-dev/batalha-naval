# 02 · Experiência e direção de arte

## 1. Conceito

Uma guerra pequena e cansada na baía de uma cidade portuária em ruínas. Neve derretida, lama, ferrugem, água cinza. Tudo parece pintado a óleo, com pinceladas grossas; a interface é a única coisa nítida.

**Nome, por enquanto:** *Batalha Naval*.

**Referência de estilo definida para o projeto**

> isometric oil painting, thick visible brushstrokes, muted grey-brown palette, decaying port city, slushy snow and mud, expressionist painted portraits, distorted smeared faces, halftone dot overlay, orange and teal UI accents

**Fora do estilo**

> clean cartoon, cel shading, bright saturated, pixel art, glossy 3D, anime

Nome, personagens, textos, sons e imagens são originais. Nada é copiado do MegaJogos nem de outros jogos com estética parecida.

## 2. Regra de ouro: pintura no mundo, nitidez na informação

O estilo é turvo, e batalha naval exige ler casas pequenas com precisão. Por isso:

- Cenário e navios são pintados. Grade, marcadores, símbolos dos jogadores, números e textos são vetoriais e nítidos.
- A água sob a grade tem pouco contraste. As pinceladas fortes ficam no cais, em volta do tabuleiro.
- A retícula de pontos cobre o cenário, **nunca** texto, grade ou marcadores.

## 3. Cores

| Token | Cor | Uso |
|---|---|---|
| `--carvao` | `#16130F` | Fundo da página, texto sobre botões coloridos |
| `--lama-escura` | `#2A2520` | Painéis |
| `--lama` | `#4A4138` | Bordas e áreas inativas |
| `--agua` | `#3B4142` | Base da água |
| `--papel` | `#E6DCC8` | Texto principal |
| `--neve-suja` | `#B8AE9E` | Texto secundário |
| `--laranja` | `#E8772E` | Ataque, acerto, urgência, botão principal |
| `--petroleo` | `#3FAFA6` | Seus navios, defesa, informação, energia |

Contraste calculado:

- `--papel`: 13,6 sobre carvão, 11,2 sobre lama-escura e 7,6 sobre água.
- `--neve-suja`: 8,5 sobre carvão e 6,9 sobre lama-escura.
- `--laranja` e `--petroleo`: acima de 5 sobre carvão e lama-escura, bons para texto. Sobre `--lama` e `--agua` ficam entre 3,4 e 3,9: ali, só em ícones e marcadores.

Laranja significa sempre "ataque" e petróleo sempre "defesa ou informação". Nenhuma informação depende só da cor.

## 4. Tipografia

- **Títulos e rótulos:** Barlow Condensed, peso 600, caixa alta com moderação.
- **Textos:** Libre Baskerville.
- **Números (relógio, energia):** Barlow Condensed com algarismos tabulares.

As fontes ficam hospedadas no próprio site. Conferir a licença de cada uma ao incluí-las.

## 5. Telas

1. **Início:** cena do porto, nome do jogador, escolha do símbolo (âncora, leme, farol, bússola, boia, sino, tridente ou onda), "Criar partida" e "Como jogar". Quem abre um link de convite vê "Entrar na partida".
2. **Sala de espera:** link com botão "Copiar convite", estado da conexão e o seu símbolo.
3. **Posicionamento:** seu tabuleiro grande, peças arrastáveis, "Girar", "Sortear", "Pronto" e relógio de 90 s.
4. **Batalha:** tela principal, descrita abaixo.
5. **Fim:** resultado, os dois tabuleiros revelados, conferência da partida, estatísticas e "Revanche".
6. **Como jogar:** regras resumidas e catálogo de especiais, também acessível durante a partida.

### Como posicionar

- Vale a peça que se vê, não a casa embaixo do ponteiro: em perspectiva, o navio cobre casas de trás.
- Arrastar move; a peça segue o ponteiro e as casas de destino ficam em petróleo (livre) ou laranja (ocupado).
- Solta sobre outra, ela vai para a vaga livre a até 2 casas; sem vaga, volta para onde estava.
- Clicar escolhe; clicar de novo, `R` ou botão direito gira no lugar. Com uma peça escolhida, clicar em casa livre a leva para lá.

### Batalha no computador

```
+---------------------------------------------------------------------+
| Retratos      SUA VEZ · resultado da última salva             0:42  |
+----------------+----------------------------------+-----------------+
| 1 Porta-Aviões |                                  | FROTA INIMIGA   |
|   casco 10/12  |        TABULEIRO INIMIGO         | na água/afundado|
|   energia 450  |        (isométrico, grande)      +-----------------+
| 2 Cruzador     |                                  | SEU TABULEIRO   |
|   ...          +----------------------------------+-----------------+
| 6 Corveta      | Atacando com CRUZADOR            | REGISTRO        |
|                | [Tiro][Artilharia][Pesada] ATIRAR| Vista · Desistir|
+----------------+----------------------------------+-----------------+
```

- **Sua frota, à esquerda:** cada navio aparece desenhado com as casas do casco por cima; casa atingida vira um X laranja. Os riscos na barra de energia marcam o custo dos especiais. No canto fica o alvo escolhido.
- **Ataques, embaixo:** só os do navio escolhido, com o desenho da área, o que fazem e o custo. A tarja diz a situação: laranja "Em uso", petróleo "Disponível" ou "Falta 120 de energia".
- **Frota inimiga, à direita:** quem afundou e quantos acertos estão em navios que ainda flutuam. Nunca diz qual navio foi atingido.

No turno do rival, os tabuleiros trocam de destaque: o seu cresce, para você ver onde os tiros caem.

### Como mirar

1. Escolher o navio no painel da esquerda ou no próprio tabuleiro.
2. Escolher a ação. O padrão é "Ataque padrão".
3. Passar o cursor: a área aparece antes de confirmar, com o contorno exato.
4. Clicar para fixar. O próximo navio sem alvo é selecionado sozinho.
5. Clicar em "Atirar", que mostra quantos navios têm alvo.

Cada mira fixada mostra o ícone do navio e pode ser desfeita com um clique. Botão direito ou `R` gira a área.

### Relógio

- 60 s, sempre visível. Aos 15 s fica laranja e pulsa; aos 5 s, toca um som.
- Aviso fixo a partir dos 15 s: "Ao zerar, 4 navios vão atirar" ou "Ao zerar, você passa a vez".

## 6. Celular

Em uma tela de 360 px, o tabuleiro isométrico deixa cada casa com cerca de 26x13 px: pequeno demais para o dedo. Por isso:

- **Vista plana** é o padrão no celular: grade reta vista de cima, com casas de cerca de 25 px e a mesma pintura.
- Tocar **seleciona** a casa e abre as setas de ajuste; um toque em "Fixar" confirma.
- Segurar o dedo abre uma **lupa** de 5x5 casas, que acompanha o dedo; soltar seleciona a casa do centro.
- Ao atirar, a página rola até o tabuleiro atingido.
- Pinça para zoom e arraste para mover.
- Um botão alterna entre os tabuleiros; a barra de navios vira carrossel.
- A vista plana também pode ser ligada no computador.

## 7. Marcadores

| Estado | Forma | Cor |
|---|---|---|
| Água | Círculo vazado | `--neve-suja` |
| Acerto | X grosso com fumaça | `--laranja` |
| Afundado | Destroços pintados e quadrado pequeno | `--laranja` |
| Escudo | Hexágono | `--petroleo` |
| Detectado (radar, sonar) | Losango com ponto | `--petroleo` |
| Caminho livre (torpedo) | Traço curto | `--neve-suja` |
| Boia identificada | Triângulo | `--neve-suja` |

## 8. Animação e som

- **Cena de combate:** ao atirar, os painéis somem e os navios que atacam entram grandes pela lateral, os seus pela esquerda e os do rival pela direita. Mostra só o tipo do navio, que a regra já torna público, nunca a posição.
- A salva sai em sequência, na ordem da R-12: de 3 a 9 s, conforme o número de tiros. Um clique pula.
- Cada navio ataca do seu jeito: canhão com clarão, fumaça e coice; aviões do Porta-Aviões; foguetes com rastro da Fragata e do Submarino; ondas de radar e sonar.
- Acerto explode, sacode a tela e clareia de leve (no máximo um clarão por tiro). Naufrágio explode casa por casa e sacode mais. Água levanta uma coluna. Navio em chamas continua soltando fumaça.
- **Uma costa só:** as suas águas ficam à esquerda e as do rival, mais frias, à direita. No fim de cada ataque há uma pausa para ver o resultado, e então a câmera desliza até o outro lado com a faixa "Sua vez" ou "Vez de Fulano". Os painéis só voltam quando ela chega. Clicar antecipa.
- **Entre telas:** a câmera se aproxima do porto no posicionamento, o mesmo mapa segue para a batalha, e no fim a cena escurece sobre o último naufrágio e se afasta. O resto troca com fusão.
- **Mar vivo:** água e gelo ondulam devagar, com cais e casas parados; navios e boias balançam cada um no seu ritmo, sem mexer na grade nem no clique. Sem placa de vídeo, ou se ela não der conta, a baía vira imagem fixa e o balanço para; a câmera e os tiros continuam.
- Ao mirar, um tracejado liga cada navio ao alvo, com os traços correndo no sentido do tiro. No ar, o caminho que falta aparece fraco, o percorrido fica forte, e o alvo e a área ficam marcados até o impacto.
- A animação informa, então aparece mesmo com `prefers-reduced-motion`. "Animações" em "Como jogar" desliga tudo, inclusive o mar e a câmera, e mostra o resultado na hora.
- Sons: mar e vento de fundo, disparo, água, impacto, naufrágio, radar, início da vez, alerta de tempo. Cada som usa o arquivo de mesmo nome em `src/sons/`, se houver; senão, é sintetizado em `src/tela/som.ts`. O mudo está em todas as telas da partida; na batalha, o volume fica em "Como jogar".

## 9. Acessibilidade

- Partida completa pelo teclado: setas movem a mira, `1` a `6` escolhem o navio, `Q W E` a ação, `R` gira, `Enter` fixa, `Ctrl+Enter` atira.
- Leitor de tela anuncia vez, tempo restante aos 15 s e resultados ("D7, acerto").
- Texto de no mínimo 16 px e alvos de toque de no mínimo 44 px, exceto as casas, que têm lupa.
- Foco visível em petróleo com contorno de carvão.

## 10. Produção da arte

### Lista de imagens

| Conjunto | Quantidade | Tamanho de origem |
|---|---|---|
| Cena do porto (início e fundo da batalha) | 2 | 2560x1440 |
| Textura de água, repetível | 1 | 1024x1024 |
| Navios e boia, em isométrico: intacto, avariado, destroços | 7 x 3 = 21 | até 1024x768, fundo transparente |
| Navios e boia, vistos de cima: intacto, avariado, destroços | 7 x 3 = 21 | até 1024x512, fundo transparente |
| Ilustração de cada especial | 12 | 768x512 |
| Textura de retícula, repetível | 1 | 256x256 |

- Projeção isométrica 2:1, casa de 128x64 px na origem. A segunda orientação do navio é a primeira espelhada; por isso a luz vem do alto, sem lado marcado.
- Entrega em WebP. Meta: até 4 MB no primeiro carregamento.

### Textos para gerar imagens

Base, no início de todos:

```
isometric oil painting, thick visible brushstrokes, muted grey-brown palette,
decaying port city, slushy snow and mud, halftone dot overlay
```

Negativo, em todos:

```
clean cartoon, cel shading, bright saturated, pixel art, glossy 3D, anime, text, watermark
```

Complementos:

- **Porto:** `wide view of a half-frozen harbour, rusted cranes, broken piers, low fog, empty calm water in the centre`
- **Navio:** `single rusted aircraft carrier, 2:1 isometric view, soft overhead light, isolated on plain flat background` (trocar o tipo de navio)
- **Avariado:** `same ship, burning deck, black smoke, torn hull`
- **Destroços:** `same ship broken apart, half sunk, oil on water`

Gerar primeiro **um navio e a água** e testar juntos na tela. Só produzir o resto depois de aprovar. O fundo transparente é recortado à parte, e a retícula é aplicada pelo jogo, não na imagem do navio, para não borrar em tamanhos pequenos.

**Como foi feito:** os textos acima ficaram como alternativa. A arte em uso é gerada pelo próprio projeto com `npm run arte`: navios e porto são modelos 3D repintados por filtro, e `mar.webp` é a máscara que diz o que se mexe na baía. Os símbolos dos jogadores são desenhos chapados em `src/tela/retratos.ts`. Em vez de uma versão avariada de cada navio, o fogo aparece na casa atingida.
