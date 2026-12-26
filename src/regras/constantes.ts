// Todos os números do jogo. Os códigos (R-xx) estão em docs/01-regras.md.

export const LADO = 14; // R-01
export const TOTAL_CASAS = LADO * LADO;

/** R-02, já na ordem em que os navios atiram (R-12). */
export const NAVIOS = ['porta_avioes', 'cruzador', 'destroyer', 'fragata', 'submarino', 'corveta'] as const;
export const BOIAS = ['boia_1', 'boia_2', 'boia_3'] as const;

export type NavioId = (typeof NAVIOS)[number];
export type PecaId = NavioId | (typeof BOIAS)[number];

export const TAMANHOS: Record<PecaId, readonly [largura: number, comprimento: number]> = {
  porta_avioes: [2, 6],
  cruzador: [1, 5],
  destroyer: [1, 4],
  fragata: [1, 3],
  submarino: [1, 3],
  corveta: [1, 2],
  boia_1: [1, 1],
  boia_2: [1, 1],
  boia_3: [1, 1],
};

export const NOMES: Record<PecaId, string> = {
  porta_avioes: 'Porta-Aviões',
  cruzador: 'Cruzador',
  destroyer: 'Destroyer',
  fragata: 'Fragata',
  submarino: 'Submarino',
  corveta: 'Corveta',
  boia_1: 'Boia 1',
  boia_2: 'Boia 2',
  boia_3: 'Boia 3',
};

export const TEMPO_POSICIONAR = 90_000; // R-05
export const TEMPO_TURNO = 60_000; // R-11
export const LIMITE_TURNO_1 = 3; // R-08
export const VAZIOS_PARA_ENCERRAR = 3; // R-44
export const AUSENCIA_MAXIMA = 180_000; // R-45
