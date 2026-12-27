import { vivosDe, type LanceDe } from '../partida/estado';
import { LIMITE_TURNO_1, NAVIOS, NOMES, TAMANHOS, TEMPO_TURNO, type NavioId } from '../regras/constantes';
import { casaDe, casasDa, dentro, indice, nomeDaCasa, type Casa } from '../regras/pecas';
import { animarSalva, cronometrar } from './disparos';
import { el } from './dom';
import { imagemDaPeca } from './navios';
import { meuQuadro, quadroInimigo } from './quadros';
import { Tabuleiro } from './tabuleiro';
import { alternarVista, confirmarNoBotao, movimentoReduzido, relogio, toque, vistaPlana, type Contexto, type Vista } from './vista';

const PAUSA = 1_100; // para ver onde os tiros caíram antes de trocar o destaque

export function descreverLance({ autor, ordens, porTempo, resultado }: LanceDe, rival: string): string {
  const quem = autor === 'eu' ? 'Você' : rival;
  if (!ordens.length) return porTempo ? `${quem}: o tempo acabou sem mira.` : `${quem}: passou a vez.`;
  const tiros = resultado.efeitos
    .flatMap((e) => e.casas)
    .map((c) => `${nomeDaCasa(c)} ${c.estado === 'acerto' ? 'acerto' : 'água'}`);
  const afundados = resultado.efeitos.flatMap((e) => e.afundados).map((p) => `Afundou ${/^(fragata|corveta)$/.test(p.id) ? 'a' : 'o'} ${NOMES[p.id]}!`);
  const boias = resultado.boias.map((b) => `${nomeDaCasa(b)} era uma boia.`);
  return [`${quem}: ${tiros.join(', ')}.`, ...afundados, ...boias].join(' ');
}

