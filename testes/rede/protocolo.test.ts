import { describe, expect, it } from 'vitest';
import { TAMANHO_MAXIMO, VERSAO_PROTOCOLO, escreverMensagem, lerMensagem, limparTexto } from '../../src/rede/protocolo';

const id = 'abcdefghjkmnp234';
const cru = (parte: object) => JSON.stringify({ v: VERSAO_PROTOCOLO, seq: 1, ...parte });

describe('protocolo', () => {
  it('lê de volta o que escreve', () => {
    const mensagem = { tipo: 'ola', dados: { nome: 'Ana', idJogador: id } } as const;
    expect(lerMensagem(escreverMensagem(mensagem, 7))).toEqual({
      ok: true,
      envelope: { v: VERSAO_PROTOCOLO, seq: 7, ...mensagem },
    });
  });

  it.each([
    ['não é texto', 42],
    ['não é JSON', '{'],
    ['lista', '[]'],
    ['nulo', 'null'],
    ['tipo desconhecido', cru({ tipo: 'xis', dados: {} })],
    ['tipo herdado de objeto', cru({ tipo: 'constructor', dados: {} })],
    ['sem dados', cru({ tipo: 'ola' })],
    ['seq negativo', cru({ seq: -1, tipo: 'teste', dados: { texto: 'a' } })],
    ['seq quebrado', cru({ seq: 1.5, tipo: 'teste', dados: { texto: 'a' } })],
    ['nome vazio', cru({ tipo: 'ola', dados: { nome: '  ', idJogador: id } })],
    ['identificador inválido', cru({ tipo: 'ola', dados: { nome: 'Ana', idJogador: '../x' } })],
    ['motivo desconhecido', cru({ tipo: 'recusa', dados: { motivo: 'x' } })],
    ['grande demais', cru({ tipo: 'teste', dados: { texto: 'a'.repeat(TAMANHO_MAXIMO) } })],
  ])('recusa mensagem inválida: %s', (_nome, bruto) => {
    expect(lerMensagem(bruto)).toEqual({ ok: false, motivo: 'invalida' });
  });

  it('distingue versão diferente, mas entende a recusa em qualquer versão', () => {
    expect(lerMensagem(cru({ v: 99, tipo: 'teste', dados: { texto: 'a' } }))).toEqual({ ok: false, motivo: 'versao' });
    expect(lerMensagem(cru({ v: 99, tipo: 'recusa', dados: { motivo: 'versao' } })).ok).toBe(true);
  });

  it('limpa caracteres invisíveis e corta sem quebrar emoji', () => {
    expect(limparTexto('  A\u0000n\u202Ea \n b ', 20)).toBe('A n a b');
    expect(limparTexto('🚢🚢🚢', 2)).toBe('🚢🚢');
  });
});
