// Os símbolos dos jogadores: desenhos chapados, em poucas cores. A ordem não pode mudar, porque o número viaja na rede.

import { TOTAL_RETRATOS } from '../rede/protocolo';
import { el } from './dom';

const C = '#e6dcc8';
const L = '#e8772e';
const linha = (d: string, cor = C, largura = 3.5) => `<path d="${d}" fill="none" stroke="${cor}" stroke-width="${largura}" stroke-linecap="round" stroke-linejoin="round"/>`;
const cheio = (d: string, cor = C) => `<path d="${d}" fill="${cor}"/>`;
const roda = (r: number, largura: number, cor = C, extra = '') => `<circle cx="24" cy="24" r="${r}" fill="none" stroke="${cor}" stroke-width="${largura}" ${extra}/>`;
const giros = (quantos: number, d: string) => Array.from({ length: quantos }, (_, n) => `<g transform="rotate(${(360 / quantos) * n} 24 24)">${d}</g>`).join('');

const SIMBOLOS: readonly { nome: string; fundo: string; desenho: string }[] = [
  { nome: 'Âncora', fundo: '#2f4a4a', desenho: `<circle cx="24" cy="11" r="3.5" fill="none" stroke="${L}" stroke-width="3"/>${linha('M24 15v23M17 20h14')}${linha('M10 27c1 7 6 11 14 11s13-4 14-11')}${cheio('M10 22l5 7-9 1zM38 22l-5 7 9 1z')}` },
  { nome: 'Leme', fundo: '#5a3a28', desenho: `${giros(8, linha('M24 15V6'))}${roda(10.5, 4)}<circle cx="24" cy="24" r="4" fill="${L}"/>` },
  { nome: 'Farol', fundo: '#33383c', desenho: `${cheio('M29 13l13-5v11zM19 13L6 8v11z', L)}${cheio('M20 18h8l3 21H17zM15 39h18v3H15zM20 10h8v7h-8zM24 5l6 5H18z')}${cheio('M19.2 24h9.6l.7 5H18.5zM17.8 34h12.4l.6 4H17.3z', L)}` },
  { nome: 'Bússola', fundo: '#4a4636', desenho: `${roda(16, 3)}<g transform="rotate(32 24 24)">${cheio('M24 11l5 13H19z', L)}${cheio('M24 37l5-13H19z')}</g>` },
  { nome: 'Boia', fundo: '#27474c', desenho: `${roda(12, 9)}${roda(12, 9, L, 'stroke-dasharray="9.425 9.425" stroke-dashoffset="4.712"')}` },
  { nome: 'Sino', fundo: '#4b2f2a', desenho: `${linha('M24 7v4')}${cheio('M24 10c7 0 10 5 10 12 0 6 1 9 5 12H9c4-3 5-6 5-12 0-7 3-12 10-12z')}<circle cx="24" cy="38" r="3.5" fill="${L}"/>` },
  { nome: 'Tridente', fundo: '#36402f', desenho: `${linha('M24 9v33M12 14v6c0 6 5 8 12 8s12-2 12-8v-6')}${cheio('M24 4l5 8H19zM12 8l4.5 8h-9zM36 8l4.5 8h-9z', L)}` },
  { nome: 'Onda', fundo: '#3b4550', desenho: `${linha('M7 17q4.25-6 8.5 0t8.5 0 8.5 0 8.5 0', L, 4)}${linha('M7 26q4.25-6 8.5 0t8.5 0 8.5 0 8.5 0', C, 4)}${linha('M7 35q4.25-6 8.5 0t8.5 0 8.5 0 8.5 0', C, 4)}` },
];

export function retratoDe(n = 0, classe = ''): HTMLImageElement {
  const { fundo, desenho } = SIMBOLOS[n] ?? SIMBOLOS[0]!;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M0 0h48v48H0z" fill="${fundo}"/>${desenho}</svg>`;
  return el('img', { class: `retrato ${classe}`.trim(), 'data-simbolo': String(n), src: `data:image/svg+xml,${encodeURIComponent(svg)}`, alt: '', width: '96', height: '96' });
}

/** Escolha do símbolo, com setas do teclado como em qualquer grupo de opções. */
export function escolherRetrato(inicial: number, aoMudar: (n: number) => void): HTMLElement {
  return el(
    'fieldset',
    { class: 'simbolos' },
    el('legend', {}, 'Seu símbolo'),
    ...Array.from({ length: TOTAL_RETRATOS }, (_, n) => {
      const { nome } = SIMBOLOS[n]!;
      const opcao = el('input', { type: 'radio', name: 'simbolo', value: String(n), 'aria-label': nome, change: () => aoMudar(n) });
      opcao.checked = n === inicial;
      return el('label', { title: nome }, opcao, retratoDe(n));
    }),
  );
}