export function telaBatalha({ partida, rival, conectado }: Contexto): Vista {
  let selecionado: NavioId | null = null;
  let lancesAnimados = -1;
  let turnoVisto = 0;
  let lancesVistos = 0;
  let destaque: 'inimigo' | 'meu' = partida.estado.vez === 'eu' ? 'inimigo' : 'meu';
  let troca: ReturnType<typeof setTimeout> | undefined;
  let cursor: number | null = null;
  /** Até quando a última salva está no ar; antes disso o resultado não é contado. */
  let noArAte = 0;
  let atrasos: Map<number, number> | undefined;
  let interromper: (() => void) | undefined;

  const inimigo = new Tabuleiro('Tabuleiro inimigo', { escolher: tocarInimigo });
  const meu = new Tabuleiro('Seu tabuleiro', {
    escolher: (casa) => {
      const peca = partida.frota.find((p) => casasDa(p).includes(indice(casa)));
      if (peca && vivosDe(partida.estado, 'eu').includes(peca.id as NavioId)) selecionar(peca.id as NavioId);
    },
  });

  const vez = el('h1');
  const tempo = el('strong', { class: 'tempo' });
  const recado = el('p', { class: 'recado', role: 'status' });
  const placar = el('ul', { class: 'placar', 'aria-label': 'Frota inimiga' });
  const registro = el('ol', { class: 'registro', 'aria-label': 'Registro da batalha' });
  const trocar = el('button', { type: 'button', class: 'so-pequena', click: () => destacar(destaque === 'meu' ? 'inimigo' : 'meu') });
  const vista = el('button', { type: 'button', click: () => (alternarVista(), atualizar()) });
  const desistir = el('button', { type: 'button', click: () => confirmarNoBotao(desistir, 'Desistir mesmo?', () => partida.desistir()) }, 'Desistir');
  const encerrar = el('button', { type: 'button', click: () => partida.encerrarPorAusencia() });
  const atirar = el('button', {
    type: 'button',
    class: 'principal atirar',
    click: () => (partida.miras.size ? partida.atirar() : confirmarNoBotao(atirar, 'Passar mesmo?', () => partida.atirar())),
  });

  const botoes = NAVIOS.map((id, n) => {
    const alvo = el('span', { class: 'alvo' });
    const casco = el('span', { class: 'casco' });
    const botao = el(
      'button',
      { type: 'button', class: 'navio', click: () => selecionar(id) },
      el('span', { class: 'nome' }, el('kbd', {}, String(n + 1)), ` ${NOMES[id]}`),
      el('img', { src: imagemDaPeca(id), alt: '', style: `width:${((TAMANHOS[id][1] + 0.7) / 6.7) * 84}%` }),
      casco,
      alvo,
    );
    return { id, botao, alvo, casco };
  });

  // Ajuste fino para dedo: o toque escolhe a casa, as setas corrigem, "Fixar" confirma.
  const fixar = el('button', { type: 'button', class: 'principal', click: () => cursor !== null && mirar(casaDe(cursor)) });
  const seta = (nome: string, texto: string, dl: number, dc: number) =>
    el('button', { type: 'button', 'aria-label': nome, click: () => {
      if (cursor === null) return;
      const { l, c } = casaDe(cursor);
      if (dentro({ l: l + dl, c: c + dc })) cursor = indice({ l: l + dl, c: c + dc });
      atualizar();
    } }, texto);
  const ajuste = el(
    'div',
    { class: 'ajuste' },
    seta('Esquerda', '←', 0, -1),
    seta('Cima', '↑', -1, 0),
    seta('Baixo', '↓', 1, 0),
    seta('Direita', '→', 0, 1),
    fixar,
  );

  const raiz = el(
    'div',
    { class: 'mesa batalha' },
    el('header', { class: 'topo' }, el('div', {}, vez, recado), tempo, placar),
    inimigo.raiz,
    meu.raiz,
    el('aside', { class: 'lateral' }, registro, el('div', { class: 'linha' }, trocar, vista, desistir, encerrar)),
    ajuste,
    el('footer', { class: 'barra' }, el('div', { class: 'navios' }, ...botoes.map((b) => b.botao)), atirar),
  );

  const semMira = () => vivosDe(partida.estado, 'eu').find((id) => !partida.miras.has(id)) ?? null;
  const maximo = () => Math.min(vivosDe(partida.estado, 'eu').length, partida.estado.turno === 1 ? LIMITE_TURNO_1 : 6);

  function selecionar(id: NavioId): void {
    selecionado = id;
    atualizar();
  }

  function destacar(qual: typeof destaque): void {
    destaque = qual;
    atualizar();
  }

  function tocarInimigo(casa: Casa): void {
    if (!partida.minhaVez) return;
    const dono = [...partida.miras].find(([, c]) => indice(c) === indice(casa))?.[0];
    if (dono) {
      partida.desmirar(dono);
      selecionar(dono);
    } else if (toque.matches) {
      cursor = indice(casa);
      atualizar();
    } else {
      mirar(casa);
    }
  }

  function mirar(casa: Casa): void {
    const navio = selecionado ?? semMira();
    if (!navio) return;
    const problema = partida.mirar(navio, casa);
    if (problema) {
      recado.textContent = problema;
      return;
    }
    cursor = null;
    selecionado = partida.miras.size < maximo() ? semMira() : null;
    atualizar();
  }

  function acompanharTurno(): void {
    const { estado } = partida;
    if (estado.turno === turnoVisto) return;
    turnoVisto = estado.turno;
    cursor = null;
    selecionado = estado.vez === 'eu' ? semMira() : null;
    const proximo = estado.vez === 'eu' ? 'inimigo' : 'meu';
    clearTimeout(troca);
    if (!estado.lances.length || movimentoReduzido.matches) destaque = proximo;
    else troca = setTimeout(() => destacar(proximo), Math.max(0, noArAte - Date.now()) + PAUSA);
  }

  /** Mostra no ar a salva que acabou de ser resolvida. */
  function acompanharTiros(): void {
    const { lances } = partida.estado;
    const lance = lances.at(-1);
    const primeiraVez = lancesAnimados < 0;
    if (lances.length === lancesAnimados) return;
    lancesAnimados = lances.length;
    atrasos = undefined;
    interromper?.();
    if (!lance || primeiraVez || movimentoReduzido.matches || document.hidden) return;
    const salva = cronometrar(lance.resultado.efeitos);
    if (!salva.total) return;

    const meuTiro = lance.autor === 'eu';
    destaque = meuTiro ? 'inimigo' : 'meu';
    ({ atrasos } = salva);
    noArAte = Date.now() + salva.total;
    const alvo = meuTiro ? inimigo : meu;
    interromper = animarSalva(
      raiz,
      salva,
      ({ efeito }, n) => {
        if (!meuTiro) return { x: innerWidth * (0.12 + 0.13 * n), y: -30 }; // vem de fora, sem entregar a posição
        const q = botoes.find((b) => b.id === efeito.navio)!.botao.getBoundingClientRect();
        return { x: q.left + q.width / 2, y: Math.min(q.top + 24, innerHeight + 30) };
      },
      (i) => alvo.pontoDaCasa(i),
      () => alvo.raiz.querySelector<HTMLElement>('.plano')!.offsetWidth / 14,
    );
    setTimeout(() => {
      atrasos = undefined;
      atualizar();
    }, salva.total);
  }

  function atualizar(): void {
    const { estado } = partida;
    if (estado.fase !== 'batalha' && estado.fase !== 'fim') return;
    acompanharTiros();
    acompanharTurno();
    const noAr = Date.now() < noArAte;
    const { minhaVez, miras } = partida;
    const vivos = vivosDe(estado, 'eu');

    const plana = vistaPlana();
    raiz.dataset.destaque = destaque;
    raiz.dataset.vez = minhaVez ? 'eu' : 'rival';
    vista.textContent = plana ? 'Vista isométrica' : 'Vista plana';
    trocar.textContent = destaque === 'meu' ? 'Ver o inimigo' : 'Ver o seu';

    const numero = new Map([...miras].map(([id, casa]) => [indice(casa), String(NAVIOS.indexOf(id) + 1)]));
    inimigo.atualizar({ ...quadroInimigo(estado), miras: numero, cursor, ativo: minhaVez, plana: plana || destaque !== 'inimigo', atrasos });
    meu.atualizar({ ...meuQuadro(estado), plana: plana || destaque !== 'meu', atrasos });

    vez.textContent = minhaVez ? 'Sua vez' : `Vez de ${rival()}`;
    document.title = minhaVez ? 'Sua vez · Batalha Naval' : 'Batalha Naval';
    const ultimo = estado.lances.at(-1);
    recado.textContent = noAr
      ? ultimo?.autor === 'eu' ? 'Tiros no ar…' : `${rival()} atirou…`
      : ultimo
      ? descreverLance(ultimo, rival())
      : minhaVez
        ? `Você começa. No primeiro turno, só ${LIMITE_TURNO_1} navios atiram.`
        : `${rival()} começa, com ${LIMITE_TURNO_1} navios.`;

    for (; !noAr && lancesVistos < estado.lances.length; lancesVistos++) {
      const lance = estado.lances[lancesVistos]!;
      registro.prepend(el('li', { 'data-autor': lance.autor }, el('b', {}, String(lance.turno)), ` ${descreverLance(lance, rival())}`));
    }

    const inimigosVivos = vivosDe(estado, 'rival');
    if (!noAr) placar.replaceChildren(
      ...NAVIOS.map((id) =>
        el(
          'li',
          { 'data-vivo': String(inimigosVivos.includes(id)) },
          el('img', { style: `width:${TAMANHOS[id][1] * 13}px`, src: imagemDaPeca(id, !inimigosVivos.includes(id)), alt: `${NOMES[id]}${inimigosVivos.includes(id) ? '' : ', afundado'}` }),
        ),
      ),
    );

    for (const { id, botao, alvo, casco } of botoes) {
      const vivo = vivos.includes(id);
      const casas = casasDa(partida.frota.find((p) => p.id === id)!);
      const mira = miras.get(id);
      botao.disabled = !vivo || !minhaVez;
      botao.dataset.vivo = String(vivo);
      botao.setAttribute('aria-pressed', String(selecionado === id));
      const restam = casas.filter((i) => !estado.defesa.atingidas.has(i)).length;
      casco.textContent = '■'.repeat(restam) + '□'.repeat(casas.length - restam);
      casco.setAttribute('aria-label', `casco ${restam} de ${casas.length}`);
      alvo.textContent = !vivo ? 'afundado' : mira ? nomeDaCasa(mira) : 'sem alvo';
      alvo.dataset.mira = String(!!mira);
    }

    if (!atirar.dataset.confirma || miras.size) {
      delete atirar.dataset.confirma;
      atirar.textContent = miras.size ? `Atirar ${miras.size}/${maximo()}` : 'Passar a vez';
    }
    atirar.disabled = !minhaVez;
    desistir.disabled = !!estado.pendente;
    ajuste.hidden = cursor === null || !minhaVez;
    if (cursor !== null) fixar.textContent = `Fixar ${nomeDaCasa(casaDe(cursor))}`;
    pulsar();
  }

  function pulsar(): void {
    const { minhaVez, restante, miras, podeEncerrar } = partida;
    tempo.textContent = relogio(restante, TEMPO_TURNO);
    const urgente = minhaVez && restante !== null && restante <= 15_000 && conectado();
    tempo.classList.toggle('urgente', urgente);
    raiz.dataset.aviso = !urgente
      ? ''
      : miras.size
        ? `Ao zerar, ${miras.size === 1 ? '1 navio vai' : `${miras.size} navios vão`} atirar`
        : 'Ao zerar, você passa a vez';
    encerrar.hidden = !podeEncerrar;
    encerrar.textContent = podeEncerrar === 'queda' ? 'Encerrar e vencer (rival ausente)' : 'Encerrar e vencer (rival parado)';
  }

  return {
    raiz,
    atualizar,
    pulsar,
    ocupada: () => Math.max(0, noArAte + (noArAte ? 900 : 0) - Date.now()),
    tecla: (evento) => {
      const id = NAVIOS[Number(evento.key) - 1];
      if (evento.key === 'Enter' && evento.ctrlKey && partida.miras.size) {
        evento.preventDefault();
        partida.atirar();
      } else if (id && !evento.ctrlKey && partida.minhaVez && vivosDe(partida.estado, 'eu').includes(id)) {
        selecionar(id);
      }
    },
  };
}
