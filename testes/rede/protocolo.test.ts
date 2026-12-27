import { describe, expect, it } from 'vitest';
import { TAMANHO_MAXIMO, VERSAO_PROTOCOLO, escreverMensagem, lerMensagem, limparTexto } from '../../src/rede/protocolo';

const id = 'abcdefghjkmnp234';
const cru = (parte: object) => JSON.stringify({ v: VERSAO_PROTOCOLO, seq: 1, ...parte });

describe('protocolo', () => {
  it('lê o retrato do `ola` e ignora um inválido sem recusar o jogador', () => {
    const ler = (retrato: unknown) => lerMensagem(JSON.stringify({ v: VERSAO_PROTOCOLO, seq: 0, tipo: 'ola', dados: { nome: 'Ana', idJogador: 'a'.repeat(16), retrato } }));
    expect(ler(7)).toMatchObject({ ok: true, envelope: { dados: { retrato: 7 } } });
    for (const ruim of [8, -1, 1.5, '3', null, {}]) {
      const lido = ler(ruim);
      expect(lido).toMatchObject({ ok: true, envelope: { dados: { nome: 'Ana' } } });
      expect(JSON.stringify(lido)).not.toContain('retrato');
    }
  });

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
    ['seq negativo', cru({ seq: -1, tipo: 'revanche', dados: {} })],
    ['seq quebrado', cru({ seq: 1.5, tipo: 'revanche', dados: {} })],
    ['ataque fora do tabuleiro', cru({ tipo: 'ataque', dados: { turno: 1, porTempo: false, numero: '0'.repeat(64), ordens: [{ navio: 'corveta', acao: 'padrao', casa: { l: 14, c: 0 } }] } })],
    ['boia atirando', cru({ tipo: 'ataque', dados: { turno: 1, porTempo: false, numero: '0'.repeat(64), ordens: [{ navio: 'boia_1', acao: 'padrao', casa: { l: 1, c: 0 } }] } })],
    ['especial de outro navio', cru({ tipo: 'ataque', dados: { turno: 1, porTempo: false, numero: '0'.repeat(64), ordens: [{ navio: 'corveta', acao: 'radar', casa: { l: 1, c: 0 } }] } })],
    ['escudo que conta a posição', cru({ tipo: 'ataque', dados: { turno: 1, porTempo: false, numero: '0'.repeat(64), ordens: [{ navio: 'corveta', acao: 'escudo', casa: { l: 1, c: 0 }, lacre: '0'.repeat(64) }] } })],
    ['lacre curto', cru({ tipo: 'lacre', dados: { frota: 'ab', sorteio: 'ab' } })],
    ['frota com peça inventada', cru({ tipo: 'revelar', dados: { frota: [{ id: 'canoa', l: 0, c: 0, o: 'h' }], sal: '0'.repeat(64), escudos: [] } })],
    ['nome vazio', cru({ tipo: 'ola', dados: { nome: '  ', idJogador: id } })],
    ['identificador inválido', cru({ tipo: 'ola', dados: { nome: 'Ana', idJogador: '../x' } })],
    ['motivo desconhecido', cru({ tipo: 'recusa', dados: { motivo: 'x' } })],
    ['grande demais', cru({ tipo: 'revanche', dados: { texto: 'a'.repeat(TAMANHO_MAXIMO) } })],
  ])('recusa mensagem inválida: %s', (_nome, bruto) => {
    expect(lerMensagem(bruto)).toEqual({ ok: false, motivo: 'invalida' });
  });

  it('distingue versão diferente, mas entende a recusa em qualquer versão', () => {
    expect(lerMensagem(cru({ v: 99, tipo: 'revanche', dados: {} }))).toEqual({ ok: false, motivo: 'versao' });
    expect(lerMensagem(cru({ v: 99, tipo: 'recusa', dados: { motivo: 'versao' } })).ok).toBe(true);
  });

  it('limpa caracteres invisíveis e corta sem quebrar emoji', () => {
    expect(limparTexto('  A\u0000n\u202Ea \n b ', 20)).toBe('A n a b');
    expect(limparTexto('🚢🚢🚢', 2)).toBe('🚢🚢');
  });
});
