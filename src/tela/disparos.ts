// Os tiros no ar: o tempo de cada um, o tracejado do navio até a casa e o impacto em cada casa atingida.

import { areaDe, percurso, type Sentido } from '../regras/areas';
import { ESPECIAIS, NOMES } from '../regras/constantes';
import { casasDa, indice } from '../regras/pecas';
import { ordenar, type Efeito, type Ordem } from '../regras/salva';
import { acaso, ENTRADA, espirrar, Esquadra, explodir, fumegar, nuvem, semente, tremor, voarAviao, type Tranco } from './cena';
import type { Ponto } from './projecao';
import type { NomeDoSom } from './som';

export const PAUSA = 1_300; // para ver onde os tiros caíram antes de a câmera sair dali
export const DESLIZE = 1_100; // de uma baía à outra

const VOO = 1_150;
const INTERVALO = 480;
/** Um especial grande espalha os impactos em até este tempo. */
const RAJADA = 550;
const IMPACTO = 1_000;
/** Um navio que afunda explode casa por casa. */
const NAUFRAGIO = 110;
const SOME = 900; // o rastro ainda fica um pouco depois do impacto

type Tiro = { ordem: Ordem; efeito: Efeito; parte: number; cai: number; entre: number };
export type Cronograma = { tiros: Tiro[]; atrasos: Map<number, number>; total: number };

const casasAfundadas = (efeito: Efeito) => efeito.afundados.flatMap(casasDa);
/** Quando o último impacto do tiro acaba e começa o naufrágio, se houver. */
const afunda = ({ cai, efeito, entre }: Tiro) => cai + efeito.casas.length * entre + 80;

/** Quando cada tiro parte e quando cada casa é atingida, em ms desde o começo da salva. */
export function cronometrar(ordens: readonly Ordem[], efeitos: readonly Efeito[]): Cronograma {
  const esperadas = ordenar(ordens);
  const atrasos = new Map<number, number>();
  const tiros: Tiro[] = [];
  let parte = ENTRADA;
  for (const [n, efeito] of efeitos.entries()) {
    const ordem = esperadas[n]!;
    if (ordem.acao === 'escudo') continue; // quem sofre não vê onde
    const cai = parte + VOO;
    const entre = Math.min(55, RAJADA / Math.max(1, efeito.casas.length));
    efeito.casas.forEach((casa, k) => atrasos.set(indice(casa), cai + k * entre));
    for (const vista of efeito.detectadas ?? []) atrasos.set(indice(vista), cai);
    tiros.push({ ordem, efeito, parte, cai, entre });
    parte += INTERVALO + efeito.casas.length * entre * 0.6;
  }
  return { tiros, atrasos, total: tiros.length ? Math.max(...tiros.map((t) => afunda(t) + casasAfundadas(t.efeito).length * NAUFRAGIO)) + IMPACTO : 0 };
}

/** Os sons da salva, nos mesmos tempos dos desenhos. */
export function sonsDaSalva({ tiros }: Cronograma): [NomeDoSom, number, number][] {
  return tiros.flatMap(({ ordem: { acao }, efeito, parte, cai, entre }): [NomeDoSom, number, number][] => {
    if (acao === 'pulso') return [['pulso', parte, 1]];
    if (acao === 'radar' || acao === 'sonar' || acao === 'satelite') return [['radar', parte, 1]];
    const forca = 1 / Math.sqrt(Math.max(1, efeito.casas.length / 2)); // muitas casas de uma vez, cada uma mais baixa
    return [
      [acao === 'torpedo' ? 'torpedo' : 'disparo', parte, 0.8],
      ...efeito.casas.map((casa, k): [NomeDoSom, number, number] => [casa.estado === 'acerto' ? 'impacto' : casa.estado, cai + k * entre, forca]),
      ...(efeito.afundados.length ? [['naufragio', cai + efeito.casas.length * entre + 120, 1] as [NomeDoSom, number, number]] : []),
    ];
  });
}

const LARANJA = '#f08a3c';
const PAPEL = '#e6dcc8';
const PETROLEO = '#5cc9c0';
const CENTRO = 7 * 14 + 7;

const SOMBRA = '#16130f';
const CURVA = 0.28;
const INFORMA = ['radar', 'sonar', 'satelite'];

