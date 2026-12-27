// Os tiros no ar: um arco pontilhado do navio até a casa e o impacto em cada casa atingida.

import { areaDe, percurso, type Sentido } from '../regras/areas';
import { ESPECIAIS } from '../regras/constantes';
import { indice } from '../regras/pecas';
import { ordenar, type CasaAtingida, type Efeito, type Ordem } from '../regras/salva';
import type { Ponto } from './projecao';
import type { NomeDoSom } from './som';

const VOO = 1_150;
const INTERVALO = 480;
/** Um especial grande espalha os impactos em até este tempo. */
const RAJADA = 550;
const IMPACTO = 700;
const SOME = 900; // o rastro ainda fica um pouco depois do impacto

type Tiro = { ordem: Ordem; efeito: Efeito; parte: number; cai: number; entre: number };
export type Cronograma = { tiros: Tiro[]; atrasos: Map<number, number>; total: number };

/** Quando cada tiro parte e quando cada casa é atingida, em ms desde o começo da salva. */
export function cronometrar(ordens: readonly Ordem[], efeitos: readonly Efeito[]): Cronograma {
  const esperadas = ordenar(ordens);
  const atrasos = new Map<number, number>();
  const tiros: Tiro[] = [];
  let parte = 0;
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
  return { tiros, atrasos, total: tiros.length ? Math.max(...tiros.map((t) => t.cai + t.efeito.casas.length * t.entre)) + IMPACTO : 0 };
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

/** Enquanto se mira: um tracejado de cada navio até o alvo, com os traços correndo no sentido do tiro. */
export function mostrarTrajetos(onde: HTMLElement, trajetos: () => Trajeto[], casa: () => number, correr: () => boolean): () => void {
  return abrirTela(onde, 'trajetos', (c) => {
    const lista = trajetos();
    if (!lista.length) return true;
    const lado = casa();
    const agora = performance.now();
    for (const { de, ate, reta, informa, previa } of lista) {
      const cor = informa ? PETROLEO : LARANJA;
      tracejar(c, caminhoEntre(de, ate, reta ? 0 : CURVA), 0, 1, cor, previa ? 0.95 : 0.7, correr() ? agora / 28 : 0);
      desenharAlvo(c, ate, lado, cor, correr() ? 0.5 + 0.5 * Math.sin(agora / 260) : 0.5, 1);
    }
    return true;
  });
}

/** Desenha a salva sobre a tela inteira e se remove no fim. Devolve como interromper. */
export function animarSalva(
  onde: HTMLElement,
  { tiros, total }: Cronograma,
  origem: (tiro: Tiro, n: number) => Ponto,
  destino: (i: number) => Ponto,
  casa: () => number,
): () => void {
  const inicio = performance.now();
  return abrirTela(onde, 'disparos', (c) => {
    const t = performance.now() - inicio;
    if (t > total + 200) return false;
    const lado = casa();
    for (const [n, tiro] of tiros.entries()) {
      if (t < tiro.parte) continue;
      const pontos = tiro.efeito.casas.map((x) => destino(indice(x)));
      const { acao, casa: mira, giro } = tiro.ordem;
      const voo = (t - tiro.parte) / VOO;
      const depois = (t - tiro.cai) / SOME;
      if (acao === 'pulso') {
        desenharOnda(c, destino(CENTRO), voo * 0.6, lado * 11, LARANJA);
        rotular(c, destino(CENTRO), ESPECIAIS.pulso.nome, lado, depois);
        continue;
      }
      if (acao === 'torpedo') {
        const caminho = percurso(mira!, giro as Sentido);
        const fim = tiro.efeito.parouEm ? indice(tiro.efeito.parouEm) : caminho.at(-1)!;
        desenharVoo(c, destino(caminho[0]!), destino(fim), voo, depois, lado, LARANJA, 0);
      } else {
        const informa = INFORMA.includes(acao);
        const cor = informa ? PETROLEO : LARANJA;
        const area = areaDe(acao, mira!, giro).map(destino);
        // A área inteira fica marcada até o impacto, para dar tempo de ver onde vai cair.
        if (acao !== 'padrao' && voo < 1) for (const p of area) desenharAlvo(c, p, lado * 0.55, cor, 0, 0.55);
        const meio = { x: area.reduce((soma, p) => soma + p.x, 0) / area.length, y: area.reduce((soma, p) => soma + p.y, 0) / area.length };
        desenharVoo(c, origem(tiro, n), meio, voo, depois, lado, cor, CURVA);
        if (informa) desenharOnda(c, destino(indice(mira!)), (voo - 1) * 0.9, lado * 3.6, PETROLEO);
      }
      if (acao !== 'padrao') rotular(c, destino(indice(mira!)), ESPECIAIS[acao].nome, lado, depois);
      for (const [k, x] of tiro.efeito.casas.entries()) {
        const idade = (t - tiro.cai - k * tiro.entre) / IMPACTO;
        if (idade >= 0 && idade < 1) desenharImpacto(c, pontos[k]!, idade, x.estado, lado, indice(x));
      }
    }
    return true;
  });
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

function desenharVoo(c: CanvasRenderingContext2D, a: Ponto, b: Ponto, voo: number, depois: number, lado: number, cor: string, curva: number): void {
  if (depois >= 1) return;
  const caminho = caminhoEntre(a, b, curva);
  const some = 1 - Math.max(0, depois);
  // O que falta percorrer aparece fraco desde o começo; o que já passou fica forte.
  if (voo < 1) tracejar(c, caminho, voo, 1, PAPEL, 0.5);
  tracejar(c, caminho, 0, Math.min(1, voo), cor, 0.95 * some);
  if (voo >= 1) return;
  desenharAlvo(c, b, lado * (1.7 - voo * 0.7), cor, 0.5, 1);

  const raio = Math.max(5, lado * 0.16);
  const chao = caminho.chao(voo);
  if (curva) {
    c.globalAlpha = 0.4;
    c.fillStyle = SOMBRA;
    c.beginPath();
    c.ellipse(chao.x, chao.y, raio * 1.3, raio * 0.6, 0, 0, 7);
    c.fill();
  }
  for (let k = 7; k >= 0; k--) {
    const p = caminho.em(Math.max(0, voo - k * 0.014));
    c.globalAlpha = k ? 0.5 - k * 0.055 : 1;
    if (!k) {
      c.fillStyle = SOMBRA;
      circulo(c, p.x, p.y, raio * 1.45);
    }
    c.fillStyle = k ? '#ffd9a0' : cor;
    circulo(c, p.x, p.y, raio * (1 - k * 0.09));
  }
  const p = caminho.em(voo);
  c.fillStyle = '#fff0cf';
  circulo(c, p.x - raio * 0.25, p.y - raio * 0.25, raio * 0.4);
  c.globalAlpha = 1;
}

/** Nome do especial, acima de onde ele cai. */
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

/** Coluna de água no erro; clarão, estilhaços e fumaça no acerto. */
function desenharImpacto(c: CanvasRenderingContext2D, p: Ponto, t: number, estado: CasaAtingida['estado'], lado: number, semente: number): void {
  const acerto = estado === 'acerto';
  const escudo = estado === 'escudo';
  const acaso = (n: number) => {
    const v = Math.sin((semente + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  c.strokeStyle = escudo ? PETROLEO : PAPEL;
  c.globalAlpha = (1 - t) * (escudo ? 1 : 0.8);
  c.lineWidth = escudo ? 4 : 2;
  c.beginPath();
  c.ellipse(p.x, p.y, lado * (0.2 + t * 0.7), lado * (0.1 + t * 0.35), 0, 0, 7);
  c.stroke();
  for (let n = 0; n < (acerto ? 16 : 12); n++) {
    const giro = acaso(n) * Math.PI * 2;
    const alcance = lado * (0.25 + acaso(n + 40) * (acerto ? 0.75 : 0.35)) * t;
    const altura = lado * (acerto ? 0.7 : 1.3) * (0.5 + acaso(n + 80)) * 4 * t * (1 - t) * 0.6;
    const x = p.x + Math.cos(giro) * alcance;
    const y = p.y + Math.sin(giro) * alcance * 0.5 - altura;
    c.globalAlpha = 1 - t ** 2;
    c.fillStyle = acerto ? [LARANJA, '#ffd9a0', '#4a4138', '#c4501e'][n % 4]! : escudo ? PETROLEO : n % 3 ? PAPEL : '#8fa3a2';
    circulo(c, x, y, lado * (acerto ? 0.17 : 0.09) * (1 - t * 0.55) * (0.6 + acaso(n + 9)));
  }
  if (acerto && t < 0.35) {
    c.globalAlpha = 1 - t / 0.35;
    c.fillStyle = '#fff0cf';
    circulo(c, p.x, p.y - lado * 0.1, lado * (0.25 + t));
  }
  c.globalAlpha = 1;
}

function circulo(c: CanvasRenderingContext2D, x: number, y: number, raio: number): void {
  c.beginPath();
  c.arc(x, y, raio, 0, 7);
  c.fill();
}
