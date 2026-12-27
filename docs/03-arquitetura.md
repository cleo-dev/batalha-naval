# 03 · Arquitetura

## 1. Visão geral

```
 Navegador do jogador A                       Navegador do jogador B
+-----------------------+                    +-----------------------+
| tela                  |                    | tela                  |
| partida               |   WebRTC direto    | partida               |
| regras   (frota A)    |<==================>| regras   (frota B)    |
| rede                  |                    | rede                  |
+-----------+-----------+                    +-----------+-----------+
            |        só para se encontrarem              |
            +------------> PeerJS (público) <------------+

 GitHub Pages entrega os arquivos do site aos dois.
```

Não há servidor de jogo, banco de dados nem cadastro.

## 2. Decisões

| Decisão | Escolha | Motivo |
|---|---|---|
| Linguagem | TypeScript | Mesmas regras e tipos em todo o projeto |
| Construção | Vite | Gera site estático, pronto para o Pages |
| Arte | Modelos em `arte/`, renderizados com three.js e filtrados como pintura a óleo | Navios, porto e grade na mesma projeção; three.js não vai para o site |
| Tabuleiro | Grade em HTML, inclinada por CSS na vista isométrica | Mira, teclado e leitor de tela funcionam igual nas duas vistas |
| Painéis e textos | HTML e CSS, sem framework | Poucas telas; texto nítido e acessível |
| Conexão | PeerJS sobre WebRTC | Resolve o encontro entre navegadores |
| Testes | Vitest e Playwright | Regras isoladas e partida real com dois navegadores |
| Hospedagem | GitHub Pages | Pedido do projeto |

Versões publicadas em 26/12/2026, como ponto de partida: Vite 8.4.6, PeerJS 1.5.5, Vitest 5.1.2, Playwright 1.66.1, TypeScript 7.1.2. Confirmar a compatibilidade entre elas na criação do projeto e fixá-las no `package-lock.json`.

## 3. Pastas

```
/
├─ docs/                    esta documentação
├─ public/
│  └─ arte/                 imagens WebP geradas por npm run arte
├─ src/
│  ├─ regras/               funções puras, sem tela nem rede
│  │  ├─ constantes.ts      todos os números do 01-regras
│  │  ├─ pecas.ts           tamanhos, casas ocupadas, frota válida
│  │  ├─ salva.ts           ordens, resultado e o que cada lado enxerga
│  │  ├─ areas.ts           formatos e ordem de impacto dos especiais
│  │  ├─ energia.ts         ganhos e custos
│  │  └─ auditoria.ts       refaz a partida e confere
│  ├─ partida/
│  │  ├─ estado.ts          estado = mensagens aplicadas em ordem
│  │  └─ partida.ts         miras, prazos, gravação e reenvio
│  ├─ rede/
│  │  ├─ conexao.ts         único arquivo que conhece o PeerJS
│  │  ├─ protocolo.ts       formatos e validação das mensagens
│  │  ├─ sala.ts            código, link e memória local
│  │  └─ lacre.ts           SHA-256, sal e números secretos
│  ├─ tela/
│  │  ├─ tabuleiro.ts       grade isométrica e plana
│  │  ├─ navios.ts          qual imagem usar para cada peça
│  │  ├─ projecao.ts        do tabuleiro para a tela
│  │  ├─ disparos.ts        tempos da salva, tracejado e impactos
│  │  ├─ cena.ts            navios que atacam, fumaça, explosões e tremor
│  │  ├─ perfil.ts          câmera dos navios de lado, dividida com arte/
│  │  ├─ miniatura.ts       desenho da área de cada ataque
│  │  ├─ som.ts             sons de src/sons ou sintetizados, mar e volume
│  │  ├─ lupa.ts            ampliação ao segurar o dedo
│  │  ├─ ajuda.ts           "Como jogar", com áreas tiradas das regras
│  │  ├─ retratos.ts        símbolos dos jogadores
│  │  ├─ mar.ts             água em movimento atrás da página (WebGL)
│  │  ├─ transicao.ts       câmera e fusão entre telas
│  │  └─ sala, posicionamento, batalha, fim
│  ├─ sons/                 gravações que substituem os sons sintetizados
│  └─ main.ts
├─ testes/
│  ├─ regras/
│  ├─ rede/
│  └─ navegador/
└─ .github/workflows/publicar.yml
```

## 4. Quem pode depender de quem

- O estado nunca é guardado pronto: a partida grava a lista de mensagens e a reaplica ao retomar.
- `regras` não importa nada de fora da própria pasta. Não usa relógio, `Math.random`, DOM nem rede.
- `partida` usa `regras` e fala com a rede por uma interface.
- `rede` não conhece a tela.
- `tela` lê o estado e envia intenções ("mirar", "atirar"). Nunca muda o estado direto.

Essa separação permite testar uma partida inteira sem navegador e, no futuro, trocar o P2P por um servidor mexendo só em `rede`.

## 5. Tipos centrais

```ts
type Casa = { l: number; c: number };              // 0 a 13
type Orientacao = 'h' | 'v';                       // h: ao longo das colunas
type NavioId = 'porta_avioes' | 'cruzador' | 'destroyer'
             | 'fragata' | 'submarino' | 'corveta';
type PecaId = NavioId | 'boia_1' | 'boia_2' | 'boia_3';
type Peca = Casa & { id: PecaId; o: Orientacao };  // casa do canto superior esquerdo

type Acao = 'padrao' | 'bombardeio' | 'pulso' | 'artilharia' | 'artilharia_pesada'
          | 'cargas' | 'radar' | 'foguetes' | 'missil' | 'torpedo' | 'sonar'
          | 'escudo' | 'satelite';

type Lado = 'norte' | 'sul' | 'leste' | 'oeste';
type Alvo =
  | { tipo: 'casa'; casa: Casa; o?: Orientacao }    // o: só no bombardeio
  | { tipo: 'torpedo'; lado: Lado; indice: number } // 0 a 13
  | { tipo: 'oculto'; lacre: string }               // escudo
  | { tipo: 'nenhum' };                             // pulso

type Ordem = { navio: NavioId; acao: Acao; alvo: Alvo; revelado?: Peca }; // revelado: míssil
```

## 6. Fases da partida

```
inicio -> conectando -> posicionando -> sorteando -> meu_turno <-> turno_rival
                                                          \          /
                                                          conferindo -> fim -> (revanche) posicionando

Qualquer fase após a conexão <-> reconectando -> fim
```

## 7. Publicação

- O repositório precisa ser **público** para usar o Pages no plano gratuito.
- Endereço: `https://<usuario>.github.io/<repositorio>/`. O Vite precisa de `base: '/<repositorio>/'`.
- A sala vai depois do `#` no link, então não exige rota no servidor nem aparece nos registros dele.
- `publicar.yml`, a cada envio para `main`: instala, verifica tipos, roda os testes, constrói e publica. Se um teste falhar, não publica.
- A publicação usa as ações oficiais do Pages, com permissões `pages: write` e `id-token: write` ([documentação](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)).
- [Limites do Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits): site de até 1 GB e 100 GB de tráfego por mês. Com 4 MB por visita, são cerca de 25 mil primeiros carregamentos por mês.

## 8. Metas técnicas

- Navegadores: as duas últimas versões de Chrome, Edge, Firefox e Safari, inclusive no celular.
- 60 quadros por segundo no computador e 30 em celular intermediário.
- Primeiro carregamento de até 4 MB, com a tela inicial utilizável antes do fim das imagens.
- Nenhum rastreador ou script de terceiros.
