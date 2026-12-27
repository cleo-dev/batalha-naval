// Imagens das peças, geradas por `npm run arte` a partir dos modelos em arte/.

import { TAMANHOS, type PecaId } from '../regras/constantes';
import type { Peca } from '../regras/pecas';

const PASTA = `${import.meta.env.BASE_URL}arte/`;
const tipo = (id: PecaId) => (id.startsWith('boia') ? 'boia' : id);

export function imagemDaPeca(id: PecaId, afundada = false): string {
  return `${PASTA}${tipo(id)}-topo${afundada ? '-afundado' : ''}.webp`;
}

/** Imagem no tabuleiro e o lado dela, em casas (as folgas são as de arte/estudio.ts). */
export function retrato(peca: Peca, afundada: boolean, plana: boolean): { url: string; lado: number } {
  const [largura, comprimento] = TAMANHOS[peca.id];
  if (plana) return { url: imagemDaPeca(peca.id, afundada), lado: comprimento + 0.7 };
  const vista = peca.o === 'v' && tipo(peca.id) !== 'boia' ? 'v' : 'h';
  return {
    url: `${PASTA}${tipo(peca.id)}-iso-${vista}${afundada ? '-afundado' : ''}.webp`,
    lado: (comprimento + largura) / Math.SQRT2 + 1.7,
  };
}
