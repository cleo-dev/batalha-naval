// Lupa para o dedo: segurar sobre o tabuleiro amplia as casas em volta e soltar escolhe a do centro.

import { LADO } from '../regras/constantes';
import { dentro, indice, nomeDaCasa, type Casa } from '../regras/pecas';
import { el } from './dom';
import type { Tabuleiro } from './tabuleiro';

const ESPERA = 220;
const RAIO = 2; // 5x5 casas

export function ligarLupa(tabuleiro: Tabuleiro, pode: () => boolean, escolher: (casa: Casa) => void): void {
  const { raiz } = tabuleiro;
  const casas = Array.from({ length: (RAIO * 2 + 1) ** 2 }, () => el('span', { class: 'casa' }));
  const nome = el('b');
  const lupa = el('div', { class: 'lupa', 'aria-hidden': 'true' }, el('div', {}, ...casas), nome);
  let espera: ReturnType<typeof setTimeout> | undefined;
  let aberta = false;
  let engolir = false;
  let atual: Casa | null = null;

  const mostrar = (x: number, y: number) => {
    const { l, c } = tabuleiro.lugarEm(x, y);
    const prender = (n: number) => Math.max(0, Math.min(LADO - 1, Math.floor(n)));
    atual = { l: prender(l), c: prender(c) };
    casas.forEach((quadro, n) => {
      const casa = { l: atual!.l + Math.floor(n / (RAIO * 2 + 1)) - RAIO, c: atual!.c + (n % (RAIO * 2 + 1)) - RAIO };
      tabuleiro.copiarCasa(dentro(casa) ? indice(casa) : null, quadro);
      quadro.classList.toggle('cursor', n === (casas.length - 1) / 2);
    });
    nome.textContent = nomeDaCasa(atual);
    const largura = 190;
    lupa.style.left = `${Math.max(6, Math.min(innerWidth - largura - 6, x - largura / 2))}px`;
    lupa.style.top = `${y > 270 ? y - 265 : y + 60}px`;
  };
  const fechar = () => {
    clearTimeout(espera);
    aberta = false;
    lupa.remove();
  };

  raiz.addEventListener('pointerdown', (e) => {
    engolir = false;
    if (e.pointerType !== 'touch' || !e.isPrimary || !pode() || !(e.target as Element).closest('.casa')) return fechar();
    const { clientX, clientY } = e;
    clearTimeout(espera);
    espera = setTimeout(() => {
      aberta = engolir = true;
      raiz.append(lupa);
      mostrar(clientX, clientY);
    }, ESPERA);
  });
  raiz.addEventListener('pointermove', (e) => aberta && e.isPrimary && mostrar(e.clientX, e.clientY));
  raiz.addEventListener('pointerup', () => {
    const casa = aberta ? atual : null;
    fechar();
    if (casa && pode()) escolher(casa);
  });
  raiz.addEventListener('pointercancel', fechar); // a página rolou
  raiz.addEventListener('touchmove', (e) => aberta && e.cancelable && e.preventDefault(), { passive: false });
  raiz.addEventListener('contextmenu', (e) => aberta && e.preventDefault());
  // O clique que o navegador manda depois de soltar já foi tratado.
  raiz.addEventListener(
    'click',
    (e) => {
      if (!engolir) return;
      engolir = false;
      e.stopPropagation();
    },
    { capture: true },
  );
}