/** Uma tela transparente sobre o jogo, redesenhada a cada quadro até `desenhar` devolver falso. */
function abrirTela(onde: HTMLElement, classe: string, desenhar: (c: CanvasRenderingContext2D) => boolean): () => void {
  const tela = document.createElement('canvas');
  tela.className = classe;
  tela.setAttribute('aria-hidden', 'true');
  onde.append(tela);
  const c = tela.getContext('2d');
  let quadro = 0;
  const parar = () => {
    cancelAnimationFrame(quadro);
    tela.remove();
  };
  const passo = () => {
    if (!c || !tela.isConnected) return parar();
    const densidade = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [Math.round(innerWidth * densidade), Math.round(innerHeight * densidade)];
    if (tela.width !== w || tela.height !== h) [tela.width, tela.height] = [w, h];
    c.setTransform(densidade, 0, 0, densidade, 0, 0);
    c.clearRect(0, 0, innerWidth, innerHeight);
    if (!desenhar(c)) return parar();
    quadro = requestAnimationFrame(passo);
  };
  passo();
  return parar;
}

export type Trajeto = { de: Ponto; ate: Ponto; reta?: boolean; informa?: boolean; /** Ainda não fixado: segue o ponteiro. */ previa?: boolean };

/**
 * A camada sempre viva do tabuleiro: a fumaça dos navios em chamas e, enquanto se mira, um tracejado
 * de cada navio até o alvo, com os traços correndo no sentido do tiro.
 */
export function mostrarTrajetos(onde: HTMLElement, trajetos: () => Trajeto[], fogos: () => { casa: number; p: Ponto }[], casa: () => number, correr: () => boolean): () => void {
  return abrirTela(onde, 'trajetos', (c) => {
    const lista = trajetos();
    const lado = casa();
    const agora = performance.now();
    if (correr()) for (const { casa: i, p } of fogos()) fumegar(c, { x: p.x, y: p.y - lado * 0.55 }, lado, agora, i % 23, { alfa: 0.6 });
    for (const { de, ate, reta, informa, previa } of lista) {
      const cor = informa ? PETROLEO : LARANJA;
      const caminho = caminhoEntre(de, ate, reta ? 0 : CURVA);
      tracejar(c, caminho, 0, Math.max(0, 1 - (lado * 0.7) / (caminho.distancia + 1)), cor, previa ? 0.95 : 0.7, correr() ? agora / 28 : 0);
      desenharAlvo(c, ate, lado, cor, correr() ? 0.5 + 0.5 * Math.sin(agora / 260) : 0.5, 1);
    }
    return true;
  });
}

export type Palco = {
  /** Os navios do rival entram pela direita. */
  doRival: boolean;
  destino(i: number): Ponto;
  casa(): number;
  /** Onde acaba o cabeçalho. */
  teto(): number;
  /** Sacode o tabuleiro atingido. */
  tremer(x: number, y: number): void;
};

/** O que sacode a tela: cada disparo um pouco, cada acerto mais, cada naufrágio muito. */
export function trancosDe(tiros: readonly Tiro[], doRival: boolean): Tranco[] {
  return tiros.flatMap((tiro) => {
    const { ordem, efeito, parte, cai, entre } = tiro;
    if (ordem.acao === 'pulso') return [{ quando: parte, forca: 9, dura: 900 }];
    if (INFORMA.includes(ordem.acao)) return [];
    const muitas = Math.sqrt(efeito.casas.length);
    return [
      { quando: parte, forca: 2.5, dura: 180 },
      ...efeito.casas.flatMap((x, k) => (x.estado === 'acerto' ? [{ quando: cai + k * entre, forca: (doRival ? 15 : 11) / muitas ** 0.7, dura: 420 }] : [])),
      ...efeito.afundados.map(() => ({ quando: afunda(tiro), forca: 20, dura: 950 })),
    ];
  });
}

