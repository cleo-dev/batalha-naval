# 04 · Multiplayer P2P

## 1. Princípios

1. **Cada navegador guarda a própria frota.** Ela nunca é enviada durante a partida, só o resultado dos tiros.
2. **Quem defende resolve.** O atacante manda a salva; o defensor calcula e responde.
3. **Tudo é conferido no fim.** Os dois revelam as frotas e cada navegador refaz a partida.
4. **Salvar antes de enviar.** Assim, recarregar a página não perde nem repete jogadas.

## 2. Convite

1. Quem cria a partida é o **anfitrião**. O jogo gera um código aleatório de 16 caracteres.
2. O link é `https://<usuario>.github.io/<repositorio>/#sala=<codigo>`.
3. O anfitrião se registra no PeerJS como `batalha-naval-<codigo>` e espera com a página aberta.
4. O **convidado** abre o link, escreve o próprio nome e confirma a entrada. Os nomes são trocados ao conectar.
5. A sala fica presa ao primeiro convidado confirmado. Um terceiro recebe `recusa` com o motivo "sala cheia".

O link é a chave da sala: quem o tiver pode entrar enquanto houver vaga.

## 3. Formato das mensagens

Texto JSON, em canal confiável e ordenado:

```json
{ "v": 4, "seq": 12, "tipo": "ataque", "dados": { } }
```

- `v`: versão do protocolo. Versões diferentes geram `recusa` com o pedido de recarregar a página.
- `seq`: número da mensagem de jogo, contado por jogador. Repetida é ignorada; se faltar alguma, ela é pedida de novo.
- `ola`, `recusa`, `sinal` e `retomar` são mensagens de conexão: levam `seq` 0 e não são guardadas.
- O número secreto de quem defende sai do sal da frota, lacrado no início: `SHA-256("turno:" + turno + ":" + sal)`. Não há troca extra por turno, e a conferência final prova que ele não foi escolhido depois.

| Tipo | Quem envia | Conteúdo |
|---|---|---|
| `ola` | Ambos | Nome, identificador e, se houver, símbolo do jogador (0 a 7), no campo `retrato`. Valor inválido é ignorado |
| `recusa` | Anfitrião | Motivo |
| `lacre` | Ambos | Lacre da frota e lacre do sorteio |
| `sorteio` | Ambos | Número secreto do sorteio |
| `ataque` | Atacante | Turno, ordens, número do atacante, se foi por tempo |
| `resultado` | Defensor | Turno, efeito de cada ordem, número secreto do turno |
| `desistir` | Ambos | Motivo: desistência, inatividade (R-44) ou queda (R-45) |
| `revelar` | Ambos | Frota, sal e posições dos escudos |
| `revanche` | Ambos | Pedido ou aceite |
| `retomar` | Ambos | Quantas mensagens de jogo já recebeu |
| `sinal` | Ambos | A cada 5 s: hora do envio e se é resposta |

## 4. Uma partida, passo a passo

```
Anfitrião                                Convidado
   |<--------------- ola ----------------->|
   |          (posicionamento, 90 s)       |
   |<-------------- lacre ---------------->|   frotas travadas
   |<------------- sorteio --------------->|   define quem começa
   |                                       |
   |-------------- ataque ---------------->|   turno 1: anfitrião ataca
   |<------------ resultado ---------------|
   |<------------- ataque -----------------|   turno 2: convidado ataca
   |                 ...                   |
   |<------------- revelar --------------->|
   |        (cada lado confere sozinho)    |
```

Exemplo de `ataque`:

```json
{
  "turno": 7,
  "porTempo": false,
  "numero": "9f2c...",
  "ordens": [
    { "navio": "porta_avioes", "acao": "bombardeio",
      "casa": { "l": 3, "c": 6 }, "giro": "v" },
    { "navio": "corveta", "acao": "padrao",
      "casa": { "l": 9, "c": 2 } }
  ]
}
```

Exemplo de `resultado`:

```json
{
  "turno": 7,
  "numero": "41ab...",
  "efeitos": [
    { "navio": "porta_avioes",
      "casas": [ { "l": 3, "c": 6, "estado": "acerto", "primeiro": true },
                 { "l": 4, "c": 6, "estado": "agua" } ],
      "afundados": [] }
  ],
  "boias": [],
  "fim": false
}
```

Campos de cada ordem: `giro` (`h` ou `v` no Bombardeio; sentido da corrida no Torpedo), `fragata` (posição entregue pelo Míssil) e `lacre` (posição do Escudo). `casa` é `null` no Pulso e no Escudo.

Campos opcionais de cada efeito:

- `detectadas`: casas marcadas por Radar e Sonar.
- `revelados`: peças inteiras vistas pelo Satélite.
- `parouEm`: casa em que o Torpedo explodiu, ou `null`.
- `escudoQuebrou`: verdadeiro quando o quinto tiro foi absorvido.

`primeiro` permite ao atacante calcular a própria energia (R-20). `boias` lista as que passaram a ser identificadas (R-17).

