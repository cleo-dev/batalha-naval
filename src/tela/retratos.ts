// Os oito capitães pintados por `npm run arte capitao`. A ordem é a de arte/capitaes.ts.

import { TOTAL_RETRATOS } from '../rede/protocolo';
import { el } from './dom';

const CAPITAES = ['Barba de Sal', 'Maré Cheia', 'Ferrugem', 'Inverno', 'Olho Só', 'Neblina', 'Bigode', 'Brasa'] as const;

export function retratoDe(n = 0, classe = ''): HTMLImageElement {
  return el('img', { class: `retrato ${classe}`.trim(), src: `${import.meta.env.BASE_URL}arte/capitao-${n}.webp`, alt: '', width: '400', height: '500' });
}

/** Escolha do capitão, com setas do teclado como em qualquer grupo de opções. */
export function escolherRetrato(inicial: number, aoMudar: (n: number) => void): HTMLElement {
  return el(
    'fieldset',
    { class: 'capitaes' },
    el('legend', {}, 'Seu capitão'),
    ...Array.from({ length: TOTAL_RETRATOS }, (_, n) => {
      const opcao = el('input', { type: 'radio', name: 'capitao', value: String(n), 'aria-label': CAPITAES[n]!, change: () => aoMudar(n) });
      opcao.checked = n === inicial;
      return el('label', { title: CAPITAES[n]! }, opcao, retratoDe(n));
    }),
  );
}
