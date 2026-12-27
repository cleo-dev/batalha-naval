import { vivosDe, type LanceDe } from '../partida/estado';
import { areaDe, percurso, SENTIDOS, type Giro, type Sentido } from '../regras/areas';
import { ENERGIA_MAXIMA, ESPECIAIS, especiaisDe, NAVIOS, NOMES, TAMANHOS, TEMPO_TURNO, type Acao, type NavioId } from '../regras/constantes';
import { casaDe, casasDa, dentro, indice, nomeDaCasa, type Casa } from '../regras/pecas';
import { ordenar, type Efeito, type Ordem } from '../regras/salva';
import type { Mira } from '../partida/partida';
import { botaoDeAjuda } from './ajuda';
import { animarSalva, cronometrar, mostrarTrajetos, sonsDaSalva, type Trajeto } from './disparos';
import { el } from './dom';
import { ligarLupa } from './lupa';
import { imagemDaPeca } from './navios';
import { meuQuadro, quadroInimigo } from './quadros';
import { retratoDe } from './retratos';
import { controleDeSom, tocar } from './som';
import { Tabuleiro } from './tabuleiro';
import { alternarVista, animado, confirmarNoBotao, relogio, telaPequena, toque, vistaPlana, type Contexto, type Vista } from './vista';

const PAUSA = 1_500; // para ver onde os tiros caíram antes de trocar o destaque

export function descreverLance({ autor, ordens, porTempo, resultado }: LanceDe, rival: string): string {
  const quem = autor === 'eu' ? 'Você' : rival;
  if (!ordens.length) return porTempo ? `${quem}: o tempo acabou sem mira.` : `${quem}: passou a vez.`;
  const feitas = ordenar(ordens);
  const comuns = resultado.efeitos
    .filter((_e, n) => feitas[n]!.acao === 'padrao')
    .flatMap((e) => e.casas)
    .map((c) => `${nomeDaCasa(c)} ${ESTADOS[c.estado]}`);
  const especiais = resultado.efeitos.flatMap((e, n) => (feitas[n]!.acao === 'padrao' ? [] : [descreverEspecial(feitas[n]!, e)]));
  const tiros = comuns.length ? [`${comuns.join(', ')}.`] : [];
  const quebrou = resultado.efeitos.some((e) => e.escudoQuebrou) ? ['O escudo quebrou!'] : [];
  const afundados = resultado.efeitos.flatMap((e) => e.afundados).map((p) => `Afundou ${/^(fragata|corveta)$/.test(p.id) ? 'a' : 'o'} ${NOMES[p.id]}!`);
  const boias = resultado.boias.map((b) => `${nomeDaCasa(b)} era uma boia.`);
  return [`${quem}:`, ...tiros, ...especiais, ...quebrou, ...afundados, ...boias].join(' ');
}

const ESTADOS = { acerto: 'acerto', agua: 'água', escudo: 'no escudo' };

function descreverEspecial({ acao, casa, giro, fragata }: Ordem, efeito: Efeito): string {
  const { nome } = ESPECIAIS[acao as Exclude<Acao, 'padrao'>];
  if (acao === 'pulso') return `${nome}: o rival perde a vez.`;
  if (acao === 'escudo') return 'Escudo erguido.';
  if (efeito.detectadas) return `${nome} em ${nomeDaCasa(casa!)}: ${efeito.detectadas.length || 'nenhuma'} ${efeito.detectadas.length > 1 ? 'casas ocupadas' : 'casa ocupada'}.`;
  if (efeito.revelados) {
    const nomes = efeito.revelados.map((p) => NOMES[p.id].replace(/ \d$/, ''));
    return `${nome} em ${nomeDaCasa(casa!)}: ${nomes.join(', ') || 'nada'}.`;
  }
  const conta = (estado: keyof typeof ESTADOS) => efeito.casas.filter((c) => c.estado === estado).length;
  const partes = [`${conta('acerto')} ${conta('acerto') === 1 ? 'acerto' : 'acertos'}`];
  if (conta('escudo')) partes.push(`${conta('escudo')} no escudo`);
  const onde = acao === 'torpedo' ? nomeDaCasa(casaDe(percurso(casa!, giro as Sentido)[0]!)) : nomeDaCasa(casa!);
  const exposta = fragata ? ` A Fragata está em ${nomeDaCasa(fragata)}.` : '';
  if (efeito.parouEm === null) return `${nome} de ${onde}: não achou navio.`;
  return `${nome} em ${onde}: ${partes.join(', ')}.${exposta}`;
}

