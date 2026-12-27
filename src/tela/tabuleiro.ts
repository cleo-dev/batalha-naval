import { LADO, TOTAL_CASAS, type PecaId } from '../regras/constantes';
import { casaDe, casasDa, dentro, indice, nomeDaCasa, type Casa, type Peca } from '../regras/pecas';
import { el } from './dom';
import { pintadoEm, retrato } from './navios';
import { correr, type Enquadre } from './transicao';
import { centroDaPeca, desprojetar, emOrdemDeFundo, projetar, type Ponto } from './projecao';

export type MarcaVisual = 'agua' | 'acerto' | 'afundado' | 'boia' | 'detectada' | 'livre';
export type PecaVisual = { peca: Peca; estado: 'inteira' | 'afundada' | 'valida' | 'invalida' | 'revelada'; solta?: boolean };
/** Quanto falta, em ms, para o tiro cair em cada casa. */
export type Atrasos = ReadonlyMap<number, number>;
export type Quadro = {
  marcas: readonly (MarcaVisual | null)[];
  pecas: readonly PecaVisual[];
  /** Texto da mira (número do navio) por casa. */
  miras?: ReadonlyMap<number, string>;
  cursor?: number | null;
  ativo?: boolean;
  plana?: boolean;
  atrasos?: Atrasos;
  /** Casas da área do tiro em preparo. */
  area?: ReadonlySet<number>;
  /** Casas que a peça escolhida ocupa ou vai ocupar. */
  lugar?: { casas: ReadonlySet<number>; livre: boolean };
  /** Casas protegidas pelo próprio escudo. */
  escudo?: ReadonlySet<number>;
};

