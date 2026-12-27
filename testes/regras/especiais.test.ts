import { describe, expect, it } from 'vitest';
import { acasoDe } from '../../src/rede/lacre';
import { areaDe } from '../../src/regras/areas';
import { NAVIOS, type EspecialId } from '../../src/regras/constantes';
import { aposAtacar, aposDefender, semEnergia } from '../../src/regras/energia';
import { casaDe, casasDa, indice, nomeDaCasa } from '../../src/regras/pecas';
import { casasDoEscudo, erguerEscudo, novaDefesa, novaVisao, ordensValidas, registrar, resolver, type Defesa, type Ordem } from '../../src/regras/salva';
import { especial, FROTA, ordem } from '../apoio';

const peca = (id: string) => FROTA.find((p) => p.id === id)!;
const nunca = () => 0.99;

/** Resolve do lado de quem defende e confirma que quem ataca aceita a resposta. */
function atacar(d: Defesa, ordens: Ordem[], acaso: () => () => number = () => nunca) {
  const visao = novaVisao();
  for (const i of d.atingidas) visao.marcas[i] = d.frota.some((p) => casasDa(p).includes(i)) ? 'acerto' : 'agua';
  visao.escudo = d.escudo?.resta ?? 0;
  const resultado = resolver(d, ordens, acaso());
  expect(registrar(visao, ordens, resultado, acaso())).toBe(true);
  return { ...resultado, visao };
}

describe('áreas', () => {
  it('T-20 e T-23: tamanhos no centro e no canto', () => {
    const tamanho = (acao: EspecialId, l: number, c: number) => areaDe(acao, { l, c }).length;
    expect([tamanho('missil', 6, 6), tamanho('foguetes', 6, 6)]).toEqual([21, 37]);
    expect([tamanho('missil', 0, 0), tamanho('foguetes', 0, 0)]).toEqual([8, 13]);
    expect((['bombardeio', 'artilharia', 'artilharia_pesada'] as const).map((id) => tamanho(id, 0, 0))).toEqual([8, 4, 9]);
  });

  it('T-21: linha e quadrados são deslocados para caber', () => {
    for (const giro of ['h', 'v'] as const) {
      const casas = areaDe('bombardeio', { l: 13, c: 13 }, giro).map(casaDe);
      expect(new Set(casas.map((x) => (giro === 'h' ? x.c : x.l))).size).toBe(8);
      expect(casas.every((x) => (giro === 'h' ? x.l === 13 : x.c === 13))).toBe(true);
    }
    expect(areaDe('artilharia', { l: 13, c: 13 })).toHaveLength(4);
  });

  it('T-22: do centro para as bordas, empate por linha e coluna', () => {
    expect(areaDe('artilharia_pesada', { l: 1, c: 1 }).map((i) => nomeDaCasa(casaDe(i)))).toEqual(['B2', 'A2', 'B1', 'B3', 'C2', 'A1', 'A3', 'C1', 'C3']);
  });
});

