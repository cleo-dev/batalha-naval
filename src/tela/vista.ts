import type { Partida } from '../partida/partida';

export type Vista = {
  raiz: HTMLElement;
  /** Quando o estado da partida ou da conexão muda. */
  atualizar(): void;
  /** Algumas vezes por segundo, para o relógio. */
  pulsar(): void;
  /** Milissegundos que ainda precisa ficar na tela, para terminar uma animação. */
  ocupada?(): number;
  tecla?(evento: KeyboardEvent): void;
};

export type Contexto = {
  partida: Partida;
  rival(): string;
  /** Capitão de cada lado. */
  retrato(quem: 'eu' | 'rival'): number;
  conectado(): boolean;
  sair(): void;
};

export const telaPequena = matchMedia('(max-width: 899px)');
export const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)');
export const toque = matchMedia('(pointer: coarse)');

const CHAVE_VISTA = 'batalha-naval:vista';

/** Isométrica por padrão no computador e plana no celular; a escolha do jogador prevalece. */
export function vistaPlana(): boolean {
  try {
    const escolha = localStorage.getItem(CHAVE_VISTA);
    if (escolha) return escolha === 'plana';
  } catch {
    // Sem armazenamento, vale o padrão.
  }
  return telaPequena.matches;
}

export function alternarVista(): void {
  const nova = vistaPlana() ? 'isometrica' : 'plana';
  try {
    localStorage.setItem(CHAVE_VISTA, nova);
  } catch {
    // A escolha só não será lembrada.
  }
}

const esperas = new WeakMap<HTMLButtonElement, ReturnType<typeof setTimeout>>();

/** Botão que pede um segundo clique antes de fazer algo sem volta. */
export function confirmarNoBotao(botao: HTMLButtonElement, pergunta: string, fazer: () => void): void {
  clearTimeout(esperas.get(botao)); // a espera de um pedido anterior não pode cancelar este
  if (botao.dataset.confirma) {
    botao.textContent = botao.dataset.confirma;
    delete botao.dataset.confirma;
    fazer();
    return;
  }
  const texto = botao.textContent;
  botao.dataset.confirma = texto;
  botao.textContent = pergunta;
  esperas.set(
    botao,
    setTimeout(() => {
      if (!botao.dataset.confirma) return;
      delete botao.dataset.confirma;
      botao.textContent = texto;
    }, 3_000),
  );
}

export function relogio(ms: number | null, teto: number): string {
  if (ms === null) return '';
  const s = Math.ceil(Math.min(ms, teto) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