const DITOS: Record<MarcaVisual, string> = { agua: 'água', acerto: 'acerto', afundado: 'navio afundado', boia: 'boia', detectada: 'algo detectado', livre: 'sem navio' };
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
  private readonly desenhadas = new Map<string, HTMLImageElement>();
  private readonly fogos = new Map<number, HTMLImageElement>();
  private readonly trocas = new Map<string, ReturnType<typeof setTimeout>>();
  private marcas: readonly (MarcaVisual | null)[] = [];
  private foco = 0;
  private pararVoo: (() => void) | undefined;

  constructor(
    rotulo: string,
    acoes: { escolher?(casa: Casa): void; passar?(casa: Casa): void; /** As águas do rival têm outra cor. */ doRival?: boolean } = {},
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
      el('div', { class: 'agua', 'aria-hidden': 'true' }),
      el('div', { class: 'letras', 'aria-hidden': 'true' }, ...Array.from({ length: LADO }, (_, n) => el('span', {}, String.fromCharCode(65 + n)))),
      el('div', { class: 'numeros', 'aria-hidden': 'true' }, ...Array.from({ length: LADO }, (_, n) => el('span', {}, String(n + 1)))),
    );
    this.raiz = el(
      'section',
      { class: `regiao${acoes.doRival ? ' rival' : ''}`, 'aria-label': rotulo },
      el('h2', {}, rotulo),
      el('div', { class: 'moldura' }, el('div', { class: 'baia', 'aria-hidden': 'true' }), plano, this.camada, el('div', { class: 'plano toques' }, grade)),
      this.leitura,
    );
  }

  focar(i: number, mover: boolean): void {
    this.casas[this.foco]!.tabIndex = -1;
    this.foco = i;
    this.casas[i]!.tabIndex = 0;
    if (mover) this.casas[i]!.focus();
  }

  atualizar({ marcas, pecas, miras, cursor = null, ativo = false, plana = false, atrasos, area, escudo, lugar }: Quadro): void {
    this.raiz.classList.toggle('ativo', ativo);
    this.raiz.classList.toggle('plana', plana);
    const primeira = !this.marcas.length;
    for (const [i, casa] of this.casas.entries()) {
      const marca = marcas[i] ?? null;
      const mira = miras?.get(i);
      if (marca) {
        // Só o que acabou de chegar é animado, quando o tiro cai.
        if (!primeira && this.marcas[i] !== marca) {
          casa.classList.add('nova');
          casa.style.setProperty('--atraso', `${atrasos?.get(i) ?? 0}ms`);
        }
        casa.dataset.marca = marca;
      } else {
        delete casa.dataset.marca;
        casa.classList.remove('nova');
      }
      if (mira) casa.dataset.mira = mira;
      else delete casa.dataset.mira;
      casa.classList.toggle('cursor', cursor === i);
      casa.classList.toggle('area', !!area?.has(i));
      if (lugar?.casas.has(i)) casa.dataset.lugar = lugar.livre ? 'livre' : 'ocupado';
      else delete casa.dataset.lugar;
      casa.classList.toggle('escudo', !!escudo?.has(i));
      const dito = [nomeDaCasa(casaDe(i)), marca && DITOS[marca], mira && `na mira do navio ${mira}`, escudo?.has(i) && 'sob escudo'].filter(Boolean).join(', ');
      if (casa.getAttribute('aria-label') !== dito) casa.setAttribute('aria-label', dito);
    }
    this.marcas = [...marcas];
    this.desenharFogo(plana, atrasos);
    this.desenharPecas(pecas, plana, atrasos);
  }

  /** Fumaça e fogo nas casas atingidas de navios que ainda flutuam. */
  private desenharFogo(plana: boolean, atrasos?: Atrasos): void {
    for (const [i, marca] of this.marcas.entries()) {
      let fogo = this.fogos.get(i);
      if (marca !== 'acerto') {
        fogo?.remove();
        this.fogos.delete(i);
        continue;
      }
      if (!fogo) {
        fogo = el('img', { class: 'fogo', src: `${import.meta.env.BASE_URL}arte/fogo.webp`, alt: '', draggable: 'false' });
        fogo.style.setProperty('--atraso', `${atrasos?.get(i) ?? 0}ms`);
        fogo.style.setProperty('--fase', `${-(i % 7) * 0.37}s`);
        this.fogos.set(i, fogo);
        this.camada.append(fogo);
      }
      const { l, c } = casaDe(i);
      const { x, y } = projetar(l + 0.5, c + 0.5, plana);
      Object.assign(fogo.style, { left: `calc(50% + var(--casa) * ${x})`, top: `calc(50% + var(--casa) * ${y})`, zIndex: String(100 + l + c) });
    }
  }

  private desenharPecas(pecas: readonly PecaVisual[], plana: boolean, atrasos?: Atrasos): void {
    const atuais = new Set<string>();
    for (const [ordem, { peca, estado, solta }] of emOrdemDeFundo(pecas).entries()) {
      atuais.add(peca.id);
      let desenho = this.desenhadas.get(peca.id);
      const nova = !desenho;
      if (!desenho) {
        desenho = el('img', { class: 'peca', alt: '', draggable: 'false' });
        // Cada casco boia no seu ritmo; os grandes, mais devagar.
        const n = this.desenhadas.size;
        desenho.style.setProperty('--ritmo', `${3.1 + casasDa(peca).length * 0.16 + (n % 3) * 0.35}s`);
        desenho.style.setProperty('--fase', `${-((n * 1.37) % 5)}s`);
        this.desenhadas.set(peca.id, desenho);
        this.camada.append(desenho);
      }
      const afundada = estado === 'afundada';
      const espera = Math.max(0, ...casasDa(peca).map((i) => atrasos?.get(i) ?? 0));
      const { url, lado } = retrato(peca, afundada, plana);
      const { x, y } = centroDaPeca(peca, plana);
      const alvo = desenho;
      const mostrar = () => {
        this.trocas.delete(peca.id);
        if (afundada && espera) alvo.classList.add('afundando');
        if (alvo.getAttribute('src') !== url) alvo.src = url;
        alvo.dataset.estado = estado;
        alvo.style.visibility = '';
      };
      if (alvo.dataset.chave !== url) {
        alvo.dataset.chave = url;
        clearTimeout(this.trocas.get(peca.id));
        // O naufrágio e a peça recém-descoberta só aparecem quando o tiro cai; até lá, o navio segue inteiro.
        if (espera && (afundada || nova)) {
          if (nova) alvo.style.visibility = 'hidden';
          else alvo.src = retrato(peca, false, plana).url;
          this.trocas.set(peca.id, setTimeout(mostrar, espera));
        } else mostrar();
      } else if (!espera) {
        // A animação foi pulada: o que estava marcado para depois aparece agora.
        if (this.trocas.has(peca.id)) {
          clearTimeout(this.trocas.get(peca.id));
          mostrar();
        }
        alvo.dataset.estado = estado;
      }
      alvo.classList.toggle('solta', !!solta);
      Object.assign(alvo.style, {
        zIndex: String(solta ? pecas.length : ordem), // a peça arrastada passa por cima das outras
        width: `calc(var(--casa) * ${lado})`,
        left: `calc(50% + var(--casa) * ${x})`,
        top: `calc(50% + var(--casa) * ${y})`,
        rotate: plana && peca.o === 'v' ? '90deg' : '',
      });
    }
    for (const [id, desenho] of this.desenhadas) {
      if (atuais.has(id)) continue;
      desenho.remove();
      this.desenhadas.delete(id);
    }
  }

  /** Repete a aparência de uma casa em outro elemento, para a lupa. */
  copiarCasa(i: number | null, destino: HTMLElement): void {
    const casa = i === null ? null : this.casas[i]!;
    destino.className = casa ? ['casa', ...['area', 'escudo'].filter((x) => casa.classList.contains(x))].join(' ') : 'casa fora';
    for (const dado of ['marca', 'mira'] as const) {
      const valor = casa?.dataset[dado];
      if (valor) destino.dataset[dado] = valor;
      else delete destino.dataset[dado];
    }
  }

  /** A peça desenhada sob um ponto da janela, da frente para o fundo. */
  pecaEm(x: number, y: number): PecaId | null {
    const daFrente = [...this.desenhadas].sort(([, a], [, b]) => Number(b.style.zIndex) - Number(a.style.zIndex));
    for (const [id, desenho] of daFrente) {
      const q = desenho.getBoundingClientRect();
      const u = (x - q.left) / q.width;
      const v = (y - q.top) / q.height;
      if (desenho.style.rotate ? pintadoEm(desenho, v, 1 - u) : pintadoEm(desenho, u, v)) return id as PecaId;
    }
    return null;
  }

  /** Onde o tabuleiro está agora na janela. */
  enquadre(): Enquadre {
    const q = this.camada.getBoundingClientRect();
    return { x: q.left + q.width / 2, y: q.top + q.height / 2, casa: this.casas[0]!.offsetWidth * (q.width / (this.camada.offsetWidth || 1)) };
  }

  /** Chega ao seu lugar vindo de outro, como uma câmera que se move. */
  aproximar(de: Enquadre, dura: number): void {
    this.pousar();
    const { style } = this.raiz;
    const para = this.enquadre();
    if (!para.casa || !de.casa) return;
    const canto = this.raiz.getBoundingClientRect();
    style.transformOrigin = `${para.x - canto.left}px ${para.y - canto.top}px`;
    this.pararVoo = correr(
      dura,
      (k) => (style.transform = `translate(${(de.x - para.x) * (1 - k)}px, ${(de.y - para.y) * (1 - k)}px) scale(${de.casa / para.casa + (1 - de.casa / para.casa) * k})`),
      () => this.pousar(),
    );
  }

  pousar(): void {
    this.pararVoo?.();
    this.pararVoo = undefined;
    this.raiz.style.transform = this.raiz.style.transformOrigin = '';
  }

  /** Linha e coluna, com fração, de um ponto da janela. Pode cair fora do tabuleiro. */
  lugarEm(x: number, y: number): Casa {
    const q = this.camada.getBoundingClientRect();
    const casa = this.casas[0]!.offsetWidth;
    return desprojetar({ x: (x - q.left - q.width / 2) / casa, y: (y - q.top - q.height / 2) / casa }, this.raiz.classList.contains('plana'));
  }

  /** Centro de uma casa, em pixels da janela. */
  pontoDaCasa(i: number): Ponto {
    const q = this.casas[i]!.getBoundingClientRect();
    return { x: q.left + q.width / 2, y: q.top + q.height / 2 };
  }
}
