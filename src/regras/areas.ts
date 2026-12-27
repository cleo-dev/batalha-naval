// Formatos dos especiais (R-26 a R-29). As casas saem na ordem em que são atingidas.

import { LADO, type Acao } from './constantes';
import { dentro, indice, type Casa } from './pecas';

export const SENTIDOS = ['direita', 'baixo', 'esquerda', 'cima'] as const;
export type Sentido = (typeof SENTIDOS)[number];
export type Giro = 'h' | 'v' | Sentido;

const CRUZ21 = [3, 5, 5, 5, 3];
const DISCO37 = [3, 5, 7, 7, 7, 5, 3];

/** Do centro para as bordas; empate por linha e depois coluna. */
function emOrdem(casas: Casa[], centro: Casa): number[] {
  const longe = ({ l, c }: Casa) => (l - centro.l) ** 2 + (c - centro.c) ** 2;
  return casas
    .filter(dentro)
    .sort((a, b) => longe(a) - longe(b) || a.l - b.l || a.c - b.c)
    .map(indice);
}

/** Linhas centradas, com as larguras dadas. O que sai do tabuleiro é ignorado (R-27). */
function redonda(centro: Casa, larguras: readonly number[]): number[] {
  const casas = larguras.flatMap((largura, n) =>
    Array.from({ length: largura }, (_, k) => ({
      l: centro.l + n - (larguras.length - 1) / 2,
      c: centro.c + k - (largura - 1) / 2,
    })),
  );
  return emOrdem(casas, centro);
}

/** Retângulo deslocado para caber inteiro (R-28). */
function retangulo(casa: Casa, altura: number, largura: number): number[] {
  const encaixe = (n: number, tamanho: number) =>
    Math.min(Math.max(n - Math.floor((tamanho - 1) / 2), 0), LADO - tamanho);
  const l = encaixe(casa.l, altura);
  const c = encaixe(casa.c, largura);
  const casas = Array.from({ length: altura * largura }, (_, k) => ({ l: l + Math.floor(k / largura), c: c + (k % largura) }));
  return emOrdem(casas, { l: l + (altura - 1) / 2, c: c + (largura - 1) / 2 });
}

/** A linha inteira do torpedo, na ordem em que ele a percorre. */
export function percurso(casa: Casa, sentido: Sentido): number[] {
  return Array.from({ length: LADO }, (_, n) => {
    const passo = sentido === 'direita' || sentido === 'baixo' ? n : LADO - 1 - n;
    return sentido === 'direita' || sentido === 'esquerda'
      ? indice({ l: casa.l, c: passo })
      : indice({ l: passo, c: casa.c });
  });
}

export const explosao = (casa: Casa): number[] => redonda(casa, [3, 3, 3]);

export function areaDe(acao: Acao, casa: Casa, giro: Giro = 'h'): number[] {
  switch (acao) {
    case 'padrao':
      return [indice(casa)];
    case 'bombardeio':
      return giro === 'v' ? retangulo(casa, 8, 1) : retangulo(casa, 1, 8);
    case 'artilharia':
      return retangulo(casa, 2, 2);
    case 'artilharia_pesada':
    case 'escudo':
      return retangulo(casa, 3, 3);
    case 'cargas':
    case 'radar':
    case 'foguetes':
      return redonda(casa, DISCO37);
    case 'missil':
    case 'sonar':
    case 'satelite':
      return redonda(casa, CRUZ21);
    case 'torpedo':
      return percurso(casa, giro as Sentido);
    case 'pulso':
      return [];
  }
}
