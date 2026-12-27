// R-18 a R-25. Cada lado só conhece a própria energia; a do rival é refeita na conferência final.

import {
  BONUS_ACERTO,
  BONUS_AGUA_PERTO,
  BONUS_ESPERA,
  BONUS_PRIMEIRO_ACERTO,
  custoDe,
  ENERGIA_MAXIMA,
  NAVIOS,
  type NavioId,
} from './constantes';
import { casaDe, casasDa, ehNavio, indice, type Peca } from './pecas';
import type { Efeito, Ordem } from './salva';

export type Energia = Record<NavioId, number>;

export const semEnergia = (): Energia => Object.fromEntries(NAVIOS.map((id) => [id, 0])) as Energia;

const somar = (energia: Energia, id: NavioId, quanto: number) => {
  energia[id] = Math.min(ENERGIA_MAXIMA, energia[id] + quanto);
};

/** Quem atacou: paga os especiais, ganha pelos acertos e pela espera. */
export function aposAtacar(
  energia: Energia,
  turno: number,
  vivos: readonly NavioId[],
  ordens: readonly Ordem[],
  efeitos: readonly Efeito[],
): void {
  for (const { navio, acao } of ordens) energia[navio] -= custoDe(acao);
  for (const { navio, casas } of efeitos) {
    for (const casa of casas) {
      if (casa.estado === 'acerto') somar(energia, navio, casa.primeiro ? BONUS_PRIMEIRO_ACERTO : BONUS_ACERTO);
    }
  }
  if (turno === 1) return; // R-08
  for (const id of vivos) if (!ordens.some((o) => o.navio === id)) somar(energia, id, BONUS_ESPERA);
}

/** Quem foi atacado: ganha por casa perdida e por tiro na água ao lado. */
export function aposDefender(
  energia: Energia,
  frota: readonly Peca[],
  atingidasAntes: ReadonlySet<number>,
  efeitos: readonly Efeito[],
): void {
  const atingidas = new Set(atingidasAntes);
  const navios = frota.filter((p) => ehNavio(p.id)).map((p) => ({ id: p.id as NavioId, casas: casasDa(p) }));
  const vivo = (casas: number[]) => casas.some((i) => !atingidas.has(i));

  for (const casa of efeitos.flatMap((e) => e.casas)) {
    const i = indice(casa);
    if (casa.estado === 'acerto') {
      atingidas.add(i);
      const navio = navios.find((n) => n.casas.includes(i));
      if (!navio) continue; // boia
      if (vivo(navio.casas)) somar(energia, navio.id, Math.floor(ENERGIA_MAXIMA / navio.casas.length));
      else energia[navio.id] = 0;
    } else if (casa.estado === 'agua') {
      for (const { id, casas } of navios) {
        const perto = casas.map(casaDe).some(({ l, c }) => Math.abs(l - casa.l) <= 1 && Math.abs(c - casa.c) <= 1);
        if (perto && vivo(casas)) somar(energia, id, BONUS_AGUA_PERTO);
      }
    }
  }
}