export function telaBatalha({ partida, rival, retrato, conectado }: Contexto): Vista {
  let selecionado: NavioId | null = null;
  /** Ação escolhida para cada navio neste turno, com ou sem alvo. */
  let escolhas = new Map<NavioId, Acao>();
  let faixa: Giro = 'h';
  let sentido: Sentido = 'direita';
  /** Casa sob o ponteiro, para mostrar a área. */
  let sobre: { tabuleiro: 'inimigo' | 'meu'; casa: Casa } | null = null;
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
  let calar: (() => void) | undefined;
  let calarSino: (() => void) | undefined;
  let fimDaSalva: ReturnType<typeof setTimeout> | undefined;
  let segundoAvisado = 0;

  const inimigo = new Tabuleiro('Tabuleiro inimigo', { escolher: tocarInimigo, passar: (casa) => passar('inimigo', casa) });
  const meu = new Tabuleiro('Seu tabuleiro', {
    passar: (casa) => passar('meu', casa),
    escolher: (casa) => {
      if (partida.minhaVez && selecionado && acaoDe(selecionado) === 'escudo') return mirar(casa);
      const peca = partida.frota.find((p) => casasDa(p).includes(indice(casa)));
      if (peca && vivosDe(partida.estado, 'eu').includes(peca.id as NavioId)) selecionar(peca.id as NavioId);
    },
  });

  const vez = el('h1');
  const tempo = el('strong', { class: 'tempo' });
  const recado = el('p', { class: 'recado', role: 'status' });
  const urgencia = el('p', { class: 'so-leitor', role: 'alert' });
  const capitaes = { eu: retratoDe(retrato('eu')), rival: retratoDe(retrato('rival')) };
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
    const carga = el('i');
    const energia = el('span', { class: 'energia' }, el('span', { class: 'trilho' }, carga), el('b'));
    const botao = el(
      'button',
      { type: 'button', class: 'navio', click: () => selecionar(id) },
      el('span', { class: 'nome' }, el('kbd', {}, String(n + 1)), ` ${NOMES[id]}`),
      el('img', { src: imagemDaPeca(id), alt: '', style: `width:${((TAMANHOS[id][1] + 0.7) / 6.7) * 84}%` }),
      casco,
      energia,
      alvo,
    );
    return { id, botao, alvo, casco, carga, energia };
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

  const acoes = el('div', { class: 'acoes', role: 'group', 'aria-label': 'Ação do navio' });
  const selos = el('p', { class: 'selos' });

  const raiz = el(
    'div',
    { class: 'mesa batalha' },
    el('header', { class: 'topo' }, el('div', { class: 'duelo' }, capitaes.eu, capitaes.rival), el('div', { class: 'dizeres' }, vez, recado, selos), tempo, placar, urgencia),
    inimigo.raiz,
    meu.raiz,
    acoes,
    el('aside', { class: 'lateral' }, registro, el('div', { class: 'linha' }, trocar, vista, desistir, encerrar)),
    el('div', { class: 'ferramentas' }, botaoDeAjuda(), controleDeSom()),
    ajuste,
    el('footer', { class: 'barra' }, el('div', { class: 'navios' }, ...botoes.map((b) => b.botao)), atirar),
  );

  ligarLupa(
    inimigo,
    () => partida.minhaVez,
    (casa) => {
      if (selecionado && tipoDe(acaoDe(selecionado)) === 'proprio') return;
      cursor = indice(casa);
      atualizar();
    },
  );
  // Um clique fora dos botões mostra logo o resultado.
  raiz.addEventListener('pointerdown', (evento) => {
    if (Date.now() < noArAte && !(evento.target as Element).closest('button:not(.casa), input')) pular();
  });

  const semMira = () => vivosDe(partida.estado, 'eu').find((id) => !partida.miras.has(id)) ?? null;
  const maximo = () => vivosDe(partida.estado, 'eu').length;

  const acaoDe = (id: NavioId): Acao => escolhas.get(id) ?? partida.miras.get(id)?.acao ?? 'padrao';
  const tipoDe = (acao: Acao) => (acao === 'padrao' ? 'casa' : ESPECIAIS[acao].mira);
  const giroDe = (acao: Acao): Giro | undefined => ({ faixa, linha: sentido } as Partial<Record<string, Giro>>)[tipoDe(acao)];

  function selecionar(id: NavioId): void {
    selecionado = id;
    if (partida.minhaVez) destaque = acaoDe(id) === 'escudo' ? 'meu' : 'inimigo';
    atualizar();
  }

  function escolherAcao(acao: Acao): void {
    if (!selecionado || !partida.minhaVez) return;
    const navio = selecionado;
    if (partida.miras.get(navio)?.acao !== acao) partida.desmirar(navio);
    escolhas.set(navio, acao);
    cursor = null;
    if (acao === 'pulso') return mirar({ l: 0, c: 0 });
    selecionar(navio);
  }

  function girar(): void {
    if (!selecionado) return;
    const acao = acaoDe(selecionado);
    if (tipoDe(acao) === 'faixa') faixa = faixa === 'h' ? 'v' : 'h';
    else if (tipoDe(acao) === 'linha') sentido = SENTIDOS[(SENTIDOS.indexOf(sentido) + 1) % 4]!;
    else return;
    const mira = partida.miras.get(selecionado);
    if (mira) partida.mirar(selecionado, mira.casa, acao, giroDe(acao));
    atualizar();
  }

  function passar(tabuleiro: 'inimigo' | 'meu', casa: Casa): void {
    sobre = { tabuleiro, casa };
    if (selecionado && partida.minhaVez && acaoDe(selecionado) !== 'padrao') atualizar();
  }

  /** Onde o número da mira aparece: o torpedo é marcado na entrada do tabuleiro. */
  const casaDaMira = ({ acao, casa, giro }: Mira): number | null =>
    acao === 'pulso' || acao === 'escudo' ? null : acao === 'torpedo' ? percurso(casa, giro as Sentido)[0]! : indice(casa);

  const saidaDe = (navio: NavioId) => {
    const q = botoes.find((b) => b.id === navio)!.botao.getBoundingClientRect();
    return { x: q.left + q.width / 2, y: Math.min(q.top + 24, innerHeight + 30) };
  };
  const ladoDe = (tabuleiro: Tabuleiro) => tabuleiro.raiz.querySelector<HTMLElement>('.plano')!.offsetWidth / 14;

  /** Os tracejados da mira: um por navio com alvo, mais o do navio escolhido até o ponteiro. */
  function trajetos(): Trajeto[] {
    if (!partida.minhaVez || destaque !== 'inimigo' || Date.now() < noArAte) return [];
    const traco = (navio: NavioId, acao: Acao, casa: Casa, giro: Giro | undefined, previa: boolean): Trajeto[] => {
      if (acao === 'pulso' || acao === 'escudo') return [];
      const informa = ['radar', 'sonar', 'satelite'].includes(acao);
      if (acao !== 'torpedo') {
        const area = areaDe(acao, casa, giro).map((i) => inimigo.pontoDaCasa(i));
        const soma = area.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y }), { x: 0, y: 0 });
        return [{ de: saidaDe(navio), ate: { x: soma.x / area.length, y: soma.y / area.length }, informa, previa }];
      }
      const linha = percurso(casa, giro as Sentido);
      return [{ de: inimigo.pontoDaCasa(linha[0]!), ate: inimigo.pontoDaCasa(linha.at(-1)!), reta: true, previa }];
    };
    const lista = [...partida.miras].flatMap(([navio, m]) => traco(navio, m.acao, m.casa, m.giro, false));
    const alvo = cursor !== null ? casaDe(cursor) : sobre?.tabuleiro === 'inimigo' ? sobre.casa : null;
    if (alvo && selecionado && !partida.miras.has(selecionado)) {
      const acao = acaoDe(selecionado);
      lista.push(...traco(selecionado, acao, alvo, giroDe(acao), true));
    }
    return lista;
  }
  let tracando: (() => void) | undefined;
  inimigo.raiz.addEventListener('pointerleave', () => {
    sobre = null;
    if (partida.minhaVez) atualizar();
  });

  function areaEm(qual: 'inimigo' | 'meu'): Set<number> {
    const daqui = (acao: Acao) => acao !== 'padrao' && acao !== 'pulso' && (acao === 'escudo') === (qual === 'meu');
    const casas = [...partida.miras.values()].filter((m) => daqui(m.acao)).flatMap((m) => areaDe(m.acao, m.casa, m.giro));
    const acao = selecionado && partida.minhaVez ? acaoDe(selecionado) : 'padrao';
    const alvo = cursor !== null && qual === 'inimigo' ? casaDe(cursor) : sobre?.tabuleiro === qual ? sobre.casa : null;
    if (alvo && daqui(acao) && !partida.miras.has(selecionado!)) casas.push(...areaDe(acao, alvo, giroDe(acao)));
    return new Set(casas);
  }

  function desenharAcoes(): void {
    if (!selecionado || !partida.minhaVez) {
      acoes.replaceChildren(el('p', {}, partida.minhaVez ? 'Tudo mirado. Escolha um navio para mudar.' : 'Espere a sua vez.'));
      return;
    }
    const atual = acaoDe(selecionado);
    const energia = partida.energia[selecionado];
    const lista: Acao[] = ['padrao', ...especiaisDe(selecionado)];
    const botao = (acao: Acao, n: number) => {
      const { nome, custo } = acao === 'padrao' ? { nome: 'Tiro comum', custo: 0 } : ESPECIAIS[acao];
      const novo = el(
        'button',
        { type: 'button', class: 'acao', 'aria-pressed': String(atual === acao), click: () => escolherAcao(acao) },
        el('kbd', {}, 'QWE'[n]!),
        el('span', {}, nome),
        el('b', {}, custo ? String(custo) : ''),
      );
      novo.disabled = energia < custo;
      return novo;
    };
    const focado = [...acoes.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    const giravel = ['faixa', 'linha'].includes(tipoDe(atual));
    acoes.replaceChildren(
      ...lista.map(botao),
      el('p', {}, atual === 'padrao' ? 'Atinge 1 casa.' : `${ESPECIAIS[atual].resumo}${atual === 'escudo' ? ' Escolha no seu tabuleiro.' : ''}`),
      ...(giravel ? [el('button', { type: 'button', class: 'girar', click: girar }, 'Girar (R)')] : []),
    );
    if (focado >= 0) acoes.querySelectorAll('button')[focado]?.focus();
  }

  function destacar(qual: typeof destaque): void {
    destaque = qual;
    atualizar();
  }

  function tocarInimigo(casa: Casa): void {
    if (!partida.minhaVez) return;
    const donos = [...partida.miras].filter(([, m]) => casaDaMira(m) === indice(casa)).map(([id]) => id);
    // Clicar de novo desfaz a mira. Com um especial envolvido, a mesma casa aceita outro navio.
    const dono = selecionado
      ? donos.find((id) => id === selecionado || (acaoDe(id) === 'padrao' && acaoDe(selecionado!) === 'padrao'))
      : donos[0];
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
    const acao = acaoDe(navio);
    const problema = partida.mirar(navio, casa, acao, giroDe(acao));
    if (problema) {
      recado.textContent = problema;
      return;
    }
    cursor = null;
    selecionado = partida.miras.size < maximo() ? semMira() : null;
    destaque = 'inimigo';
    atualizar();
  }

  function acompanharTurno(): void {
    const { estado } = partida;
    if (estado.turno === turnoVisto) return;
    const primeiro = !turnoVisto;
    turnoVisto = estado.turno;
    segundoAvisado = 0;
    if (estado.vez === 'eu') calarSino = tocar(['vez', Math.max(primeiro ? 300 : 0, noArAte - Date.now() + 250), 0.8]);
    cursor = null;
    escolhas = new Map();
    selecionado = estado.vez === 'eu' ? semMira() : null;
    const proximo = estado.vez === 'eu' ? 'inimigo' : 'meu';
    clearTimeout(troca);
    if (!estado.lances.length || !animado()) destaque = proximo;
    else troca = setTimeout(() => destacar(proximo), Math.max(0, noArAte - Date.now()) + PAUSA);
  }

  function pular(): void {
    interromper?.();
    calar?.();
    clearTimeout(fimDaSalva);
    noArAte = Date.now();
    atrasos = undefined;
    raiz.classList.add('pulada');
    clearTimeout(troca);
    troca = setTimeout(() => destacar(partida.minhaVez ? 'inimigo' : 'meu'), PAUSA);
    calarSino?.();
    if (partida.minhaVez) calarSino = tocar(['vez', 200, 0.8]);
    atualizar();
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
    clearTimeout(fimDaSalva);
    raiz.classList.remove('pulada');
    if (!lance || primeiraVez) return;
    const salva = cronometrar(lance.ordens, lance.resultado.efeitos);
    if (!salva.total) return;
    calar = tocar(...sonsDaSalva(salva));
    if (!animado() || document.hidden) {
      raiz.classList.add('pulada');
      return;
    }

    const meuTiro = lance.autor === 'eu';
    destaque = meuTiro ? 'inimigo' : 'meu';
    ({ atrasos } = salva);
    noArAte = Date.now() + salva.total;
    const alvo = meuTiro ? inimigo : meu;
    if (telaPequena.matches) requestAnimationFrame(() => alvo.raiz.scrollIntoView({ block: 'center', behavior: 'smooth' })); // o botão de atirar fica longe do tabuleiro
    interromper = animarSalva(
      raiz,
      salva,
      ({ efeito }, n) => {
        if (meuTiro) return saidaDe(efeito.navio);
        // O do rival vem do alto do mapa, espalhado, sem entregar a posição do navio.
        const [a, b] = [alvo.pontoDaCasa(0), alvo.pontoDaCasa(13)];
        const x = Math.abs(a.y - b.y) < 4 ? (a.x + b.x) / 2 : a.x;
        const lado = ladoDe(alvo);
        return { x: x + (n - (salva.tiros.length - 1) / 2) * lado * 2.4, y: a.y - lado * 1.6 };
      },
      (i) => alvo.pontoDaCasa(i),
      () => ladoDe(alvo),
    );
    fimDaSalva = setTimeout(() => {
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
    if (raiz.isConnected && !raiz.querySelector('.trajetos')) {
      tracando?.();
      tracando = mostrarTrajetos(raiz, trajetos, () => ladoDe(inimigo), animado);
    }
    raiz.dataset.destaque = destaque;
    raiz.dataset.vez = minhaVez ? 'eu' : 'rival';
    capitaes.eu.classList.toggle('espera', !minhaVez);
    capitaes.rival.classList.toggle('espera', minhaVez);
    vista.textContent = plana ? 'Vista isométrica' : 'Vista plana';
    trocar.textContent = destaque === 'meu' ? 'Ver o inimigo' : 'Ver o seu';

    const numero = new Map<number, string>();
    for (const id of NAVIOS) {
      const mira = miras.get(id);
      const casa = mira ? casaDaMira(mira) : null;
      if (casa !== null) numero.set(casa, [numero.get(casa), NAVIOS.indexOf(id) + 1].filter(Boolean).join('·'));
    }
    inimigo.atualizar({ ...quadroInimigo(estado), miras: numero, cursor, ativo: minhaVez, plana: plana || destaque !== 'inimigo', atrasos, area: areaEm('inimigo') });
    meu.atualizar({ ...meuQuadro(estado), plana: plana || destaque !== 'meu', atrasos, area: areaEm('meu') });
    desenharAcoes();
    selos.textContent = [
      estado.visao.escudo && `Escudo inimigo ativo: absorve mais ${estado.visao.escudo}`,
      estado.defesa.escudo && `Seu escudo absorve mais ${estado.defesa.escudo.resta}`,
    ]
      .filter(Boolean)
      .join(' · ');

    vez.textContent = minhaVez ? 'Sua vez' : `Vez de ${rival()}`;
    document.title = minhaVez ? 'Sua vez · Batalha Naval' : 'Batalha Naval';
    const ultimo = estado.lances.at(-1);
    recado.textContent = noAr
      ? ultimo?.autor === 'eu' ? 'Tiros no ar…' : `${rival()} atirou…`
      : ultimo
      ? descreverLance(ultimo, rival())
      : minhaVez
        ? 'Você começa.'
        : `${rival()} começa.`;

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

    for (const { id, botao, alvo, casco, carga, energia } of botoes) {
      const vivo = vivos.includes(id);
      const casas = casasDa(partida.frota.find((p) => p.id === id)!);
      const mira = miras.get(id);
      botao.disabled = !vivo || !minhaVez;
      botao.dataset.vivo = String(vivo);
      botao.setAttribute('aria-pressed', String(selecionado === id));
      const restam = casas.filter((i) => !estado.defesa.atingidas.has(i)).length;
      casco.textContent = `Casco ${restam}/${casas.length}`;
      const acao = acaoDe(id);
      const apelido = acao === 'padrao' ? '' : ESPECIAIS[acao].nome.split(' ')[0]!;
      const onde = mira && acao !== 'pulso' ? nomeDaCasa(mira.casa) : '';
      alvo.textContent = !vivo ? 'afundado' : mira ? `${apelido} ${onde}`.trim() : apelido ? `${apelido}…` : 'sem alvo';
      carga.style.width = `${(partida.energia[id] / ENERGIA_MAXIMA) * 100}%`;
      energia.lastElementChild!.textContent = String(partida.energia[id]);
      energia.setAttribute('aria-label', `energia ${partida.energia[id]}`);
      energia.dataset.pode = String(vivo && especiaisDe(id).some((x) => ESPECIAIS[x].custo <= partida.energia[id]));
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
    if (urgencia.textContent !== raiz.dataset.aviso) urgencia.textContent = raiz.dataset.aviso ? `15 segundos. ${raiz.dataset.aviso}.` : '';
    const segundo = Math.ceil((restante ?? 60_000) / 1000);
    if (urgente && segundo <= 5 && segundo > 0 && segundo !== segundoAvisado) {
      segundoAvisado = segundo;
      tocar(['alerta']);
    }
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
      } else if ('qwe'.includes(evento.key.toLowerCase()) && evento.key && !evento.ctrlKey && selecionado) {
        const acao = (['padrao', ...especiaisDe(selecionado)] as const)['qwe'.indexOf(evento.key.toLowerCase())];
        if (acao && (acao === 'padrao' || ESPECIAIS[acao].custo <= partida.energia[selecionado])) escolherAcao(acao);
      } else if (evento.key.toLowerCase() === 'r' && !evento.ctrlKey) {
        girar();
      } else if (id && !evento.ctrlKey && partida.minhaVez && vivosDe(partida.estado, 'eu').includes(id)) {
        selecionar(id);
      }
    },
  };
}
