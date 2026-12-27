import { NOMES, TEMPO_POSICIONAR, TOTAL_CASAS, type PecaId } from '../regras/constantes';
import { casasDa, encaixar, indice, podeFicar, type Casa, type Peca } from '../regras/pecas';
import { el } from './dom';
import { Tabuleiro } from './tabuleiro';
import { alternarVista, relogio, vistaPlana, type Contexto, type Vista } from './vista';

const SEM_MARCAS = Array<null>(TOTAL_CASAS).fill(null);

export function telaPosicionamento({ partida, rival, conectado }: Contexto): Vista {
  /** Peça na mão e por qual casa dela foi pega. */
  let mao: { peca: Peca; pega: Casa } | null = null;
  let ultima: Casa = { l: 0, c: 0 };
  let arrastando = false;

  const tabuleiro = new Tabuleiro('Seu tabuleiro', { escolher: (casa) => !arrastando && escolher(casa), passar });
  const tempo = el('strong', { class: 'tempo' });
  const dica = el('p', { role: 'status' });
  const girar = el('button', { type: 'button', click: () => rodar() }, 'Girar (R)');
  const sortear = el('button', { type: 'button', click: () => soltar(() => partida.embaralhar()) }, 'Sortear de novo');
  const vista = el('button', { type: 'button', click: () => (alternarVista(), atualizar()) });
  const pronto = el('button', { type: 'button', class: 'principal', click: () => soltar(() => partida.ficarPronto()) }, 'Estou pronto');
  const raiz = el(
    'div',
    { class: 'mesa posicionar' },
    tabuleiro.raiz,
    el(
      'aside',
      { class: 'painel' },
      el('h1', {}, 'Posicione a frota'),
      tempo,
      dica,
      el('div', { class: 'linha' }, girar, sortear, vista, pronto),
    ),
  );

  const emMao = (): Peca | null =>
    mao && encaixar({ ...mao.peca, l: ultima.l - mao.pega.l, c: ultima.c - mao.pega.c });

  function soltar(depois: () => void): void {
    mao = null;
    depois();
    atualizar();
  }

  function pegar(casa: Casa): boolean {
    const peca = partida.frota.find((p) => casasDa(p).includes(indice(casa)));
    if (!peca) return false;
    mao = { peca, pega: { l: casa.l - peca.l, c: casa.c - peca.c } };
    ultima = casa;
    return true;
  }

  function escolher(casa: Casa): void {
    if (partida.pronto) return;
    ultima = casa;
    if (!mao) pegar(casa);
    else if (partida.mover(emMao()!)) mao = null;
    atualizar();
  }

  function passar(casa: Casa): void {
    ultima = casa;
    if (mao) atualizar();
  }

  function rodar(): void {
    if (!mao || mao.peca.id.startsWith('boia')) return;
    mao = {
      peca: { ...mao.peca, o: mao.peca.o === 'h' ? 'v' : 'h' },
      pega: { l: mao.pega.c, c: mao.pega.l },
    };
    atualizar();
  }

  // Arrastar: pega ao apertar e solta em outra casa. Um clique simples só pega a peça.
  const casaEm = (evento: PointerEvent): Casa | null => {
    const botao = document.elementFromPoint(evento.clientX, evento.clientY)?.closest<HTMLElement>('.casa');
    if (!botao || !tabuleiro.raiz.contains(botao)) return null;
    const i = Number(botao.dataset.i);
    return { l: Math.floor(i / 14), c: i % 14 };
  };
  let origem: Casa | null = null;
  tabuleiro.raiz.addEventListener('pointerdown', (evento) => {
    arrastando = false;
    origem = null;
    if (partida.pronto || mao || evento.button !== 0) return;
    const casa = casaEm(evento);
    if (casa && partida.frota.some((p) => casasDa(p).includes(indice(casa)))) origem = casa;
  });
  tabuleiro.raiz.addEventListener('pointermove', (evento) => {
    if (!origem) return;
    const casa = casaEm(evento);
    if (!casa) return;
    if (!arrastando && indice(casa) !== indice(origem)) arrastando = pegar(origem);
    if (arrastando && indice(casa) !== indice(ultima)) passar(casa);
  });
  const largar = () => {
    if (arrastando) {
      partida.mover(emMao()!); // sem lugar, volta para onde estava
      mao = null;
      atualizar();
      setTimeout(() => (arrastando = false)); // o clique que segue o arraste não conta
    }
    origem = null;
  };
  addEventListener('pointerup', largar);
  addEventListener('pointercancel', largar);
  tabuleiro.raiz.addEventListener('contextmenu', (evento) => {
    evento.preventDefault();
    rodar();
  });

  function atualizar(): void {
    if (partida.pronto) mao = null;
    const solta = emMao();
    tabuleiro.atualizar({
      marcas: SEM_MARCAS,
      ativo: !partida.pronto,
      plana: vistaPlana(),
      pecas: partida.frota.map((peca) =>
        solta?.id === peca.id
          ? { peca: solta, estado: podeFicar(solta, partida.frota) ? 'valida' : 'invalida' }
          : { peca, estado: 'inteira' },
      ),
    });
    const nome = (id: PecaId) => NOMES[id].replace(/ \d$/, '');
    dica.textContent = partida.pronto
      ? partida.estado.lacres.rival
        ? 'Sorteando quem começa…'
        : `Frota pronta. Esperando ${rival()}.`
      : solta
        ? `${nome(solta.id)} na mão. Clique em uma casa para posicionar.`
        : `Arraste as peças ou clique para pegar e soltar. Elas podem encostar umas nas outras.${partida.estado.lacres.rival ? ` ${rival()} já terminou.` : ''}`;
    vista.textContent = vistaPlana() ? 'Vista isométrica' : 'Vista plana';
    girar.disabled = !mao;
    sortear.disabled = pronto.disabled = partida.pronto;
    pulsar();
  }

  function pulsar(): void {
    const resta = partida.pronto ? null : partida.restante;
    tempo.textContent = relogio(resta, TEMPO_POSICIONAR);
    tempo.classList.toggle('urgente', resta !== null && resta <= 15_000 && conectado());
  }

  return {
    raiz,
    atualizar,
    pulsar,
    tecla: (evento) => {
      if (evento.key.toLowerCase() === 'r') rodar();
      if (evento.key === 'Escape') soltar(() => {});
    },
  };
}
