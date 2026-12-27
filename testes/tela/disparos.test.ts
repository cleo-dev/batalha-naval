import { describe, expect, it, vi } from 'vitest';
import { FOLGA } from '../../src/partida/partida';
import { areaDe } from '../../src/regras/areas';
import { NAVIOS, type Acao } from '../../src/regras/constantes';
import { casaDe } from '../../src/regras/pecas';
import type { Efeito, Ordem } from '../../src/regras/salva';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { tremor } = await import('../../src/tela/cena');
const { cronometrar, DESLIZE, PAUSA, trancosDe } = await import('../../src/tela/disparos');

const meio = { l: 6, c: 6 };
const tiro = (estado: 'acerto' | 'agua') => cronometrar([{ navio: 'cruzador', acao: 'padrao', casa: meio }] as Ordem[], [{ navio: 'cruzador', casas: [{ ...meio, estado }], afundados: [] }] as unknown as Efeito[]);

/** O maior desvio da tela em um intervalo, a 60 quadros por segundo. */
function maior({ tiros }: ReturnType<typeof tiro>, de: number, ate: number): number {
  const trancos = trancosDe(tiros, true);
  let pico = 0;
  for (let t = de; t < ate; t += 16) pico = Math.max(pico, ...Object.values(tremor(trancos, t)).map(Math.abs));
  return pico;
}

describe('T-71: tremor e duração da cena', () => {
  it('o acerto sacode mais que o disparo, e a água não sacode', () => {
    const [acerto, agua] = [tiro('acerto'), tiro('agua')];
    const { parte, cai } = acerto.tiros[0]!;
    expect(maior(acerto, 0, parte)).toBe(0);
    const disparo = maior(acerto, parte, cai);
    expect(disparo).toBeGreaterThan(1);
    expect(maior(acerto, cai, cai + 420)).toBeGreaterThan(disparo * 3);
    expect(maior(acerto, cai + 420, acerto.total)).toBe(0);
    expect(maior(agua, cai, agua.total)).toBe(0);
  });

  it('a salva mais longa e a passagem da câmera cabem na folga do relógio', () => {
    const acoes: Acao[] = ['bombardeio', 'artilharia_pesada', 'cargas', 'missil', 'torpedo', 'satelite'];
    const ordens = NAVIOS.map((navio, n) => ({ navio, acao: acoes[n]!, casa: meio, ...(acoes[n] === 'bombardeio' ? { giro: 'h' } : acoes[n] === 'torpedo' ? { giro: 'direita' } : {}) })) as Ordem[];
    const efeitos = ordens.map(({ navio, acao, casa, giro }) => ({
      navio,
      casas: acao === 'satelite' ? [] : areaDe(acao, casa!, giro).map((i) => ({ ...casaDe(i), estado: 'acerto' })),
      // O pior caso: o maior navio afunda no último tiro.
      afundados: acao === 'torpedo' ? [{ id: 'porta_avioes', l: 0, c: 0, o: 'h' }] : [],
    })) as unknown as Efeito[];
    expect(cronometrar(ordens, efeitos).total + PAUSA + DESLIZE).toBeLessThan(FOLGA);
  });
});
