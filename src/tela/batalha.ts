import { vivosDe, type LanceDe } from '../partida/estado';
import { areaDe, percurso, SENTIDOS, type Giro, type Sentido } from '../regras/areas';
import { ENERGIA_MAXIMA, ESPECIAIS, especiaisDe, NAVIOS, NOMES, TAMANHOS, TEMPO_TURNO, type Acao, type NavioId } from '../regras/constantes';
import { casaDe, casasDa, dentro, indice, nomeDaCasa, type Casa } from '../regras/pecas';
import { ordenar, type Efeito, type Ordem } from '../regras/salva';
import type { Mira } from '../partida/partida';
import { botaoDeAjuda } from './ajuda';
import { adiantarCena } from './cena';
import { animarSalva, cronometrar, mostrarTrajetos, sonsDaSalva, type Trajeto, DESLIZE, PAUSA } from './disparos';
import { el } from './dom';
import { ligarLupa } from './lupa';
import { miniatura } from './miniatura';
import { imagemDaPeca } from './navios';
import { meuQuadro, quadroInimigo } from './quadros';
import { retratoDe } from './retratos';
import { controleDeSom, tocar } from './som';
import { Tabuleiro } from './tabuleiro';
import { correr } from './transicao';
import { alternarVista, animado, confirmarNoBotao, relogio, telaPequena, toque, vistaPlana, type Contexto, type Vista } from './vista';