/** Desenha a salva sobre a tela inteira e se remove no fim. Devolve como interromper. */
export function animarSalva(onde: HTMLElement, { tiros, total }: Cronograma, { doRival, destino, casa, teto, tremer }: Palco): () => void {
  const inicio = performance.now();
  const trancos = trancosDe(tiros, doRival);
  const esquadra = new Esquadra(tiros.map(({ ordem, parte }) => ({ id: ordem.navio, atira: parte })), doRival, teto, total - 450);
  const fechar = abrirTela(onde, 'disparos', (c) => {
    const t = performance.now() - inicio;
    if (t > total) {
      tremer(0, 0);
      return false;
    }
    const treme = tremor(trancos, t);
    tremer(treme.x, treme.y);
    const lado = casa();
    esquadra.desenhar(c, t, treme);
    for (const [n, tiro] of tiros.entries()) if (t >= tiro.parte) desenharTiro(c, t, n, tiro, esquadra, destino, lado);
    for (const tiro of tiros) desenharImpactos(c, t, tiro, destino, lado);
    // Clarão geral: no máximo um por tiro, para a tela não piscar.
    for (const { efeito, cai, entre } of tiros) {
      const k = efeito.casas.findIndex((x) => x.estado === 'acerto');
      const idade = (t - cai - k * entre) / 200;
      if (k < 0 || idade < 0 || idade > 1) continue;
      c.globalAlpha = 0.16 * (1 - idade);
      c.fillStyle = '#ffb45e';
      c.fillRect(0, 0, innerWidth, innerHeight);
      c.globalAlpha = 1;
    }
    return true;
  });
  return () => {
    fechar();
    tremer(0, 0);
  };
}

function desenharTiro(c: CanvasRenderingContext2D, t: number, n: number, { ordem, efeito, parte, cai, entre }: Tiro, esquadra: Esquadra, destino: (i: number) => Ponto, lado: number): void {
  const { acao, navio, casa: mira, giro } = ordem;
  const voo = (t - parte) / VOO;
  const depois = (t - cai) / SOME;
  if (acao === 'pulso') {
    const antena = esquadra.boca(n, t, 'antena');
    for (const [p, alcance] of [[antena, lado * 5], [destino(CENTRO), lado * 11]] as const) desenharOnda(c, p, voo * 0.6, alcance, LARANJA);
    return rotular(c, destino(CENTRO), ESPECIAIS.pulso.nome, lado, depois);
  }
  if (INFORMA.includes(acao)) {
    const centro = destino(indice(mira!));
    marcarArea(c, areaDe(acao, mira!, giro).map(destino), voo, lado, PETROLEO);
    desenharOnda(c, esquadra.boca(n, t, 'antena'), voo * 0.9, lado * 2.4, PETROLEO);
    desenharVoo(c, caminhoEntre(esquadra.boca(n, t, 'antena'), centro, CURVA), voo, depois, lado, PETROLEO);
    desenharOnda(c, centro, (voo - 1) * 0.9, lado * 3.6, PETROLEO);
    return rotular(c, centro, ESPECIAIS[acao as 'radar'].nome, lado, depois);
  }

  const boca = esquadra.boca(n, t);
  const rajada = navio === 'porta_avioes' || acao === 'torpedo' || acao === 'missil' ? 0 : Math.max(0, efeito.casas.length - 1) * entre;
  if (navio !== 'porta_avioes') esquadra.disparar(c, n, t, rajada);
  if (acao === 'torpedo') {
    // Salta do submarino até a entrada do tabuleiro e segue pela água.
    const caminho = percurso(mira!, giro as Sentido);
    const [entrada, fim] = [destino(caminho[0]!), destino(efeito.parouEm ? indice(efeito.parouEm) : caminho.at(-1)!)];
    const [salto, corrida] = [caminhoEntre(boca, entrada, CURVA), caminhoEntre(entrada, fim, 0)];
    const naAgua = (voo - 0.4) / 0.6;
    desenharVoo(c, salto, Math.min(1, voo / 0.4), depois, lado, LARANJA);
    if (naAgua > 0) {
      tracejar(c, corrida, 0, Math.min(1, naAgua), PAPEL, 0.9 * (1 - Math.max(0, depois)));
      for (let k = 0; k < 16 && naAgua < 1.2; k++) {
        const atras = naAgua - k * 0.03;
        if (atras > 0 && atras <= 1) nuvem(c, corrida.em(atras), lado * (0.35 + k * 0.035), 0.75 * (1 - k / 16), k, true);
      }
      if (naAgua < 0.45) espirrar(c, entrada, naAgua / 0.45, lado * 3);
      if (naAgua < 1) desenharAlvo(c, fim, lado, LARANJA, 0.5, 1);
    } else tracejar(c, corrida, 0, 1, PAPEL, 0.45);
    return rotular(c, entrada, ESPECIAIS.torpedo.nome, lado, depois);
  }

  const area = areaDe(acao, mira!, giro).map(destino);
  const pontos = efeito.casas.map((x) => destino(indice(x)));
  const meio = { x: area.reduce((soma, p) => soma + p.x, 0) / area.length, y: area.reduce((soma, p) => soma + p.y, 0) / area.length };
  if (acao !== 'padrao') marcarArea(c, area, voo, lado, LARANJA);

  if (navio === 'porta_avioes') {
    // Os aviões decolam, passam sobre o alvo e vão embora.
    const caminho = caminhoEntre(boca, meio, 0.12);
    desenharVoo(c, caminho, voo, depois, lado, LARANJA, false);
    const [antes, chegada] = [caminho.em(0.97), caminho.em(1)];
    for (let k = 0; k < (acao === 'padrao' ? 1 : 3); k++) {
      const q = voo - (k ? 0.09 : 0);
      if (q <= 0 || q > 2.2) continue;
      const aqui = q <= 1 ? caminho.em(q) : { x: chegada.x + (chegada.x - antes.x) * (q - 1) * 34, y: chegada.y + (chegada.y - antes.y) * (q - 1) * 34 - (q - 1) * lado * 5 };
      const logo = q < 0.97 ? caminho.em(q + 0.03) : { x: aqui.x + chegada.x - antes.x, y: aqui.y + chegada.y - antes.y };
      const lateral = (k === 1 ? -1.9 : k === 2 ? 1.9 : 0) * lado;
      const chao = q <= 1 ? caminho.chao(q) : { x: aqui.x, y: aqui.y + lado * 1.4 };
      voarAviao(c, { x: aqui.x, y: aqui.y + lateral }, { x: chao.x, y: chao.y + lateral }, Math.atan2(logo.y - aqui.y, logo.x - aqui.x), Math.max(58, lado * 2.6) * Math.min(1, 0.55 + q), Math.min(1, (2.2 - q) * 3));
    }
  } else {
    const foguete = navio === 'fragata' || navio === 'submarino';
    const alvos = pontos.length > 1 && acao !== 'missil' ? pontos : [meio];
    desenharVoo(c, caminhoEntre(boca, meio, CURVA), voo, depois, lado, LARANJA, false);
    for (const [k, alvo] of alvos.entries()) {
      const q = (t - parte - k * entre) / VOO;
      if (q > 0 && q < (foguete ? 1.5 : 1)) desenharProjetil(c, caminhoEntre(boca, alvo, CURVA + (alvos.length > 1 ? (acaso(k) - 0.5) * 0.14 : 0)), q, lado * (acao === 'missil' ? 2.2 : alvos.length > 1 ? 0.8 : 1), foguete);
    }
  }
  if (acao !== 'padrao') rotular(c, meio, ESPECIAIS[acao].nome, lado, depois);
}

