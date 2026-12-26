import { frotaValida, type Peca } from './pecas';
import { resolver, type Defesa, type Ordem, type Resultado } from './salva';

export type Lance = { turno: number; ordens: Ordem[]; resultado: Resultado };

/** Refaz a defesa do rival com a frota revelada. Devolve os turnos em que a resposta dele não confere. */
export function divergencias(frota: Peca[], lances: readonly Lance[]): number[] {
  if (!frotaValida(frota)) return [0];
  const defesa: Defesa = { frota, atingidas: new Set() };
  return lances
    .filter(({ ordens, resultado }) => JSON.stringify(resolver(defesa, ordens)) !== JSON.stringify(resultado))
    .map(({ turno }) => turno);
}
