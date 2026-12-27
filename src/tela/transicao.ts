// O movimento entre uma cena e outra: a câmera que desliza ou se aproxima e a fusão entre telas.

import { animado } from './vista';

/** Onde o mapa aparece: o centro da grade, em pixels da janela, e o lado de uma casa. */
export type Enquadre = { x: number; y: number; casa: number };

/** Sai devagar, atravessa e chega devagar. */
export const suavizar = (k: number): number => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);

/** Chama `passo` a cada quadro, de 0 a 1. Com a aba escondida não há quadros, então vai direto ao fim. */
export function correr(dura: number, passo: (k: number) => void, acabou: () => void = () => {}): () => void {
  const inicio = performance.now();
  let quadro = 0;
  const parar = () => {
    cancelAnimationFrame(quadro);
    clearTimeout(garantia);
  };
  const terminar = () => {
    parar();
    passo(1);
    acabou();
  };
  const garantia = setTimeout(terminar, dura + 400);
  const andar = () => {
    const k = (performance.now() - inicio) / dura;
    if (k >= 1) return terminar();
    passo(suavizar(Math.max(0, k)));
    quadro = requestAnimationFrame(andar);
  };
  andar();
  return parar;
}

const SAIDA = 450;
const ENTRADA = 900;

/** Troca o conteúdo de `pai` com fusão: o que sai fica parado onde estava enquanto some. */
export function trocar(pai: HTMLElement, ...novos: HTMLElement[]): void {
  for (const novo of novos) {
    novo.classList.remove('saindo');
    novo.inert = false;
    novo.removeAttribute('style');
  }
  const velhos = [...pai.children].filter((x): x is HTMLElement => x instanceof HTMLElement && !novos.includes(x));
  if (!animado() || document.hidden || !velhos.length) {
    pai.replaceChildren(...novos);
    return;
  }
  const lugares = velhos.map((v) => v.getBoundingClientRect());
  for (const [i, velho] of velhos.entries()) {
    if (velho.classList.contains('saindo')) {
      velho.remove();
      continue;
    }
    const { left, top, width, height } = lugares[i]!;
    velho.classList.remove('entrando');
    velho.classList.add('saindo');
    velho.inert = true;
    velho.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:${width}px;height:${height}px;margin:0`;
    setTimeout(() => velho.classList.contains('saindo') && velho.remove(), SAIDA);
  }
  for (const novo of novos) {
    novo.classList.add('entrando');
    setTimeout(() => novo.classList.remove('entrando'), ENTRADA);
  }
  pai.append(...novos);
}