/** A área inteira fica marcada até o impacto, para dar tempo de ver onde vai cair. */
function marcarArea(c: CanvasRenderingContext2D, area: readonly Ponto[], voo: number, lado: number, cor: string): void {
  if (voo < 1) for (const p of area) desenharAlvo(c, p, lado * 0.55, cor, 0, 0.55);
}

function desenharImpactos(c: CanvasRenderingContext2D, t: number, tiro: Tiro, destino: (i: number) => Ponto, lado: number): void {
  const { efeito, cai, entre } = tiro;
  const muitas = efeito.casas.length > 3;
  for (const [k, x] of efeito.casas.entries()) {
    const idade = (t - cai - k * entre) / IMPACTO;
    if (idade < 0 || idade >= 1) continue;
    const p = destino(indice(x));
    if (x.estado === 'acerto') explodir(c, { x: p.x, y: p.y + lado * 0.2 }, idade, Math.max(110, lado * (muitas ? 4.6 : 6.4)));
    else if (x.estado === 'agua') espirrar(c, { x: p.x, y: p.y + lado * 0.1 }, idade, Math.max(76, lado * (muitas ? 3.2 : 4.2)));
    else desenharEscudo(c, p, idade, lado, semente(x));
  }
  const comeco = afunda(tiro);
  for (const [k, i] of casasAfundadas(efeito).entries()) {
    const idade = (t - comeco - k * NAUFRAGIO) / IMPACTO;
    if (idade >= 0 && idade < 1) explodir(c, destino(i), idade, Math.max(130, lado * (6 + acaso(k) * 2.5)));
  }
  for (const [k, peca] of efeito.afundados.entries()) {
    const idade = (t - comeco - 150) / 1_500;
    const casas = casasDa(peca);
    if (idade > 0) rotular(c, destino(casas[Math.floor(casas.length / 2)]!), `${NOMES[peca.id]} afundou!`, lado * (1.4 + k), idade);
  }
}