**Pulso (R-31):** o turno seguinte é consumido sem troca de mensagens. Se o Pulso foi no turno 7, o 8 é pulado e o mesmo jogador ataca no 9.

**Escudo (R-40):** a ordem leva só um lacre da posição. O rival sabe que existe um escudo, não onde.

**Míssil (R-37):** a ordem leva a posição real da Fragata em `revelado`.

## 5. Lacres e sorteios

**Lacre** é um SHA-256 do conteúdo mais um sal aleatório de 32 bytes, com o sal gerado pela Web Crypto do navegador. O SHA-256 é próprio e síncrono, conferido contra o do Node nos testes. Ele prova depois o que foi escolhido antes, sem revelar nada na hora.

- **Frota:** `SHA-256(JSON canônico da frota + sal)`. No JSON canônico, as peças vão em ordem alfabética de `id`, com campos na ordem `id`, `l`, `c`, `o` e sem espaços.
- **Quem começa:** cada um lacra um número e depois o revela. O primeiro bit de `SHA-256(númeroAnfitrião + númeroConvidado + "inicio")` decide: 0 anfitrião, 1 convidado.
- **Foguetes:** a semente é `SHA-256(número do atacante + número do defensor)`. O do defensor já estava definido pelo sal lacrado no início, e o atacante envia o seu sem conhecer o outro. Nenhum dos dois controla o sorteio.
- **Uso da semente:** para cada casa, na ordem da R-29, tomar 4 bytes de `SHA-256(semente + contador)` como inteiro e dividir por 2³². Abaixo de 0,30, a casa é atingida.

## 6. Relógio

- O jogador da vez controla o próprio prazo, guardado como **horário final**, não como contagem. Aba em segundo plano ou página recarregada não dá tempo extra.
- Cada turno tem 13 s de folga antes dos 60, para a cena de combate e a passagem da câmera terminarem.
- Ao zerar, o navegador envia `ataque` com `porTempo: true` e as ordens já miradas. Sem nenhuma, `ordens` vai vazio e a vez passa (R-11).
- O rival mostra o tempo estimado. Se nada chegar em 75 s, exibe "aguardando rival"; só trata como queda se o `sinal` também parar.

## 7. Queda e retorno

- **Queda:** 15 s sem `sinal` ou canal fechado. A partida pausa e o relógio do turno congela.
- **Retorno:** o convidado tenta religar após 1, 2, 4 e 8 s, e depois a cada 8 s. O anfitrião tenta recuperar o mesmo código. O PeerJS pode responder `unavailable-id` por alguns instantes; basta insistir.
- Ao voltar, os dois trocam `retomar` e reenviam o que faltou.
- A mesma sala não abre em duas abas do mesmo navegador: a segunda espera a primeira fechar.
- **Prazo:** cada jogador tem 3 minutos somados de ausência por partida. Depois disso, o rival pode vencer ou continuar esperando.
- **Página recarregada:** a partida é lida do `localStorage`, na chave `batalha-naval:sala:<codigo>`, apagada após 24 h.
- Se os dois fecharem a página, a partida só continua quando ambos reabrirem o mesmo link nos mesmos navegadores.

## 8. Trapaça: o que é e o que não é coberto

| Tentativa | Situação |
|---|---|
| Ver a frota do rival no próprio navegador | Impedida: a frota não chega até ele |
| Mudar a frota depois de lacrar | Detectada no fim |
| Mentir no resultado de um tiro | Detectada no fim |
| Usar especial sem energia, ou com navio afundado | Navio afundado: recusado na hora. Energia: detectada no fim |
| Manipular o sorteio dos Foguetes | Impedida |
| Alterar o próprio relógio | Não coberta |
| Sair antes de revelar | Partida marcada como "não conferida" |

Detectar não é impedir. Para partidas entre amigos, é suficiente.

Toda mensagem recebida é validada antes do uso: tipo, tamanho máximo de 64 KB, limites do tabuleiro e turno esperado. Nomes são exibidos como texto puro, nunca como HTML.

## 9. Limites do P2P

- **Rede:** alguns pares de redes, como certas conexões 4G e corporativas, não aceitam conexão direta. O PeerJS [encerrou o relay (TURN) gratuito](https://www.github.com/peers/peerjs/issues/1182), embora o endereço ainda conste na configuração padrão; não contar com ele. Se falhar em 20 s, o jogo explica e sugere trocar de rede.
- **PeerJS público:** é gratuito e sem garantia de disponibilidade. Se cair, não dá para iniciar nem retomar partidas, mas as já conectadas continuam. O endereço é configurável, para migrar para um servidor próprio.
- **Privacidade:** em P2P, cada jogador pode descobrir o endereço IP do outro. O jogo é para amigos, então a tela não repete isso.
- **Plano B:** contratar um TURN ou trocar `src/rede/conexao.ts` por um servidor. As regras e o protocolo não mudam.
