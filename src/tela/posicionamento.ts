import { NOMES, TEMPO_POSICIONAR, TOTAL_CASAS, type PecaId } from '../regras/constantes';
import { casasDa, dimensoes, encaixar, indice, podeFicar, vagaMaisPerto, type Casa, type Peca } from '../regras/pecas';
import { botaoDeAjuda } from './ajuda';
import { el } from './dom';
import { adiantarImagens } from './navios';
import { controleDeSom } from './som';
import { Tabuleiro } from './tabuleiro';
import { alternarVista, relogio, vistaPlana, type Contexto, type Vista } from './vista';

const SEM_MARCAS = Array<null>(TOTAL_CASAS).fill(null);
const FOLGA_DO_CLIQUE = 6; // px que o ponteiro pode tremer sem virar arraste
const PERTO = 2; // casas que a peça pode andar sozinha para achar vaga

export function telaPosicionamento({ partida, rival, conectado }: Contexto): Vista {
  let escolhida: PecaId | null = null;
  /** Arraste em curso: a peça com posição fracionária e onde ela foi agarrada. */
  let arraste: { peca: Peca; pega: Casa } | null = null;
  let aperto: { x: number; y: number; id: PecaId | null; casa: Casa; jaEscolhida: boolean } | null = null;
  let ponteiro: Casa = { l: 0, c: 0 };
  let ignorarClique = false;
  let aviso = '';

  const tabuleiro = new Tabuleiro('Seu tabuleiro', { escolher: (casa) => !ignorarClique && porTeclado(casa) });
  const tempo = el('strong', { class: 'tempo' });
  const dica = el('p', { role: 'status', class: 'dica' });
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
      el('div', { class: 'linha ferramentas' }, botaoDeAjuda(), controleDeSom()),
    ),
  );

  const daFrota = (id: PecaId | null) => partida.frota.find((p) => p.id === id) ?? null;
  const naCasa = (casa: Casa) => partida.frota.find((p) => casasDa(p).includes(indice(casa)))?.id ?? null;
  const nome = (id: PecaId) => NOMES[id].replace(/ \d$/, '');
  const alinhar = (peca: Peca): Peca => encaixar({ ...peca, l: Math.round(peca.l), c: Math.round(peca.c) });

  function soltar(depois: () => void): void {
    escolhida = arraste = aperto = null;
    aviso = '';
    depois();
    atualizar();
  }

  /** Põe a peça ali ou na vaga mais perto; sem vaga, ela fica onde estava. */
  function pousar(peca: Peca, alcance = PERTO): boolean {
    const vaga = vagaMaisPerto(alinhar(peca), partida.frota, alcance);
    aviso = vaga ? '' : `Não há espaço ali para ${nome(peca.id)}. A peça ficou onde estava.`;
    return !!vaga && partida.mover(vaga);
  }

  function levarPara(casa: Casa): void {
    const peca = daFrota(escolhida);
    if (!peca) return;
    const [altura, largura] = dimensoes(peca.id, peca.o);
    pousar({ ...peca, l: casa.l - Math.floor((altura - 1) / 2), c: casa.c - Math.floor((largura - 1) / 2) });
  }

  function porTeclado(casa: Casa): void {
    if (partida.pronto) return;
    const id = naCasa(casa);
    aviso = '';
    if (id) escolhida = id;
    else levarPara(casa);
    atualizar();
  }

  function rodar(): void {
    if (partida.pronto) return;
    if (arraste) {
      const { peca, pega } = arraste;
      if (peca.id.startsWith('boia')) return;
      arraste = { peca: { ...peca, o: peca.o === 'h' ? 'v' : 'h' }, pega: { l: pega.c, c: pega.l } };
      seguir();
      return;
    }
    const peca = daFrota(escolhida);
    if (!peca || peca.id.startsWith('boia')) return;
    // Gira em torno do meio, para a peça não pular de lugar.
    const [altura, largura] = dimensoes(peca.id, peca.o);
    const desvio = Math.trunc((altura - largura) / 2);
    pousar({ ...peca, o: peca.o === 'h' ? 'v' : 'h', l: peca.l + desvio, c: peca.c - desvio }, 3);
    if (aviso) aviso = `Não há espaço para girar ${nome(peca.id)} aqui.`;
    atualizar();
  }

  function seguir(): void {
    if (!arraste) return;
    arraste.peca = encaixar({ ...arraste.peca, l: ponteiro.l - arraste.pega.l, c: ponteiro.c - arraste.pega.c });
    atualizar();
  }

  // Ponteiro: vale a peça que se vê, não a casa embaixo dela, porque em perspectiva o navio cobre casas de trás.
  const moldura = tabuleiro.raiz;
  const alvoEm = (evento: PointerEvent) => {
    const casa = tabuleiro.lugarEm(evento.clientX, evento.clientY);
    const inteira = { l: Math.floor(casa.l), c: Math.floor(casa.c) };
    const dentro = inteira.l >= 0 && inteira.c >= 0 && inteira.l < 14 && inteira.c < 14;
    return { casa, inteira, dentro, id: tabuleiro.pecaEm(evento.clientX, evento.clientY) ?? (dentro ? naCasa(inteira) : null) };
  };
  moldura.addEventListener('pointerdown', (evento) => {
    if (partida.pronto || evento.button !== 0 || !evento.isPrimary) return;
    const { casa, id } = alvoEm(evento);
    ignorarClique = true;
    aperto = { x: evento.clientX, y: evento.clientY, id, casa, jaEscolhida: !!id && id === escolhida };
    ponteiro = casa;
    if (id) {
      escolhida = id;
      aviso = '';
      moldura.setPointerCapture(evento.pointerId);
      atualizar();
    }
  });
  moldura.addEventListener('pointermove', (evento) => {
    if (!evento.isPrimary) return;
    if (!aperto) {
      moldura.classList.toggle('sobre-peca', !partida.pronto && !!alvoEm(evento).id);
      return;
    }
    ponteiro = tabuleiro.lugarEm(evento.clientX, evento.clientY);
    if (!arraste) {
      const peca = daFrota(aperto.id);
      if (!peca || Math.hypot(evento.clientX - aperto.x, evento.clientY - aperto.y) < FOLGA_DO_CLIQUE) return;
      arraste = { peca, pega: { l: aperto.casa.l - peca.l, c: aperto.casa.c - peca.c } };
    }
    seguir();
  });
  moldura.addEventListener('pointerup', (evento) => {
    if (!aperto || !evento.isPrimary) return;
    const { id, jaEscolhida } = aperto;
    const levada = arraste?.peca;
    aperto = arraste = null;
    if (levada) pousar(levada);
    else if (id) jaEscolhida && rodar();
    else {
      const { inteira, dentro } = alvoEm(evento);
      if (dentro) levarPara(inteira);
      else escolhida = null;
    }
    atualizar();
    setTimeout(() => (ignorarClique = false)); // o clique que segue o ponteiro já foi tratado
  });
  moldura.addEventListener('pointercancel', () => {
    aperto = arraste = null;
    ignorarClique = false;
    atualizar();
  });
  moldura.addEventListener('mousedown', (evento) => evento.preventDefault()); // o foco do teclado não segue o mouse
  moldura.addEventListener('contextmenu', (evento) => {
    evento.preventDefault();
    if (!arraste) {
      const id = alvoEm(evento as PointerEvent).id;
      if (id) escolhida = id;
    }
    rodar();
  });

  function atualizar(): void {
    if (partida.pronto) escolhida = arraste = aperto = null;
    const plana = vistaPlana();
    const naMao = arraste && alinhar(arraste.peca);
    const peca = naMao ?? daFrota(escolhida);
    const livre = !peca || podeFicar(peca, partida.frota);
    adiantarImagens(plana);
    tabuleiro.raiz.classList.toggle('arrastando', !!arraste);
    tabuleiro.atualizar({
      marcas: SEM_MARCAS,
      ativo: !partida.pronto,
      plana,
      ...(peca ? { lugar: { casas: new Set(casasDa(peca)), livre } } : {}),
      pecas: partida.frota.map((p) =>
        p.id !== peca?.id ? { peca: p, estado: 'inteira' } : arraste ? { peca: arraste.peca, estado: livre ? 'valida' : 'invalida', solta: true } : { peca: p, estado: 'valida' },
      ),
    });
    const texto = partida.pronto
      ? partida.estado.lacres.rival
        ? 'Sorteando quem começa…'
        : `Frota pronta. Esperando ${rival()}.`
      : aviso ||
        (arraste
          ? livre
            ? 'Solte para posicionar. R gira.'
            : 'Aqui já tem outra peça. Se soltar, ela vai para a vaga mais próxima.'
          : peca
            ? `${nome(peca.id)}: arraste para mover${peca.id.startsWith('boia') ? '' : ' ou clique de novo para girar'}.`
            : `Arraste as peças para mover. Elas podem encostar umas nas outras.${partida.estado.lacres.rival ? ` ${rival()} já terminou.` : ''}`);
    if (dica.textContent !== texto) dica.textContent = texto;
    vista.textContent = plana ? 'Vista isométrica' : 'Vista plana';
    girar.disabled = !peca || peca.id.startsWith('boia');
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
    enquadre: () => tabuleiro.enquadre(),
    chegar: (de) => {
      atualizar();
      tabuleiro.aproximar(de, 1_200);
    },
    tecla: (evento) => {
      if (evento.key.toLowerCase() === 'r' && !evento.ctrlKey && !evento.metaKey) rodar();
      if (evento.key === 'Escape') soltar(() => {});
    },
  };
}
