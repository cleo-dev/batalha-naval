# 06 · Roteiro

Cada etapa termina com algo jogável ou verificável. Só avançar quando o critério for cumprido.

## Etapa 0 · Preparação

- [x] Escolher o nome e o repositório: Batalha Naval, `batalha-naval`.
- [x] Criar o repositório público e a estrutura do [03-arquitetura.md](03-arquitetura.md).
- [x] Configurar testes e publicação automática.

**Pronto quando:** uma página vazia estiver no ar pelo GitHub Pages.

## Etapa 1 · Prova de conexão

Vem cedo porque é o maior risco do projeto.

- [x] Criar sala, entrar pelo link e trocar mensagens.
- [x] Testar a conexão em partida real, sem problemas (confirmado em 26/12/2026).
- [ ] Testar com um lado no 4G.

**Pronto quando:** dois amigos em redes diferentes se conectarem. Se falhar com frequência, decidir pelo TURN ou por um servidor antes de seguir.

## Etapa 2 · Batalha clássica online

- [x] Regras R-01 a R-17 e R-42 a R-45, só com ataque padrão.
- [x] Turno de 60 s, lacre da frota, retorno após queda e conferência final.
- [x] Telas com peças provisórias, pintadas por código.

**Pronto quando:** uma partida completa terminar online e T-01 a T-13, T-34, T-35 e T-40 a T-47 passarem.

## Etapa 3 · Teste de estilo

Pode andar junto com a etapa 2.

- [x] Produzir um navio, um retrato e a textura de água.
- [x] Montar o tabuleiro isométrico e a vista plana, ainda com peças provisórias.
- [x] Navios, destroços e porto modelados em 3D e pintados pelo próprio projeto (`npm run arte`).
- [x] Tiros com trajetória pontilhada e impacto.

**Pronto quando:** você aprovar o visual e as casas continuarem legíveis no celular.

## Etapa 4 · Energia e especiais

- [x] Energia (R-18 a R-25) e áreas (R-26 a R-29).
- [x] Ataques: Artilharia, Artilharia Pesada, Bombardeio, Foguetes, Míssil, Cargas e Torpedo.
- [x] Informação: Radar, Sonar e Satélite.
- [x] Escudo e Pulso.

**Pronto quando:** T-14 a T-33 passarem e os 12 especiais tiverem sido usados em partida real.

## Etapa 5 · Acabamento

- [x] Arte completa, animações, sons e símbolos dos jogadores.
- [x] Celular (lupa), teclado e verificação automática de acessibilidade.
- [x] Tela "Como jogar".
- [x] Cena de combate e painéis novos no computador.
- [x] Mar em movimento, navios boiando e câmera entre as duas baías.
- [ ] Levar os painéis novos ao celular com o mesmo cuidado.
- [ ] Trocar os sons sintetizados por gravações (ver `src/sons/LEIA-ME.md`).
- [ ] Testar em celulares de verdade e com um leitor de tela.

**Pronto quando:** os critérios de lançamento do [05-testes.md](05-testes.md#6-pronto-para-lançar-quando) forem cumpridos.

## Etapa 6 · Calibragem

- [ ] Jogar pelo menos 40 partidas e ajustar os valores [C] do [01-regras.md](01-regras.md#9-o-que-calibrar-primeiro).

## Depois do lançamento

- **Bot para treino:** usa o mesmo módulo de regras, no próprio navegador.
- **Histórico local:** vitórias contra cada amigo, guardadas no navegador.
- **Ranking público:** só com servidor. Em P2P, os resultados poderiam ser forjados.

## Riscos

| Risco | Efeito | Resposta |
|---|---|---|
| Redes que bloqueiam P2P | Amigos não conectam | Etapa 1 mede; plano B é TURN ou servidor |
| PeerJS público fora do ar | Ninguém inicia partida | Endereço configurável; servidor próprio |
| Pintura atrapalha a leitura | Jogo cansativo | Etapa 3 testa antes de produzir tudo |
| Especiais desequilibrados | Partidas decididas cedo | Valores em um só arquivo; etapa 6 |
| Imagens sem unidade visual | Aparência de colagem | Mesmo texto-base e mesma pós-produção |