describe('energia', () => {
  it('T-14 e T-15: teto de 1000; quem espera ganha 75, os afundados não', () => {
    const e = { ...semEnergia(), cruzador: 950 };
    aposAtacar(e, 3, ['cruzador', 'fragata'], [], []);
    expect(e).toMatchObject({ cruzador: 1000, fragata: 75, corveta: 0 });
    aposAtacar(e, 1, ['fragata'], [], []);
    expect(e.fragata).toBe(75); // R-08: no primeiro turno não há bônus
    expect(ordensValidas([especial('artilharia', 5, 5)], 3, NAVIOS, () => false, { ...e, cruzador: 49 })).toBe(false);
    expect(ordensValidas([especial('artilharia', 5, 5)], 3, NAVIOS, () => false, e)).toBe(true);
  });

  it('T-16: primeiro acerto em navio ou boia 200, os demais 75; o especial é pago', () => {
    const d = novaDefesa(FROTA);
    const e = { ...semEnergia(), cruzador: 50 };
    const ordens = [especial('artilharia', 0, 0), ordem('fragata', 13, 13)];
    aposAtacar(e, 3, NAVIOS, ordens, atacar(d, ordens).efeitos);
    expect(e).toMatchObject({ cruzador: 200 + 3 * 75, fragata: 200, corveta: 75 });
  });

  it('T-17 e T-18: quem apanha ganha 1000 ÷ casco, e 20 por água vizinha; afundado zera', () => {
    const ganho = (l: number, c: number) => {
      const e = semEnergia();
      aposDefender(e, FROTA, new Set(), atacar(novaDefesa(FROTA), [ordem('fragata', l, c)]).efeitos);
      return e;
    };
    expect(NAVIOS.map((id) => ganho(peca(id).l, peca(id).c)[id])).toEqual([83, 200, 250, 333, 333, 500]);
    expect(ganho(12, 2).corveta).toBe(20);
    expect(ganho(13, 1).corveta).toBe(0);
    const e = { ...semEnergia(), corveta: 500 };
    aposDefender(e, FROTA, new Set([indice(peca('corveta'))]), atacar(novaDefesa(FROTA), [ordem('fragata', 11, 1)]).efeitos);
    expect(e.corveta).toBe(0);
  });

  it('T-19: tiro no escudo não dá energia a ninguém', () => {
    const d = novaDefesa(FROTA);
    erguerEscudo(d, casasDoEscudo(FROTA, { l: 7, c: 1 })!);
    const ordens = [ordem('fragata', 7, 1)];
    const { efeitos } = atacar(d, ordens);
    const [ataque, defesa] = [semEnergia(), semEnergia()];
    aposAtacar(ataque, 3, ['fragata'], ordens, efeitos);
    aposDefender(defesa, FROTA, new Set(), efeitos);
    expect([ataque, defesa]).toEqual([semEnergia(), semEnergia()]);
  });
});