type Caminho = { em(t: number): Ponto; chao(t: number): Ponto; distancia: number };

function caminhoEntre(a: Ponto, b: Ponto, curva: number): Caminho {
  const distancia = Math.hypot(b.x - a.x, b.y - a.y);
  // O alto do arco não sai da tela.
  const topo = { x: (a.x + b.x) / 2, y: curva ? Math.max(Math.min(40, b.y - 40), Math.min(a.y, b.y) - distancia * curva) : (a.y + b.y) / 2 };
  return {
    distancia,
    em: (t) => ({
      x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * topo.x + t * t * b.x,
      y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * topo.y + t * t * b.y,
    }),
    chao: (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }),
  };
}

/** Traços grossos com contorno escuro, legíveis sobre água, neve e casas. */
function tracejar(c: CanvasRenderingContext2D, { em, distancia }: Caminho, de: number, ate: number, cor: string, alfa: number, corre = 0): void {
  if (ate <= de || alfa <= 0) return;
  const partes = Math.max(12, Math.round((distancia * (ate - de)) / 8));
  c.beginPath();
  for (let i = 0; i <= partes; i++) {
    const p = em(de + ((ate - de) * i) / partes);
    if (i) c.lineTo(p.x, p.y);
    else c.moveTo(p.x, p.y);
  }
  c.lineCap = 'round';
  c.setLineDash([11, 12]);
  c.lineDashOffset = -corre;
  c.globalAlpha = alfa;
  c.strokeStyle = SOMBRA;
  c.lineWidth = 8;
  c.stroke();
  c.strokeStyle = cor;
  c.lineWidth = 4;
  c.stroke();
  c.setLineDash([]);
  c.lineDashOffset = 0;
  c.globalAlpha = 1;
}

