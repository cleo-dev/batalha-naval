import type { Giro } from '../src/regras/areas';
import { ESPECIAIS, type EspecialId, type NavioId, type PecaId } from '../src/regras/constantes';
import type { Peca } from '../src/regras/pecas';
import type { Ordem } from '../src/regras/salva';

/** Sorteio repetível, para que uma falha possa ser reproduzida. */
export function sorteador(semente: number): () => number {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const peca = (id: PecaId, l: number, c: number, o: 'h' | 'v' = 'h'): Peca => ({ id, l, c, o });

/** Frota fixa: navios nas linhas pares a partir de A1, boia_1 no canto oposto. */
export const FROTA: Peca[] = [
  peca('porta_avioes', 0, 0),
  peca('cruzador', 3, 0),
  peca('destroyer', 5, 0),
  peca('fragata', 7, 0),
  peca('submarino', 9, 0),
  peca('corveta', 11, 0),
  peca('boia_1', 13, 13),
  peca('boia_2', 0, 10),
  peca('boia_3', 6, 10),
];

export const ordem = (navio: NavioId, l: number, c: number): Ordem => ({
  navio,
  acao: 'padrao',
  casa: { l, c },
});

/** Ordem de um especial sobre uma casa. */
export const especial = (acao: EspecialId, l: number, c: number, giro?: Giro): Ordem => ({
  navio: ESPECIAIS[acao].navio,
  acao,
  casa: { l, c },
  ...(giro && { giro }),
  ...(acao === 'missil' && { fragata: FROTA[3]! }),
});
