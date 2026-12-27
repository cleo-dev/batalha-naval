// "Como jogar": regras resumidas e catálogo de especiais, com os desenhos tirados das próprias regras.

import { areaDe } from '../regras/areas';
import { BONUS_ACERTO, BONUS_AGUA_PERTO, BONUS_ESPERA, BONUS_PRIMEIRO_ACERTO, ENERGIA_MAXIMA, ESPECIAIS, especiaisDe, LIMITE_TURNO_1, NAVIOS, NOMES, TAMANHOS, TEMPO_TURNO, TIROS_DO_ESCUDO, type EspecialId } from '../regras/constantes';
import { indice } from '../regras/pecas';
import { el } from './dom';
import { imagemDaPeca } from './navios';
import { controleDeSom } from './som';

const CENTRO = { l: 6, c: 6 };

/** Miniatura 9x9 da área que o especial cobre. */
function desenho(id: EspecialId): HTMLElement {
  const area = new Set(id === 'torpedo' ? [...areaDe(id, CENTRO, 'direita').slice(0, 7), ...areaDe('artilharia_pesada', { l: 6, c: 7 })] : areaDe(id, CENTRO, 'h'));
  return el(
    'span',
    { class: 'miniatura', 'aria-hidden': 'true', 'data-tipo': ['radar', 'sonar', 'satelite', 'escudo'].includes(id) ? 'informa' : 'ataca' },
    ...Array.from({ length: 81 }, (_, n) => el('i', area.has(indice({ l: 2 + Math.floor(n / 9), c: 2 + (n % 9) })) ? { class: 'cheia' } : {})),
  );
}

const topico = (titulo: string, ...linhas: (string | HTMLElement)[]) => el('section', {}, el('h3', {}, titulo), el('ul', {}, ...linhas.map((x) => el('li', {}, x))));

export function abrirAjuda(): void {
  const fechar = el('button', { type: 'button', class: 'principal', click: () => dialogo.close() }, 'Fechar');
  const dialogo: HTMLDialogElement = el(
    'dialog',
    { class: 'ajuda', 'aria-labelledby': 'titulo-ajuda', close: () => dialogo.remove(), click: (e) => e.target === dialogo && dialogo.close() },
    el(
      'div',
      { class: 'folha' },
      el('header', {}, el('h2', { id: 'titulo-ajuda' }, 'Como jogar'), fechar),
      el('p', {}, 'Afunde os 6 navios do rival antes que ele afunde os seus.'),
      el(
        'div',
        { class: 'topicos' },
        topico(
          'A vez',
          'Cada navio vivo pode atirar uma vez: escolha o navio, a ação e a casa. No fim, clique em “Atirar”.',
          `No primeiro turno, só ${LIMITE_TURNO_1} navios atiram.`,
          `Você tem ${TEMPO_TURNO / 1000} segundos. Se o tempo acabar, sai o que já estava mirado; sem mira, a vez passa.`,
          'As 3 boias enganam: contam como acerto, mas não valem para vencer.',
        ),
        topico(
          'Energia',
          `Vai até ${ENERGIA_MAXIMA} e paga os especiais. Cada navio tem a sua.`,
          `Primeiro acerto em uma peça: +${BONUS_PRIMEIRO_ACERTO}. Outro acerto nela: +${BONUS_ACERTO}. Água ao lado de um navio: +${BONUS_AGUA_PERTO}.`,
          `Navio que não atira no turno: +${BONUS_ESPERA}.`,
          'Ser atingido também enche, mais nos navios pequenos.',
        ),
        topico(
          'Atalhos',
          el('span', {}, el('kbd', {}, '1'), ' a ', el('kbd', {}, '6'), ' escolhem o navio e ', el('kbd', {}, 'Q'), ' ', el('kbd', {}, 'W'), ' ', el('kbd', {}, 'E'), ' a ação.'),
          el('span', {}, 'Setas movem pela grade, ', el('kbd', {}, 'Enter'), ' mira, ', el('kbd', {}, 'R'), ' gira e ', el('kbd', {}, 'Ctrl+Enter'), ' atira.'),
          'No celular, toque na casa e acerte com as setas, ou segure o dedo para abrir a lupa.',
          'Clicar na tela pula a animação dos tiros.',
        ),
      ),
      el('div', { class: 'ajustes' }, controleDeSom()),
      el('h3', {}, 'Navios e especiais'),
      el(
        'ul',
        { class: 'catalogo' },
        ...NAVIOS.map((navio) =>
          el(
            'li',
            {},
            el('h4', {}, el('img', { src: imagemDaPeca(navio), alt: '', style: `width:${TAMANHOS[navio][1] * 20}px` }), `${NOMES[navio]} · ${TAMANHOS[navio][0] * TAMANHOS[navio][1]} casas`),
            ...especiaisDe(navio).map((id) =>
              el(
                'div',
                { class: 'especial' },
                id === 'pulso' ? el('span', { class: 'miniatura vazia', 'aria-hidden': 'true' }, 'vez') : desenho(id),
                el('div', {}, el('strong', {}, ESPECIAIS[id].nome), el('b', {}, ` ${ESPECIAIS[id].custo}`), el('p', {}, id === 'escudo' ? `Protege 3x3 do seu campo e absorve ${TIROS_DO_ESCUDO} tiros.` : ESPECIAIS[id].resumo)),
              ),
            ),
          ),
        ),
      ),
    ),
  );
  document.body.append(dialogo);
  dialogo.showModal();
}

export const botaoDeAjuda = (): HTMLButtonElement => el('button', { type: 'button', click: abrirAjuda }, 'Como jogar');
