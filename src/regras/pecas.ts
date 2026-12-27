import { BOIAS, LADO, NAVIOS, TAMANHOS, TOTAL_CASAS, type NavioId, type PecaId } from './constantes';

export type Casa = { l: number; c: number };
/** h: comprimento ao longo das colunas; v: ao longo das linhas. */
export type Orientacao = 'h' | 'v';
/** l e c são o canto de menor linha e coluna. */
export type Peca = { id: PecaId; l: number; c: number; o: Orientacao };

export const PECAS: readonly PecaId[] = [...NAVIOS, ...BOIAS];

export const indice = ({ l, c }: Casa): number => l * LADO + c;
export const casaDe = (i: number): Casa => ({ l: Math.floor(i / LADO), c: i % LADO });
export const dentro = ({ l, c }: Casa): boolean => l >= 0 && c >= 0 && l < LADO && c < LADO;
export const nomeDaCasa = ({ l, c }: Casa): string => `${String.fromCharCode(65 + l)}${c + 1}`;
export const ehNavio = (id: PecaId): id is NavioId => (NAVIOS as readonly string[]).includes(id);

export function dimensoes(id: PecaId, o: Orientacao): [linhas: number, colunas: number] {
  const [largura, comprimento] = TAMANHOS[id];
  return o === 'h' ? [largura, comprimento] : [comprimento, largura];
}

export function casasDa(peca: Peca): number[] {
  const [linhas, colunas] = dimensoes(peca.id, peca.o);
  const casas: number[] = [];
  for (let l = 0; l < linhas; l++) {
    for (let c = 0; c < colunas; c++) casas.push(indice({ l: peca.l + l, c: peca.c + c }));
  }
  return casas;
}

export function cabe(peca: Peca): boolean {
  const [linhas, colunas] = dimensoes(peca.id, peca.o);
  return dentro(peca) && peca.l + linhas <= LADO && peca.c + colunas <= LADO;
}

/** Desloca a peça o mínimo necessário para caber no tabuleiro. */
export function encaixar(peca: Peca): Peca {
  const [linhas, colunas] = dimensoes(peca.id, peca.o);
  return {
    ...peca,
    l: Math.max(0, Math.min(LADO - linhas, peca.l)),
    c: Math.max(0, Math.min(LADO - colunas, peca.c)),
  };
}

/** R-04: não sobrepõe nem sai do tabuleiro. Encostar pode. */
export function podeFicar(peca: Peca, outras: readonly Peca[]): boolean {
  if (!cabe(peca)) return false;
  const ocupadas = new Set(outras.filter((p) => p.id !== peca.id).flatMap(casasDa));
  return casasDa(peca).every((i) => !ocupadas.has(i));
}

/** O lugar livre mais perto de onde a peça está, a até `alcance` casas em cada direção. */
export function vagaMaisPerto(peca: Peca, outras: readonly Peca[], alcance: number): Peca | null {
  const distancia = (p: Casa) => (p.l - peca.l) ** 2 + (p.c - peca.c) ** 2;
  let melhor: Peca | null = null;
  for (let l = Math.ceil(peca.l - alcance); l <= peca.l + alcance; l++) {
    for (let c = Math.ceil(peca.c - alcance); c <= peca.c + alcance; c++) {
      const tentativa = { ...peca, l, c };
      if ((!melhor || distancia(tentativa) < distancia(melhor)) && podeFicar(tentativa, outras)) melhor = tentativa;
    }
  }
  return melhor;
}

export function frotaValida(frota: readonly Peca[]): boolean {
  if (frota.length !== PECAS.length || !frota.every(cabe)) return false;
  if (new Set(frota.map((p) => p.id)).size !== PECAS.length) return false;
  const casas = frota.flatMap(casasDa);
  return new Set(casas).size === casas.length;
}

/** R-03. Recebe o sorteio de fora para que as regras continuem sem acaso próprio. */
export function sortearFrota(acaso: () => number): Peca[] {
  const frota: Peca[] = [];
  for (const id of PECAS) {
    let peca: Peca;
    do {
      const { l, c } = casaDe(Math.floor(acaso() * TOTAL_CASAS));
      peca = { id, l, c, o: id.startsWith('boia') || acaso() < 0.5 ? 'h' : 'v' };
    } while (!podeFicar(peca, frota));
    frota.push(peca);
  }
  return frota;
}

export function vizinhas(i: number): number[] {
  const { l, c } = casaDe(i);
  return [
    { l: l - 1, c },
    { l: l + 1, c },
    { l, c: c - 1 },
    { l, c: c + 1 },
  ]
    .filter(dentro)
    .map(indice);
}
