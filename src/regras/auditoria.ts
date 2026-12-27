import { custoDe, type NavioId } from './constantes';
import { aposAtacar, aposDefender, semEnergia } from './energia';
import { casasDa, frotaValida, type Casa, type Peca } from './pecas';
import { casasDoEscudo, erguerEscudo, naviosVivos, novaDefesa, resolver, type Ordem, type Resultado } from './salva';

export type Lance = { turno: number; ordens: Ordem[]; resultado: Resultado };
export type LanceAuditado = Lance & { doRival: boolean; acaso: () => number };

/**
 * Refaz a partida do lado do rival com a frota revelada. Devolve os turnos em que algo não confere:
 * resposta diferente, especial sem energia, posição falsa da Fragata ou escudo irregular.
 */
export function divergencias(frota: Peca[], escudos: ReadonlyMap<number, Casa>, lances: readonly LanceAuditado[]): number[] {
  if (!frotaValida(frota)) return [0];
  const defesa = novaDefesa(frota);
  const energia = semEnergia();
  const turnos: number[] = [];

  for (const { turno, ordens, resultado, doRival, acaso } of lances) {
    let certo = true;
    if (doRival) {
      const vivos: NavioId[] = naviosVivos(defesa);
      for (const { navio, acao, fragata } of ordens) {
        if (energia[navio] < custoDe(acao)) certo = false;
        const real = frota.find((p) => p.id === 'fragata')!;
        if (fragata && String(casasDa(fragata)) !== String(casasDa(real))) certo = false;
        if (acao === 'escudo') {
          const casa = escudos.get(turno);
          const casas = casa && casasDoEscudo(frota, casa);
          if (casas) erguerEscudo(defesa, casas);
          else certo = false;
        }
      }
      aposAtacar(energia, turno, vivos, ordens, resultado.efeitos);
    } else {
      const antes = new Set(defesa.atingidas);
      certo = JSON.stringify(resolver(defesa, ordens, acaso)) === JSON.stringify(resultado);
      aposDefender(energia, frota, antes, resultado.efeitos);
    }
    if (!certo) turnos.push(turno);
  }
  return turnos;
}
