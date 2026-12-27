// O desenho da área de cada ataque, tirado das próprias regras.

import { areaDe } from '../regras/areas';
import type { Acao } from '../regras/constantes';
import { indice } from '../regras/pecas';
import { el } from './dom';

const CENTRO = { l: 6, c: 6 };

/** Quadro de 9x9 casas com a área pintada. */
export function miniatura(acao: Acao): HTMLElement {
  if (acao === 'pulso') return el('span', { class: 'miniatura vazia', 'aria-hidden': 'true' }, 'vez');
  const area = new Set(acao === 'torpedo' ? [...areaDe(acao, CENTRO, 'direita').slice(0, 7), ...areaDe('artilharia_pesada', { l: 6, c: 7 })] : areaDe(acao, CENTRO, 'h'));
  return el(
    'span',
    { class: 'miniatura', 'aria-hidden': 'true', 'data-tipo': ['radar', 'sonar', 'satelite', 'escudo'].includes(acao) ? 'informa' : 'ataca' },
    ...Array.from({ length: 81 }, (_, n) => el('i', area.has(indice({ l: 2 + Math.floor(n / 9), c: 2 + (n % 9) })) ? { class: 'cheia' } : {})),
  );
}
