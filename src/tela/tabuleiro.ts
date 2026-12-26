import { LADO, TAMANHOS, TOTAL_CASAS } from '../regras/constantes';
import { casaDe, dentro, indice, nomeDaCasa, type Casa, type Peca } from '../regras/pecas';
import { el } from './dom';
import { imagemDaAgua, imagemDaPeca } from './navios';

export type MarcaVisual = 'agua' | 'acerto' | 'afundado' | 'boia';
export type PecaVisual = { peca: Peca; estado: 'inteira' | 'afundada' | 'valida' | 'invalida' };
export type Quadro = {
  marcas: readonly (MarcaVisual | null)[];
  pecas: readonly PecaVisual[];
  /** Texto da mira (número do navio) por casa. */
  miras?: ReadonlyMap<number, string>;
  cursor?: number | null;
  ativo?: boolean;
};

const DITOS: Record<MarcaVisual, string> = { agua: 'água', acerto: 'acerto', afundado: 'navio afundado', boia: 'boia' };
const SETAS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/**
 * Grade de 14x14 em HTML: cada casa é um botão. A vista isométrica é a mesma grade inclinada por CSS,
 * então mira, teclado e leitor de tela funcionam igual nas duas.
 */
export class Tabuleiro {
  readonly raiz: HTMLElement;
  private readonly casas: HTMLButtonElement[];
  private readonly camada = el('div', { class: 'pecas', 'aria-hidden': 'true' });
  private readonly leitura = el('p', { class: 'leitura', 'aria-hidden': 'true' });
  private readonly desenhadas = new Map<string, HTMLElement>();
  private marcas: readonly (MarcaVisual | null)[] = [];
  private foco = 0;

  constructor(
    rotulo: string,
    acoes: { escolher?(casa: Casa): void; passar?(casa: Casa): void } = {},
  ) {
    this.casas = Array.from({ length: TOTAL_CASAS }, (_, i) =>
      el('button', { type: 'button', class: 'casa', 'data-i': String(i), tabindex: i ? '-1' : '0' }),
    );
    const linhas = Array.from({ length: LADO }, (_, l) =>
      el('div', { role: 'row', class: 'fileira' }, ...this.casas.slice(l * LADO, (l + 1) * LADO)),
    );
    for (const casa of this.casas) casa.setAttribute('role', 'gridcell');

    const alvo = (evento: Event): Casa | null => {
      const botao = (evento.target as Element).closest<HTMLElement>('.casa');
      return botao ? casaDe(Number(botao.dataset.i)) : null;
    };
    const sobre = (evento: Event) => {
      const casa = alvo(evento);
      if (!casa) return;
      this.leitura.textContent = nomeDaCasa(casa);
      acoes.passar?.(casa);
    };
    const grade = el(
      'div',
      {
        role: 'grid',
        'aria-label': rotulo,
        class: 'grade',
        click: (evento) => {
          const casa = alvo(evento);
          if (!casa) return;
          this.focar(indice(casa), false);
          acoes.escolher?.(casa);
        },
        pointerover: sobre,
        focusin: sobre,
        pointerleave: () => (this.leitura.textContent = ''),
        keydown: (evento) => {
          const passo = SETAS[(evento as KeyboardEvent).key];
          const casa = alvo(evento);
          if (!passo || !casa) return;
          evento.preventDefault();
          const nova = { l: casa.l + passo[0], c: casa.c + passo[1] };
          if (dentro(nova)) this.focar(indice(nova), true);
        },
      },
      ...linhas,
    );
    const plano = el(
      'div',
      { class: 'plano' },
      el('div', { class: 'letras', 'aria-hidden': 'true' }, ...Array.from({ length: LADO }, (_, n) => el('span', {}, String.fromCharCode(65 + n)))),
      el('div', { class: 'numeros', 'aria-hidden': 'true' }, ...Array.from({ length: LADO }, (_, n) => el('span', {}, String(n + 1)))),
      this.camada,
      grade,
    );
    plano.style.setProperty('--agua-pintada', `url(${imagemDaAgua()})`);
    this.raiz = el(
      'section',
      { class: 'regiao', 'aria-label': rotulo },
      el('h2', {}, rotulo),
      el('div', { class: 'moldura' }, plano),
      this.leitura,
    );
  }

  focar(i: number, mover: boolean): void {
    this.casas[this.foco]!.tabIndex = -1;
    this.foco = i;
    this.casas[i]!.tabIndex = 0;
    if (mover) this.casas[i]!.focus();
  }

  atualizar({ marcas, pecas, miras, cursor = null, ativo = false }: Quadro): void {
    this.raiz.classList.toggle('ativo', ativo);
    const primeira = !this.marcas.length;
    let atraso = 0;
    for (const [i, casa] of this.casas.entries()) {
      const marca = marcas[i] ?? null;
      const mira = miras?.get(i);
      if (marca) {
        // Só o que acabou de chegar é animado, em sequência.
        if (!primeira && !this.marcas[i]) {
          casa.classList.add('nova');
          casa.style.setProperty('--atraso', `${atraso++ * 160}ms`);
        }
        casa.dataset.marca = marca;
      } else {
        delete casa.dataset.marca;
        casa.classList.remove('nova');
      }
      if (mira) casa.dataset.mira = mira;
      else delete casa.dataset.mira;
      casa.classList.toggle('cursor', cursor === i);
      const dito = [nomeDaCasa(casaDe(i)), marca && DITOS[marca], mira && `na mira do navio ${mira}`].filter(Boolean).join(', ');
      if (casa.getAttribute('aria-label') !== dito) casa.setAttribute('aria-label', dito);
    }
    this.marcas = [...marcas];
    this.desenharPecas(pecas);
  }

  private desenharPecas(pecas: readonly PecaVisual[]): void {
    const atuais = new Set<string>();
    for (const { peca, estado } of pecas) {
      atuais.add(peca.id);
      let desenho = this.desenhadas.get(peca.id);
      if (!desenho) {
        desenho = el('div', { class: 'peca' });
        this.desenhadas.set(peca.id, desenho);
        this.camada.append(desenho);
      }
      const [largura, comprimento] = TAMANHOS[peca.id];
      const parte = (n: number) => `${(n / LADO) * 100}%`;
      desenho.dataset.estado = estado;
      desenho.dataset.o = peca.o;
      Object.assign(desenho.style, {
        left: parte(peca.c),
        top: parte(peca.l),
        width: parte(comprimento),
        height: parte(largura),
        backgroundImage: `url(${imagemDaPeca(peca.id, estado === 'afundada')})`,
      });
    }
    for (const [id, desenho] of this.desenhadas) {
      if (atuais.has(id)) continue;
      desenho.remove();
      this.desenhadas.delete(id);
    }
  }
}
