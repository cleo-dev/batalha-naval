import { describe, expect, it } from 'vitest';
import { casasDa, frotaValida, vagaMaisPerto } from '../../src/regras/pecas';
import { desprojetar, projetar } from '../../src/tela/projecao';
import { FROTA } from '../apoio';

describe('posicionamento na tela', () => {
  it('T-61: ida e volta entre casa e tela dá no mesmo lugar, nas duas vistas', () => {
    for (const plana of [true, false]) {
      for (const [l, c] of [[0, 0], [14, 0], [3.25, 11.5], [-2, 16]] as const) {
        const volta = desprojetar(projetar(l, c, plana), plana);
        expect(volta.l).toBeCloseTo(l);
        expect(volta.c).toBeCloseTo(c);
      }
    }
  });

  it('T-62: a vaga mais perto é o próprio lugar se livre, a vizinha se ocupado, e nenhuma se tudo estiver tomado', () => {
    const corveta = FROTA.find((p) => p.id === 'corveta')!;
    expect(vagaMaisPerto(corveta, FROTA, 2)).toEqual(corveta);
    const outra = FROTA.find((p) => p.id === 'cruzador')!;
    const vaga = vagaMaisPerto({ ...corveta, l: outra.l, c: outra.c }, FROTA, 4)!;
    expect(frotaValida(FROTA.map((p) => (p.id === 'corveta' ? vaga : p)))).toBe(true);
    expect(casasDa(vaga).some((i) => casasDa(outra).includes(i))).toBe(false);
    expect(vagaMaisPerto({ ...corveta, l: outra.l, c: outra.c }, FROTA, 0)).toBeNull();
  });
});