/** Mira no chão: anel que pulsa e quatro riscos. */
function desenharAlvo(c: CanvasRenderingContext2D, p: Ponto, lado: number, cor: string, pulso: number, alfa: number): void {
  const raio = lado * (0.42 + pulso * 0.16);
  c.globalAlpha = alfa;
  for (const [tinta, largura] of [[SOMBRA, 6], [cor, 3]] as const) {
    c.strokeStyle = tinta;
    c.lineWidth = Math.min(largura, lado * 0.14 * (largura / 3));
    c.beginPath();
    c.ellipse(p.x, p.y, raio, raio * 0.55, 0, 0, 7);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      c.moveTo(p.x + x * raio * 0.75, p.y + y * raio * 0.4);
      c.lineTo(p.x + x * raio * 1.4, p.y + y * raio * 0.77);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** O tracejado do tiro: o que falta percorrer aparece fraco desde o começo; o que já passou fica forte. */
function desenharVoo(c: CanvasRenderingContext2D, caminho: Caminho, voo: number, depois: number, lado: number, cor: string, projetil = true): void {
  if (depois >= 1) return;
  if (voo < 1) tracejar(c, caminho, voo, 1, PAPEL, 0.5);
  tracejar(c, caminho, 0, Math.min(1, voo), cor, 0.95 * (1 - Math.max(0, depois)));
  if (voo >= 1) return;
  desenharAlvo(c, caminho.em(1), lado * (1.7 - voo * 0.7), cor, 0.5, 1);
  if (projetil) desenharProjetil(c, caminho, voo, lado, false, cor);
}

function desenharProjetil(c: CanvasRenderingContext2D, caminho: Caminho, voo: number, lado: number, foguete: boolean, cor = LARANJA): void {
  const raio = Math.max(5, lado * 0.16);
  if (foguete) {
    // Rastro de fumaça que fica no ar depois que o foguete chega.
    for (let k = 26; k > 0; k--) {
      const onde = voo - k * 0.022;
      if (onde <= 0 || onde > 1) continue;
      nuvem(c, caminho.em(onde), raio * (2 + k * 0.22), 0.7 * (1 - k / 27), k, true);
    }
  }
  if (voo >= 1) return;
  const chao = caminho.chao(voo);
  c.globalAlpha = 0.4;
  c.fillStyle = SOMBRA;
  c.beginPath();
  c.ellipse(chao.x, chao.y, raio * 1.3, raio * 0.6, 0, 0, 7);
  c.fill();
  const p = caminho.em(voo);
  const atras = caminho.em(Math.max(0, voo - 0.02));
  const rumo = Math.atan2(p.y - atras.y, p.x - atras.x);
  c.save();
  c.globalAlpha = 1;
  c.translate(p.x, p.y);
  c.rotate(rumo);
  const brilho = c.createRadialGradient(0, 0, 0, 0, 0, raio * 3.4);
  brilho.addColorStop(0, cor);
  brilho.addColorStop(1, 'transparent');
  c.globalAlpha = 0.6;
  c.fillStyle = brilho;
  c.fillRect(-raio * 3.4, -raio * 3.4, raio * 6.8, raio * 6.8);
  c.globalAlpha = 1;
  // Chama atrás, corpo escuro, ponta em brasa.
  c.fillStyle = '#ffd27a';
  c.beginPath();
  c.moveTo(-raio * (foguete ? 4.6 : 3.4), 0);
  c.quadraticCurveTo(-raio, -raio * 1.1, 0, -raio * 0.7);
  c.lineTo(0, raio * 0.7);
  c.quadraticCurveTo(-raio, raio * 1.1, -raio * (foguete ? 4.6 : 3.4), 0);
  c.fill();
  c.fillStyle = SOMBRA;
  c.beginPath();
  c.ellipse(raio * 0.3, 0, raio * (foguete ? 1.9 : 1.35), raio * 0.8, 0, 0, 7);
  c.fill();
  c.fillStyle = cor;
  circulo(c, raio * (foguete ? 1.5 : 0.9), 0, raio * 0.55);
  c.restore();
}

/** Um letreiro acima de um ponto do tabuleiro. */
function rotular(c: CanvasRenderingContext2D, p: Ponto, texto: string, lado: number, depois: number): void {
  if (depois >= 1) return;
  c.globalAlpha = 1 - Math.max(0, depois) ** 2;
  c.font = "600 20px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  c.textAlign = 'center';
  const meia = c.measureText(texto).width / 2 + 10;
  const x = Math.max(meia + 6, Math.min(innerWidth - meia - 6, p.x));
  const y = Math.max(40, p.y - lado * 2.1);
  c.fillStyle = SOMBRA;
  c.fillRect(x - meia, y - 20, meia * 2, 28);
  c.fillStyle = PAPEL;
  c.fillText(texto, x, y);
  c.globalAlpha = 1;
}

/** Ondas de radar, sonar, satélite e pulso. */
function desenharOnda(c: CanvasRenderingContext2D, p: Ponto, t: number, alcance: number, cor: string): void {
  c.strokeStyle = cor;
  c.setLineDash([lerRaio(alcance), lerRaio(alcance) * 1.4]);
  for (let k = 0; k < 3; k++) {
    const idade = t - k * 0.16;
    if (idade <= 0 || idade >= 1) continue;
    c.globalAlpha = 1 - idade;
    c.lineWidth = 4;
    c.beginPath();
    c.ellipse(p.x, p.y, alcance * idade, alcance * idade * 0.5, 0, 0, 7);
    c.stroke();
  }
  c.setLineDash([]);
  c.globalAlpha = 1;
}
const lerRaio = (alcance: number) => Math.max(3, alcance * 0.03);

/** O tiro que bate no escudo: um anel que se abre e faíscas. */
function desenharEscudo(c: CanvasRenderingContext2D, p: Ponto, t: number, lado: number, qual: number): void {
  c.strokeStyle = PETROLEO;
  for (const k of [1, 0.6]) {
    c.globalAlpha = (1 - t) * k;
    c.lineWidth = 5 * k;
    c.beginPath();
    c.ellipse(p.x, p.y, lado * (0.3 + t * 1.5 * k), lado * (0.15 + t * 0.75 * k), 0, 0, 7);
    c.stroke();
  }
  c.fillStyle = PETROLEO;
  for (let n = 0; n < 14; n++) {
    const giro = acaso(qual + n) * Math.PI * 2;
    const longe = lado * (0.3 + acaso(qual + n + 40)) * t;
    c.globalAlpha = 1 - t ** 2;
    circulo(c, p.x + Math.cos(giro) * longe, p.y + Math.sin(giro) * longe * 0.5 - lado * 2.4 * t * (1 - t), lado * 0.08);
  }
  c.globalAlpha = 1;
}

function circulo(c: CanvasRenderingContext2D, x: number, y: number, raio: number): void {
  c.beginPath();
  c.arc(x, y, raio, 0, 7);
  c.fill();
}
