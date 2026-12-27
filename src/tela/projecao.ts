// Do tabuleiro para a tela, em casas a partir do centro. É a mesma conta do rotateX(60deg) rotateZ(45deg) do CSS.

import { LADO } from '../regras/constantes';
import { dimensoes, type Casa, type Peca } from '../regras/pecas';

export type Ponto = { x: number; y: number };

export function projetar(l: number, c: number, plana: boolean): Ponto {
  const dl = l - LADO / 2;
  const dc = c - LADO / 2;
  return plana ? { x: dc, y: dl } : { x: (dc - dl) * Math.SQRT1_2, y: ((dc + dl) * Math.SQRT1_2) / 2 };
}

/** O inverso de `projetar`: em que linha e coluna, com fração, está um ponto da tela. */
export function desprojetar({ x, y }: Ponto, plana: boolean): Casa {
  const [dl, dc] = plana ? [y, x] : [(2 * y - x) * Math.SQRT1_2, (2 * y + x) * Math.SQRT1_2];
  return { l: dl + LADO / 2, c: dc + LADO / 2 };
}

export function centroDaPeca(peca: Peca, plana: boolean): Ponto {
  const [altura, largura] = dimensoes(peca.id, peca.o);
  return projetar(peca.l + altura / 2, peca.c + largura / 2, plana);
}

/** Do fundo para a frente, para os navios da frente cobrirem os de trás. */
export function emOrdemDeFundo<T extends { peca: Peca }>(itens: readonly T[]): T[] {
  const resto = [...itens];
  const ordem: T[] = [];
  const atras = (a: Peca, b: Peca) => {
    const [ha, wa] = dimensoes(a.id, a.o);
    const [hb, wb] = dimensoes(b.id, b.o);
    const livre = b.l + hb <= a.l || b.c + wb <= a.c; // b termina antes de a começar
    return (a.l + ha <= b.l || a.c + wa <= b.c) && !livre;
  };
  while (resto.length) {
    const i = Math.max(0, resto.findIndex((x) => !resto.some((y) => y !== x && atras(y.peca, x.peca))));
    ordem.push(...resto.splice(i, 1));
  }
  return ordem;
}

