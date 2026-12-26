import { describe, expect, it } from 'vitest';
import { gerarCodigo, lerCodigoDoLink, montarLink } from '../../src/rede/sala';

describe('convite', () => {
  it('gera códigos distintos que sobrevivem à ida e volta pelo link', () => {
    const codigos = Array.from({ length: 2000 }, gerarCodigo);
    expect(new Set(codigos).size).toBe(codigos.length);
    for (const codigo of codigos) {
      const link = montarLink(codigo, 'https://exemplo.github.io/batalha-naval/?x=1#velho');
      expect(lerCodigoDoLink(new URL(link).hash)).toBe(codigo);
    }
  });

  it.each(['', '#', '#sala=', '#sala=curto', '#sala=ABCDEFGHJKMNP234', '#sala=abcdefghjkmnp2345', '#sala=abcdefghjkmnp10l'])(
    'ignora link inválido: "%s"',
    (hash) => expect(lerCodigoDoLink(hash)).toBeNull(),
  );
});