const ABERTURA = 1_700; // a frota posicionada, antes da primeira vez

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
  /** Os tiros já caíram (ou a batalha abriu), mas a câmera ainda não foi para o lado da vez. */
  let aguardando = false;
  /** Lado em que a próxima vez começa. */
  let proximo: 'inimigo' | 'meu' = destaque;
  /** A batalha acabou de começar, vinda do posicionamento. */
  let abrindo = false;
  /** Onde está a câmera: 0 nas nossas águas, 1 nas do rival. */
  let camera = destaque === 'inimigo' ? 1 : 0;
  let deslizando: 'virada' | 'consulta' | undefined;
  let pararCamera: (() => void) | undefined;
  let fimDaSalva: ReturnType<typeof setTimeout> | undefined;
  let segundoAvisado = 0;

  const inimigo = new Tabuleiro('Tabuleiro inimigo', { doRival: true, escolher: tocarInimigo, passar: (casa) => passar('inimigo', casa) });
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
  const simbolos = { eu: retratoDe(retrato('eu')), rival: retratoDe(retrato('rival')) };
  const placar = el('ul', { class: 'placar', 'aria-label': 'Frota inimiga' });
  const soltos = el('p', { class: 'soltos' });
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
    const peca = partida.frota.find((p) => p.id === id)!;
    const [largura, comprimento] = TAMANHOS[id];
    // Cada casa do casco sobre o desenho do navio, com a proa para a direita.
    const casco = casasDa(peca).map((i) => {
      const { l, c } = casaDe(i);
      const [ao, de] = peca.o === 'h' ? [c - peca.c, l - peca.l] : [l - peca.l, c - peca.c];
      return { i, quadro: el('i', { style: `grid-area:${de + 1}/${ao + 1}` }) };
    });
    const alvo = el('span', { class: 'alvo' });
    const saude = el('span', { class: 'saude' });
    const carga = el('i');
    const energia = el(
      'span',
      { class: 'energia' },
      'Energia',
      // Um risco no custo de cada especial: a barra passou dele, dá para usar.
      el('span', { class: 'trilho' }, carga, ...especiaisDe(id).map((x) => el('s', { style: `left:${(ESPECIAIS[x].custo / ENERGIA_MAXIMA) * 100}%` }))),
      el('b'),
    );
    const botao = el(
      'button',
      { type: 'button', class: 'navio', style: `--c:${comprimento};--l:${largura}`, click: () => selecionar(id) },
      el('span', { class: 'nome' }, el('kbd', {}, String(n + 1)), ` ${NOMES[id]}`),
      alvo,
      el('span', { class: 'corpo', 'aria-hidden': 'true' }, el('img', { src: imagemDaPeca(id), alt: '' }), el('span', { class: 'casas' }, ...casco.map((x) => x.quadro))),
      saude,
      energia,
    );
    return { id, botao, alvo, casco, saude, carga, energia };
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

  const quem = el('p', { class: 'quem' });
  const acoes = el('div', { class: 'acoes', role: 'group', 'aria-label': 'Ação do navio' });
  const selos = el('p', { class: 'selos' });
  const anuncio = el('p', { class: 'anuncio', 'aria-hidden': 'true' });

  adiantarCena();
  const topo = el('header', { class: 'topo' }, el('div', { class: 'duelo' }, simbolos.eu, simbolos.rival), el('div', { class: 'dizeres' }, vez, recado, selos), tempo, urgencia);
  const raiz = el(
    'div',
    { class: 'mesa batalha' },
    topo,
    inimigo.raiz,
    meu.raiz,
    el('aside', { class: 'frota', 'aria-label': 'Sua frota' }, ...botoes.map((b) => b.botao)),
    el('aside', { class: 'frota-inimiga' }, el('h2', {}, 'Frota inimiga'), placar, soltos),
    el('aside', { class: 'lateral' }, registro, el('div', { class: 'linha' }, trocar, vista, desistir, encerrar)),
    el('div', { class: 'ferramentas' }, botaoDeAjuda(), controleDeSom()),
    ajuste,
    el('footer', { class: 'comando' }, quem, acoes, atirar),
    anuncio,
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
    else if (aguardando) virar();
  });

  const semMira = () => vivosDe(partida.estado, 'eu').find((id) => !partida.miras.has(id)) ?? null;
  const maximo = () => vivosDe(partida.estado, 'eu').length;

  const acaoDe = (id: NavioId): Acao => escolhas.get(id) ?? partida.miras.get(id)?.acao ?? 'padrao';
  const tipoDe = (acao: Acao) => (acao === 'padrao' ? 'casa' : ESPECIAIS[acao].mira);
  const giroDe = (acao: Acao): Giro | undefined => ({ faixa, linha: sentido } as Partial<Record<string, Giro>>)[tipoDe(acao)];

  function selecionar(id: NavioId): void {
    selecionado = id;
    if (partida.minhaVez) destacar(acaoDe(id) === 'escudo' ? 'meu' : 'inimigo');
    else atualizar();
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
    return telaPequena.matches ? { x: q.left + q.width / 2, y: Math.min(q.top + 24, innerHeight + 30) } : { x: q.right, y: q.top + q.height / 2 };
  };
  /** Casas em chamas no tabuleiro em destaque, para a fumaça. As que ainda vão ser atingidas esperam o tiro. */
  function fogos() {
    const { estado } = partida;
    const lados = [[meu, meuQuadro(estado)], [inimigo, quadroInimigo(estado)]] as const;
    return lados.filter(([x]) => emTela(x)).flatMap(([tabuleiro, { marcas }]) => marcas.flatMap((marca, i) => (marca === 'acerto' && !(Date.now() < noArAte && atrasos?.has(i)) ? [{ casa: i, p: tabuleiro.pontoDaCasa(i) }] : [])));
  }
  const emTela = (tabuleiro: Tabuleiro) => !!deslizando || tabuleiro === (destaque === 'meu' ? meu : inimigo);
  const ladoDe = (tabuleiro: Tabuleiro) => tabuleiro.raiz.querySelector<HTMLElement>('.plano')!.offsetWidth / 14;

  /** Os tracejados da mira: um por navio com alvo, mais o do navio escolhido até o ponteiro. */
  function trajetos(): Trajeto[] {
    if (!partida.minhaVez || destaque !== 'inimigo' || deslizando || aguardando || Date.now() < noArAte) return [];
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
    const focado = [...acoes.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    if (!selecionado || !partida.minhaVez) {
      quem.replaceChildren(partida.minhaVez ? 'Todos os navios têm alvo.' : `Vez de ${rival()}.`);
      acoes.replaceChildren(el('p', { class: 'dica' }, partida.minhaVez ? 'Atire, ou escolha um navio à esquerda para mudar o ataque dele.' : 'Seus ataques voltam na sua vez.'));
      return;
    }
    const navio = selecionado;
    const atual = acaoDe(navio);
    const energia = partida.energia[navio];
    const mira = partida.miras.get(navio);
    const onde = mira ? (atual === 'pulso' ? 'pronto' : nomeDaCasa(mira.casa)) : '';
    const falta = onde ? 'alvo escolhido' : `escolha a casa no ${atual === 'escudo' ? 'seu tabuleiro' : 'tabuleiro inimigo'}`;
    quem.replaceChildren('Atacando com ', el('strong', {}, NOMES[navio]), ` · ${energia} de energia · ${falta}`);
    const cartao = (acao: Acao, n: number) => {
      const { nome, custo, resumo } = acao === 'padrao' ? { nome: 'Tiro comum', custo: 0, resumo: 'Atinge 1 casa.' } : ESPECIAIS[acao];
      const usando = atual === acao;
      const falta = custo - energia;
      const novo = el(
        'button',
        { type: 'button', class: 'acao', 'aria-pressed': String(usando), click: () => escolherAcao(acao) },
        miniatura(acao),
        el('span', { class: 'titulo' }, el('kbd', {}, 'QWE'[n]!), ` ${nome}`),
        el('b', {}, custo ? String(custo) : 'grátis'),
        el('span', { class: 'resumo' }, resumo),
        el('span', { class: 'situacao' }, falta > 0 ? `Falta ${falta} de energia` : usando ? (onde ? `Em uso: ${onde}` : 'Em uso') : 'Disponível'),
      );
      novo.dataset.situacao = falta > 0 ? 'falta' : usando ? 'uso' : 'livre';
      novo.disabled = falta > 0;
      return novo;
    };
    acoes.replaceChildren(
      ...(['padrao', ...especiaisDe(navio)] as const).map(cartao),
      ...(['faixa', 'linha'].includes(tipoDe(atual)) ? [el('button', { type: 'button', class: 'girar', click: girar }, 'Girar (R)')] : []),
    );
    if (focado >= 0) acoes.querySelectorAll('button')[focado]?.focus();
  }

  /** Leva a câmera de uma baía à outra. As duas ficam na mesma costa: a nossa à esquerda, a do rival à direita. */
  function levar(qual: typeof destaque, porque: 'virada' | 'consulta'): void {
    pararCamera?.();
    pararCamera = deslizando = undefined;
    meu.pousar();
    const de = camera;
    const ate = qual === 'inimigo' ? 1 : 0;
    const por = (k: number) => {
      camera = de + (ate - de) * k;
      meu.raiz.style.transform = `translateX(${(-camera * innerWidth).toFixed(1)}px)`;
      inimigo.raiz.style.transform = `translateX(${((1 - camera) * innerWidth).toFixed(1)}px)`;
    };
    const chegar = () => {
      pararCamera = deslizando = undefined;
      camera = ate;
      meu.raiz.style.transform = inimigo.raiz.style.transform = '';
    };
    destaque = qual;
    if (de === ate || !animado() || telaPequena.matches || document.hidden) {
      chegar();
      atualizar();
      return;
    }
    deslizando = porque;
    pararCamera = correr((porque === 'virada' ? DESLIZE : 650) * Math.max(0.4, Math.abs(ate - de)), por, () => {
      chegar();
      atualizar();
    });
    atualizar();
  }

  /** O jogador pediu um lado: vai na hora, sem esperar a cena acabar. */
  function destacar(qual: typeof destaque): void {
    if (Date.now() < noArAte) pular();
    if (aguardando) {
      aguardando = false;
      clearTimeout(troca);
      soarVez();
    }
    if (qual === destaque && !deslizando) atualizar();
    else if (qual !== destaque) levar(qual, 'consulta');
  }

  const soarVez = (atraso = 200) => partida.minhaVez && tocar(['vez', atraso, 0.8]);

  /** Passa a vez na tela: a câmera vai para o outro lado e a faixa diz de quem é. */
  function virar(): void {
    clearTimeout(troca);
    aguardando = false;
    soarVez();
    if (animado() && !document.hidden) {
      anuncio.textContent = partida.minhaVez ? 'Sua vez' : `Vez de ${rival()}`;
      anuncio.dataset.de = partida.minhaVez ? 'eu' : 'rival';
      anuncio.animate(
        [
          { opacity: 0, transform: `translateX(${partida.minhaVez ? 60 : -60}px)` },
          { opacity: 1, transform: 'none', offset: 0.25 },
          { opacity: 1, transform: 'none', offset: 0.72 },
          { opacity: 0, transform: `translateX(${partida.minhaVez ? -60 : 60}px)` },
        ],
        { duration: DESLIZE + 500, easing: 'ease-out' },
      );
    }
    levar(proximo, 'virada');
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
    destacar('inimigo');
  }

  function acompanharTurno(): void {
    const { estado } = partida;
    if (estado.turno === turnoVisto) return;
    const primeiro = !turnoVisto;
    turnoVisto = estado.turno;
    segundoAvisado = 0;
    cursor = null;
    escolhas = new Map();
    selecionado = estado.vez === 'eu' ? semMira() : null;
    clearTimeout(troca);
    aguardando = false;
    if (estado.fase === 'fim') return;
    proximo = estado.vez === 'eu' ? 'inimigo' : 'meu';
    if (!animado() || (primeiro && !abrindo)) {
      soarVez(300);
      levar(proximo, 'virada');
      return;
    }
    aguardando = true;
    const falta = noArAte - Date.now();
    troca = setTimeout(virar, abrindo ? ABERTURA : falta > 0 ? falta + PAUSA : 700);
    abrindo = false;
  }

  function pular(): void {
    interromper?.();
    calar?.();
    clearTimeout(fimDaSalva);
    noArAte = Date.now();
    atrasos = undefined;
    raiz.classList.add('pulada');
    if (aguardando) {
      clearTimeout(troca);
      troca = setTimeout(virar, PAUSA);
    }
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
    const meuTiro = lance.autor === 'eu';
    const lado = meuTiro ? 'inimigo' : 'meu';
    if (!animado() || document.hidden) {
      calar = tocar(...sonsDaSalva(salva));
      raiz.classList.add('pulada');
      levar(lado, 'virada');
      return;
    }

    // Se a câmera está do outro lado, ela chega antes de os navios entrarem.
    const espera = destaque === lado && !deslizando ? 0 : DESLIZE;
    calar = tocar(...sonsDaSalva(salva).map(([nome, quando, forca]) => [nome, quando + espera, forca] as const));
    atrasos = new Map([...salva.atrasos].map(([casa, quando]) => [casa, quando + espera]));
    noArAte = Date.now() + espera + salva.total;
    if (espera) levar(lado, 'virada');
    const alvo = meuTiro ? inimigo : meu;
    if (telaPequena.matches) requestAnimationFrame(() => alvo.raiz.scrollIntoView({ block: 'center', behavior: 'smooth' })); // o botão de atirar fica longe do tabuleiro
    const comecar = () =>
      (interromper = animarSalva(raiz, salva, {
        doRival: !meuTiro,
        destino: (i) => alvo.pontoDaCasa(i),
        casa: () => ladoDe(alvo),
        teto: () => topo.getBoundingClientRect().bottom,
        tremer: (x, y) => (alvo.raiz.style.translate = x || y ? `${x.toFixed(1)}px ${y.toFixed(1)}px` : ''),
      }));
    if (espera) {
      const inicio = setTimeout(comecar, espera);
      interromper = () => clearTimeout(inicio);
    } else comecar();
    fimDaSalva = setTimeout(() => {
      atrasos = undefined;
      atualizar();
    }, espera + salva.total);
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
      tracando = mostrarTrajetos(raiz, trajetos, fogos, () => ladoDe(destaque === 'meu' ? meu : inimigo), animado);
    }
    // Até a câmera chegar ao lado da vez, a tela ainda é de quem atirou.
    const ultimo = estado.lances.at(-1);
    // Depois do último tiro, os painéis não voltam: a cena escurece e dá lugar ao resultado.
    const encerrando = estado.fase === 'fim' && !noAr && Date.now() - noArAte < 3_000;
    const emAtaque = (noAr || aguardando || encerrando) && !!ultimo;
    const deQuem = emAtaque ? ultimo.autor : minhaVez ? 'eu' : 'rival';
    raiz.classList.toggle('em-cena', noAr || aguardando || encerrando || deslizando === 'virada');
    raiz.classList.toggle('deslizando', !!deslizando);
    raiz.classList.toggle('encerrando', encerrando);
    raiz.dataset.destaque = destaque;
    raiz.dataset.vez = deQuem;
    for (const x of [inimigo, meu]) x.raiz.classList.toggle('grande', emTela(x));
    simbolos.eu.classList.toggle('espera', deQuem !== 'eu');
    simbolos.rival.classList.toggle('espera', deQuem === 'eu');
    vista.textContent = plana ? 'Vista isométrica' : 'Vista plana';
    trocar.textContent = destaque === 'meu' ? 'Ver o inimigo' : 'Ver o seu';

    const numero = new Map<number, string>();
    for (const id of NAVIOS) {
      const mira = miras.get(id);
      const casa = mira ? casaDaMira(mira) : null;
      if (casa !== null) numero.set(casa, [numero.get(casa), NAVIOS.indexOf(id) + 1].filter(Boolean).join('·'));
    }
    inimigo.atualizar({ ...quadroInimigo(estado), miras: numero, cursor, ativo: minhaVez, plana: plana || !emTela(inimigo), atrasos, area: areaEm('inimigo') });
    meu.atualizar({ ...meuQuadro(estado), plana: plana || !emTela(meu), atrasos, area: areaEm('meu') });
    desenharAcoes();
    selos.textContent = [
      estado.visao.escudo && `Escudo inimigo ativo: absorve mais ${estado.visao.escudo}`,
      estado.defesa.escudo && `Seu escudo absorve mais ${estado.defesa.escudo.resta}`,
    ]
      .filter(Boolean)
      .join(' · ');

    vez.textContent = emAtaque
      ? deQuem === 'eu' ? 'Seu ataque' : `Ataque de ${rival()}`
      : aguardando ? 'Às posições' : minhaVez ? 'Sua vez' : `Vez de ${rival()}`;
    document.title = minhaVez && !aguardando ? 'Sua vez · Batalha Naval' : 'Batalha Naval';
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
    if (!noAr) {
      placar.replaceChildren(
        ...NAVIOS.map((id) => {
          const vivo = inimigosVivos.includes(id);
          return el(
            'li',
            { 'data-vivo': String(vivo), style: `--c:${TAMANHOS[id][1]};--l:${TAMANHOS[id][0]}` },
            el('span', { class: 'corpo', 'aria-hidden': 'true' }, el('img', { src: imagemDaPeca(id, !vivo), alt: '' })),
            el('span', {}, NOMES[id]),
            el('b', {}, vivo ? 'na água' : 'afundado'),
          );
        }),
      );
      const acertos = quadroInimigo(estado).marcas.filter((m) => m === 'acerto').length;
      soltos.textContent = acertos ? `${acertos} ${acertos === 1 ? 'acerto' : 'acertos'} em navios que ainda flutuam.` : `${inimigosVivos.length} de ${NAVIOS.length} navios na água.`;
    }

    for (const { id, botao, alvo, casco, saude, carga, energia } of botoes) {
      const vivo = vivos.includes(id);
      const mira = miras.get(id);
      const acao = acaoDe(id);
      const usando = selecionado === id && minhaVez;
      botao.disabled = !vivo || !minhaVez;
      botao.dataset.vivo = String(vivo);
      botao.setAttribute('aria-pressed', String(usando));
      // Durante os tiros do rival, o casco só muda depois que eles caem.
      if (!noAr || estado.lances.at(-1)?.autor === 'eu') {
        for (const { i, quadro } of casco) quadro.classList.toggle('ferida', estado.defesa.atingidas.has(i));
        const restam = casco.filter((x) => !estado.defesa.atingidas.has(x.i)).length;
        saude.textContent = vivo ? `Casco ${restam}/${casco.length}` : 'Afundado';
        saude.dataset.nivel = restam === casco.length ? 'cheio' : restam * 2 > casco.length ? 'ferido' : 'grave';
      }
      const nome = acao === 'padrao' ? '' : `${ESPECIAIS[acao].nome.split(' ')[0]} `;
      alvo.textContent = !vivo || !minhaVez ? '' : mira ? `${nome}${acao === 'pulso' ? 'pronto' : nomeDaCasa(mira.casa)}` : usando ? 'mirando…' : 'sem alvo';
      alvo.dataset.mira = String(!!mira);
      carga.style.width = `${(partida.energia[id] / ENERGIA_MAXIMA) * 100}%`;
      energia.lastElementChild!.textContent = String(partida.energia[id]);
      energia.dataset.pode = String(vivo && especiaisDe(id).some((x) => ESPECIAIS[x].custo <= partida.energia[id]));
    }

    if (!atirar.dataset.confirma || miras.size) {
      delete atirar.dataset.confirma;
      atirar.textContent = miras.size ? `Atirar ${miras.size}/${maximo()}` : 'Passar a vez';
    }
    atirar.dataset.cheio = String(minhaVez && miras.size === maximo());
    atirar.dataset.vazio = String(!miras.size);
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
    enquadre: () => (destaque === 'meu' ? meu : inimigo).enquadre(),
    chegar: (de) => {
      abrindo = true;
      destaque = 'meu';
      camera = 0;
      atualizar();
      meu.aproximar(de, 1_000);
    },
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