describe('especiais', () => {
  it('T-07 e T-11: dois especiais na mesma salva; casa já atingida é ignorada', () => {
    const d = { ...novaDefesa(FROTA), atingidas: new Set([indice({ l: 3, c: 0 })]) };
    const { efeitos } = atacar(d, [especial('artilharia', 3, 0), especial('bombardeio', 10, 0, 'h')]);
    expect(efeitos.map((e) => [e.navio, e.casas.length])).toEqual([['porta_avioes', 8], ['cruzador', 3]]);
  });

  it('T-25: Cargas só respondem onde há submarino', () => {
    const { efeitos, visao } = atacar(novaDefesa(FROTA), [especial('cargas', 8, 1)]);
    expect(efeitos[0]!.casas).toHaveLength(3);
    expect(efeitos[0]!.afundados[0]!.id).toBe('submarino');
    expect(visao.marcas.filter(Boolean)).toHaveLength(3);
  });

  it('T-26: Radar não vê submarino; Sonar vê; nenhum diz o tipo', () => {
    const ver = (acao: EspecialId) => atacar(novaDefesa(FROTA), [especial(acao, 9, 1)]).efeitos[0]!.detectadas!.map(nomeDaCasa).sort();
    expect(ver('radar')).toEqual(['H1', 'H2', 'H3', 'L1', 'L2']);
    expect(ver('sonar')).toEqual(['H1', 'H2', 'H3', 'J1', 'J2', 'J3', 'L1', 'L2']);
  });

  it('T-27: Foguetes repetem com a mesma semente e acertam perto de 30%', () => {
    const casas = (s: string) => atacar(novaDefesa(FROTA), [especial('foguetes', 6, 6)], () => acasoDe(s)).efeitos[0]!.casas;
    expect(casas('a')).toEqual(casas('a'));
    expect(casas('a')).not.toEqual(casas('b'));
    let soma = 0;
    for (let s = 0; s < 1_000; s++) {
      const acaso = acasoDe(`semente ${s}`);
      for (let k = 0; k < 40; k++) if (acaso() < 0.3) soma++;
    }
    expect(soma / 40_000).toBeGreaterThan(0.29);
    expect(soma / 40_000).toBeLessThan(0.31);
  });

  it('T-28: o Míssil atinge as 21 casas e exige a posição da Fragata', () => {
    expect(atacar(novaDefesa(FROTA), [especial('missil', 10, 8)]).efeitos[0]!.casas).toHaveLength(21);
    const { fragata: _f, ...sem } = especial('missil', 10, 8);
    expect(ordensValidas([sem], 3, NAVIOS, () => false, null)).toBe(false);
  });

  it('T-29: Torpedo ignora boia e destroços, para no navio vivo e fura o escudo', () => {
    // Coluna 11 tem duas boias e nenhum navio: passa direto.
    expect(atacar(novaDefesa(FROTA), [especial('torpedo', 0, 10, 'baixo')]).efeitos[0]!.parouEm).toBeNull();
    // Coluna 1 subindo: Corveta afundada é ignorada; para no Submarino, mesmo sob escudo.
    const d = { ...novaDefesa(FROTA), atingidas: new Set(casasDa(peca('corveta'))) };
    erguerEscudo(d, areaDe('escudo', { l: 9, c: 1 }));
    const { efeitos, visao } = atacar(d, [especial('torpedo', 0, 0, 'cima')]);
    expect(efeitos[0]!.parouEm).toEqual({ l: 9, c: 0 });
    expect(efeitos[0]!.casas.map(nomeDaCasa)).toEqual(['J1', 'I1', 'J2', 'K1', 'I2', 'K2']);
    expect(d.escudo!.resta).toBe(5);
    expect(visao.livres.has(indice({ l: 13, c: 0 }))).toBe(true);
  });

  it('T-30: linha vazia não marca nada como atingido', () => {
    const { efeitos, visao } = atacar(novaDefesa(FROTA), [especial('torpedo', 12, 0, 'direita')]);
    expect(efeitos[0]).toMatchObject({ parouEm: null, casas: [] });
    expect(visao.marcas.every((m) => m === null)).toBe(true);
    expect(visao.livres.size).toBe(14);
  });

  it('T-31: o escudo absorve os 5 primeiros da Artilharia Pesada e deixa passar 4', () => {
    const d = novaDefesa(FROTA);
    erguerEscudo(d, casasDoEscudo(FROTA, { l: 5, c: 1 })!);
    const { efeitos } = atacar(d, [especial('artilharia_pesada', 5, 1)]);
    const estados = efeitos[0]!.casas.map((c) => c.estado);
    expect(estados.slice(0, 5)).toEqual(Array(5).fill('escudo'));
    expect(estados.slice(5)).not.toContain('escudo');
    expect(efeitos[0]!.escudoQuebrou).toBe(true);
    expect(d.escudo).toBeNull();
  });

  it('T-33: Satélite revela a peça inteira por uma casa, menos o submarino', () => {
    const { efeitos } = atacar(novaDefesa(FROTA), [especial('satelite', 8, 4)]);
    expect(efeitos[0]!.revelados!.map((p) => p.id)).toEqual(['fragata']);
    expect(atacar(novaDefesa(FROTA), [especial('satelite', 1, 7)]).efeitos[0]!.revelados).toEqual([peca('porta_avioes')]);
  });

  it('quem ataca recusa respostas impossíveis dos especiais', () => {
    const o = [especial('artilharia', 3, 0)];
    const certo = resolver(novaDefesa(FROTA), o, nunca);
    const com = (parte: object) => ({ ...certo, efeitos: [{ ...certo.efeitos[0]!, ...parte }] });
    expect(registrar(novaVisao(), o, com({ casas: certo.efeitos[0]!.casas.slice(1) }), nunca)).toBe(false);
    expect(registrar(novaVisao(), o, com({ detectadas: [] }), nunca)).toBe(false);
    expect(registrar(novaVisao(), o, com({ casas: certo.efeitos[0]!.casas.map(({ l, c }) => ({ l, c, estado: 'escudo' as const })) }), nunca)).toBe(false);
  });
});
