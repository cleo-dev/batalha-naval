// Traduz o estado da partida para o que cada tabuleiro mostra.

import type { Estado } from '../partida/estado';
import { TOTAL_CASAS } from '../regras/constantes';
import { casasDa, indice } from '../regras/pecas';
import type { MarcaVisual, PecaVisual, Quadro } from './tabuleiro';

export function meuQuadro(e: Estado): Quadro {
  const ocupadas = new Set(e.defesa.frota.flatMap(casasDa));
  const destrocos = new Set(
    e.defesa.frota.map(casasDa).filter((casas) => casas.every((i) => e.defesa.atingidas.has(i))).flat(),
  );
  const marcas = Array.from({ length: TOTAL_CASAS }, (_, i): MarcaVisual | null => {
    if (!e.defesa.atingidas.has(i)) return null;
    return destrocos.has(i) ? 'afundado' : ocupadas.has(i) ? 'acerto' : 'agua';
  });
  const pecas = e.defesa.frota.map((peca): PecaVisual => ({
    peca,
    estado: casasDa(peca).every((i) => e.defesa.atingidas.has(i)) ? 'afundada' : 'inteira',
  }));
  return { marcas, pecas, escudo: new Set(e.defesa.escudo?.casas) };
}

export function quadroInimigo(e: Estado): Quadro {
  const boias = new Set(e.visao.boias.map(indice));
  const destrocos = new Set(e.visao.afundados.flatMap(casasDa));
  const marcas = e.visao.marcas.map((marca, i): MarcaVisual | null =>
    {
    if (boias.has(i)) return 'boia';
    if (destrocos.has(i)) return 'afundado';
    return marca ?? (e.visao.detectadas.has(i) ? 'detectada' : e.visao.livres.has(i) ? 'livre' : null);
  },
  );
  const afundadas = e.visao.afundados.map((peca): PecaVisual => ({ peca, estado: 'afundada' }));
  const vistas = new Set(e.visao.afundados.map((p) => p.id));
  // Vistas pelo Satélite ou pelo Míssil; no fim, a frota inteira.
  const reveladas = (e.frotaRival ?? e.visao.revelados)
    .filter((p) => !vistas.has(p.id as never))
    .map((peca): PecaVisual => ({ peca, estado: e.frotaRival ? 'inteira' : 'revelada' }));
  return { marcas, pecas: [...afundadas, ...reveladas] };
}
