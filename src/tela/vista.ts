import type { Partida } from '../partida/partida';
import { el } from './dom';
import type { Enquadre } from './transicao';

export type Vista = {
  raiz: HTMLElement;
  /** Quando o estado da partida ou da conexão muda. */
  atualizar(): void;
  /** Algumas vezes por segundo, para o relógio. */
  pulsar(): void;
  /** Milissegundos que ainda precisa ficar na tela, para terminar uma animação. */
  ocupada?(): number;
  /** Onde o mapa principal está, para a tela seguinte continuar dali. */
  enquadre?(): Enquadre;
  /** A tela acabou de entrar: o mapa vem deste lugar até o seu. */
  chegar?(de: Enquadre): void;
  tecla?(evento: KeyboardEvent): void;
};

export type Contexto = {
  partida: Partida;
  rival(): string;
  /** Símbolo de cada lado. */
  retrato(quem: 'eu' | 'rival'): number;
  conectado(): boolean;
  sair(): void;
};

export const telaPequena = matchMedia('(max-width: 899px)');
export const toque = matchMedia('(pointer: coarse)');

const CHAVE_ANIMACAO = 'batalha-naval:animacao';

/**
 * O tiro no ar mostra de onde veio e aonde vai, então aparece mesmo com as animações do sistema desligadas
 * (muita gente desliga no Windows sem pensar em jogos). Quem não quiser desliga no próprio jogo.
 */
export function animado(): boolean {
  try {
    return localStorage.getItem(CHAVE_ANIMACAO) !== 'nao';
  } catch {
    return true;
  }
}

/** O CSS segue a mesma escolha. */
const marcarAnimacao = (): void => void (document.documentElement.dataset.animado = animado() ? 'sim' : 'nao');
marcarAnimacao();

export function botaoDeAnimacao(): HTMLButtonElement {
  const botao = el('button', {
    type: 'button',
    click: () => {
      try {
        localStorage.setItem(CHAVE_ANIMACAO, animado() ? 'nao' : 'sim');
      } catch {
        // Sem armazenamento, fica o padrão.
      }
      mostrar();
    },
  });
  const mostrar = () => {
    botao.textContent = animado() ? 'Animações ligadas' : 'Animações desligadas';
    marcarAnimacao();
  };
  mostrar();
  return botao;
}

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
