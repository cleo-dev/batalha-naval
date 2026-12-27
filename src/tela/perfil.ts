// Os navios vistos de lado, na cena de combate. A arte (arte/estudio.ts) e a tela usam a mesma câmera,
// então um ponto do modelo 3D (a boca do canhão, a chaminé) cai no lugar certo da imagem.

import type { NavioId } from '../regras/constantes';

export const PERFIL = {
  giro: 0.32, // a câmera fica um pouco para o lado da proa
  altura: 0.25, // e um pouco acima da água
  acima: 2, // casas acima e abaixo da linha d'água
  abaixo: 0.6,
  folga: 1.2,
  escala: 110, // pixels por casa
};

type Lugar = readonly [x: number, y: number, z?: number];
export const NAVIOS_DE_LADO: Record<NavioId, { comprimento: number; canhao: Lugar; antena: Lugar; chamines: readonly Lugar[] }> = {
  porta_avioes: { comprimento: 6, canhao: [2.5, 0.62, -0.1], antena: [0.25, 1.7, 0.56], chamines: [[-0.16, 1.15, 0.56]] },
  cruzador: { comprimento: 5, canhao: [2, 0.58], antena: [0.2, 1.5], chamines: [[-0.22, 0.95], [-0.72, 0.89]] },
  destroyer: { comprimento: 4, canhao: [1.62, 0.5], antena: [0.34, 1.3], chamines: [[-0.05, 0.68], [-0.48, 0.62]] },
  fragata: { comprimento: 3, canhao: [1.02, 0.57], antena: [0.08, 1.2], chamines: [[-0.3, 0.6]] },
  submarino: { comprimento: 3, canhao: [0.24, 0.66], antena: [0.22, 1.02], chamines: [] },
  corveta: { comprimento: 2, canhao: [0.8, 0.42], antena: [-0.5, 0.55], chamines: [[-0.1, 0.62]] },
};

/** Ponto do modelo na imagem, em casas a partir do meio da linha d'água; y cresce para baixo. */
export function naImagem([x, y, z = 0]: Lugar): { x: number; y: number } {
  const { giro, altura } = PERFIL;
  return {
    x: x * Math.cos(giro) - z * Math.sin(giro),
    y: x * Math.sin(giro) * Math.sin(altura) - y * Math.cos(altura) + z * Math.cos(giro) * Math.sin(altura),
  };
}
