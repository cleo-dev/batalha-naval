import { createHash, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { lacrarFrota, sha256 } from '../../src/rede/lacre';
import { divergencias } from '../../src/regras/auditoria';
import { NAVIOS } from '../../src/regras/constantes';
import { casasDa, ehNavio, encaixar, frotaValida, indice, nomeDaCasa, podeFicar, sortearFrota } from '../../src/regras/pecas';
import { naviosVivos, novaDefesa, novaVisao, ordensValidas, registrar, resolver, type Defesa } from '../../src/regras/salva';
import { FROTA, ordem, sorteador } from '../apoio';

const defesa = (...atingidas: number[]): Defesa => ({ ...novaDefesa(FROTA), atingidas: new Set(atingidas) });
const visao = novaVisao;
const acaso = () => 0.5;
const nada = () => false;

describe('peças e posicionamento', () => {
  it('T-01: 29 casas de navio e 32 no total', () => {
    expect(FROTA.filter((p) => ehNavio(p.id)).flatMap(casasDa)).toHaveLength(29);
    expect(FROTA.flatMap(casasDa)).toHaveLength(32);
    expect(nomeDaCasa({ l: 3, c: 6 })).toBe('D7');
  });

  it('T-02: 10 mil frotas sorteadas são válidas', () => {
    const acaso = sorteador(1);
    for (let i = 0; i < 10_000; i++) if (!frotaValida(sortearFrota(acaso))) throw new Error(`frota ${i} inválida`);
  });

  it('T-03: encostar pode; sobrepor e sair do tabuleiro, não', () => {
    const corveta = FROTA.find((p) => p.id === 'corveta')!;
    expect(podeFicar({ ...corveta, l: 4, c: 0 }, FROTA)).toBe(true);
    expect(podeFicar({ ...corveta, l: 3, c: 4 }, FROTA)).toBe(false);
    expect(podeFicar({ ...corveta, l: 12, c: 13 }, FROTA)).toBe(false);
    expect(encaixar({ ...corveta, l: 12, c: 13 })).toMatchObject({ l: 12, c: 12 });
    expect(frotaValida(FROTA.slice(1))).toBe(false);
    expect(frotaValida([...FROTA.slice(1), FROTA[1]!])).toBe(false);
  });
});

describe('salva', () => {
  it('T-06, T-07 e T-11: limites das ordens', () => {
    const quatro = NAVIOS.slice(0, 4).map((id, i) => ordem(id, 1, i));
    expect(ordensValidas(quatro, 1, NAVIOS, nada, null)).toBe(false);
    expect(ordensValidas(quatro.slice(1), 1, NAVIOS, nada, null)).toBe(true);
    expect(ordensValidas(quatro, 2, NAVIOS, nada, null)).toBe(true);
    expect(ordensValidas([ordem('corveta', 0, 0), ordem('corveta', 0, 1)], 2, NAVIOS, nada, null)).toBe(false);
    expect(ordensValidas([ordem('corveta', 0, 0), ordem('fragata', 0, 0)], 2, NAVIOS, nada, null)).toBe(false);
    expect(ordensValidas([ordem('corveta', 0, 0)], 2, ['fragata'], nada, null)).toBe(false);
    expect(ordensValidas([ordem('corveta', 0, 0)], 2, NAVIOS, (i) => i === 0, null)).toBe(false);
  });

  it('T-09: resolve do maior para o menor navio', () => {
    const { efeitos } = resolver(defesa(), [ordem('corveta', 2, 0), ordem('porta_avioes', 2, 1), ordem('submarino', 2, 2), ordem('fragata', 2, 3)], acaso);
    expect(efeitos.map((e) => e.navio)).toEqual(['porta_avioes', 'fragata', 'submarino', 'corveta']);
  });

  it('T-10: casa vizinha a um acerto continua livre', () => {
    expect(ordensValidas([ordem('corveta', 11, 1)], 3, NAVIOS, (i) => i === indice({ l: 11, c: 0 }), null)).toBe(true);
  });

  it('T-12: a Corveta só afunda no segundo acerto', () => {
    const d = defesa();
    expect(resolver(d, [ordem('fragata', 11, 0)], acaso).efeitos[0]).toMatchObject({ casas: [{ estado: 'acerto' }], afundados: [] });
    expect(resolver(d, [ordem('fragata', 11, 1)], acaso).efeitos[0]!.afundados).toEqual([{ id: 'corveta', l: 11, c: 0, o: 'h' }]);
    expect(naviosVivos(d)).not.toContain('corveta');
  });

  it('T-13: a boia do canto só é identificada após as duas vizinhas', () => {
    const d = defesa();
    const primeira = resolver(d, [ordem('fragata', 13, 13)], acaso);
    expect(primeira.efeitos[0]).toMatchObject({ casas: [{ estado: 'acerto' }], afundados: [] });
    expect(primeira.boias).toEqual([]);
    expect(resolver(d, [ordem('fragata', 12, 13)], acaso).boias).toEqual([]);
    expect(resolver(d, [ordem('fragata', 13, 12)], acaso).boias).toEqual([{ l: 13, c: 13 }]);
    expect(resolver(d, [ordem('fragata', 12, 12)], acaso).boias).toEqual([]);
  });

  it('T-34: o sexto navio encerra, mesmo com boias intactas', () => {
    const casas = FROTA.filter((p) => ehNavio(p.id)).flatMap(casasDa);
    const ultima = casas.pop()!;
    const d = defesa(...casas);
    expect(resolver(d, [], acaso).fim).toBe(false);
    expect(resolver(d, [ordem('fragata', Math.floor(ultima / 14), ultima % 14)], acaso).fim).toBe(true);
  });

  it('quem ataca recusa respostas impossíveis', () => {
    const o = [ordem('fragata', 11, 1)];
    const certo = resolver(defesa(), o, acaso);
    expect(registrar(visao(), o, certo, acaso)).toBe(true);
    expect(registrar(visao(), o, { ...certo, fim: true }, acaso)).toBe(false);
    expect(registrar(visao(), o, { ...certo, efeitos: [] }, acaso)).toBe(false);
    expect(registrar(visao(), o, { ...certo, boias: [{ l: 0, c: 0 }] }, acaso)).toBe(false);
    const falsoNaufragio = { ...certo, efeitos: [{ ...certo.efeitos[0]!, afundados: [FROTA[5]!] }] };
    expect(registrar(visao(), o, falsoNaufragio, acaso)).toBe(false);
  });
});

describe('lacre e conferência', () => {
  it('SHA-256 igual ao do Node, inclusive nas bordas de bloco', () => {
    const textos = ['', 'abc', 'água 🚢', ...[55, 56, 63, 64, 65, 119, 120, 1000].map((n) => randomBytes(n).toString('hex').slice(0, n))];
    for (const t of textos) expect(sha256(t)).toBe(createHash('sha256').update(t).digest('hex'));
  });

  it('o lacre ignora a ordem das peças e muda com qualquer posição', () => {
    expect(lacrarFrota([...FROTA].reverse(), 'sal')).toBe(lacrarFrota(FROTA, 'sal'));
    const outra = FROTA.map((p) => (p.id === 'corveta' ? { ...p, c: 1 } : p));
    expect(lacrarFrota(outra, 'sal')).not.toBe(lacrarFrota(FROTA, 'sal'));
  });

  it('T-44 (regras): aponta o turno em que "água" escondeu um acerto', () => {
    const d = defesa();
    const lances = [ordem('fragata', 0, 0), ordem('fragata', 0, 1), ordem('fragata', 2, 0)].map((o, n) => ({
      turno: n * 2 + 1,
      ordens: [o],
      resultado: resolver(d, [o], acaso),
      doRival: false,
      acaso,
    }));
    expect(divergencias(FROTA, new Map(), lances)).toEqual([]);
    lances[1]!.resultado.efeitos[0]!.casas[0] = { l: 0, c: 1, estado: 'agua' };
    expect(divergencias(FROTA, new Map(), lances)).toEqual([3]);
  });
});
