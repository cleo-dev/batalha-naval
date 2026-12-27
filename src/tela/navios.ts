// Imagens das peças, geradas por `npm run arte` a partir dos modelos em arte/.

import { TAMANHOS, type PecaId } from '../regras/constantes';
import { PECAS, type Peca } from '../regras/pecas';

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

const guardadas = new Map<string, HTMLImageElement>();

/** Baixa antes da hora, para girar ou afundar sem piscar. */
export function adiantarImagens(plana: boolean): void {
  for (const afundada of [false, true]) {
    for (const id of PECAS) {
      for (const o of ['h', 'v'] as const) {
        const { url } = retrato({ id, o, l: 0, c: 0 }, afundada, plana);
        if (guardadas.has(url)) continue;
        const imagem = new Image();
        imagem.src = url;
        guardadas.set(url, imagem);
      }
    }
  }
}

const opacos = new Map<string, { lado: number; alfa: Uint8ClampedArray }>();

/** Diz se há casco no ponto (0 a 1) da imagem. A espuma em volta é meio transparente e não conta. */
export function pintadoEm(imagem: HTMLImageElement, u: number, v: number): boolean {
  if (u < 0 || v < 0 || u >= 1 || v >= 1 || !imagem.complete || !imagem.naturalWidth) return false;
  const url = imagem.src;
  let mapa = opacos.get(url);
  if (!mapa) {
    const lado = 128;
    const tela = document.createElement('canvas');
    tela.width = tela.height = lado;
    const pincel = tela.getContext('2d', { willReadFrequently: true })!;
    pincel.drawImage(imagem, 0, 0, lado, lado);
    mapa = { lado, alfa: pincel.getImageData(0, 0, lado, lado).data };
    opacos.set(url, mapa);
  }
  return mapa.alfa[(Math.floor(v * mapa.lado) * mapa.lado + Math.floor(u * mapa.lado)) * 4 + 3]! > 170;
}
