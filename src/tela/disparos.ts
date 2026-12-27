// Os tiros no ar: um arco pontilhado do navio até a casa e o impacto em cada casa atingida.

import { percurso, type Sentido } from '../regras/areas';
import { indice } from '../regras/pecas';
import { ordenar, type CasaAtingida, type Efeito, type Ordem } from '../regras/salva';
import type { Ponto } from './projecao';
import type { NomeDoSom } from './som';

const VOO = 720;
const INTERVALO = 300;
/** Um especial grande espalha os impactos em até este tempo. */
const RAJADA = 550;
const IMPACTO = 620;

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

/** Desenha a salva sobre a tela inteira e se remove no fim. Devolve como interromper. */
export function animarSalva(
  onde: HTMLElement,
  { tiros, total }: Cronograma,
  origem: (tiro: Tiro, n: number) => Ponto,
  destino: (i: number) => Ponto,
  casa: () => number,
): () => void {
  const tela = document.createElement('canvas');
  tela.className = 'disparos';
  tela.setAttribute('aria-hidden', 'true');
  onde.append(tela);
  const c = tela.getContext('2d');
  const densidade = Math.min(devicePixelRatio || 1, 2);
  tela.width = innerWidth * densidade;
  tela.height = innerHeight * densidade;
  c?.scale(densidade, densidade);
  const inicio = performance.now();
  let quadro = 0;

  const passo = () => {
    const t = performance.now() - inicio;
    if (!c || t > total + 200) return parar();
    c.clearRect(0, 0, innerWidth, innerHeight);
    const lado = casa();
    for (const [n, tiro] of tiros.entries()) {
      if (t < tiro.parte) continue;
      const pontos = tiro.efeito.casas.map((x) => destino(indice(x)));
      const { acao, casa: mira, giro } = tiro.ordem;
      const voo = (t - tiro.parte) / VOO;
      const depois = (t - tiro.cai) / 420;
      if (acao === 'pulso') {
        desenharOnda(c, destino(CENTRO), voo * 0.6, lado * 11, LARANJA);
      } else if (['radar', 'sonar', 'satelite'].includes(acao)) {
        desenharOnda(c, destino(indice(mira!)), voo * 0.7, lado * 3.6, PETROLEO);
      } else if (acao === 'torpedo') {
        const caminho = percurso(mira!, giro as Sentido);
        const fim = tiro.efeito.parouEm ? indice(tiro.efeito.parouEm) : caminho.at(-1)!;
        desenharArco(c, destino(caminho[0]!), destino(fim), voo, depois, lado, 0);
      } else {
        const meio = pontos.length
          ? { x: pontos.reduce((s, p) => s + p.x, 0) / pontos.length, y: pontos.reduce((s, p) => s + p.y, 0) / pontos.length }
          : destino(indice(mira!));
        desenharArco(c, origem(tiro, n), meio, voo, depois, lado);
      }
      for (const [k, x] of tiro.efeito.casas.entries()) {
        const idade = (t - tiro.cai - k * tiro.entre) / IMPACTO;
        if (idade >= 0 && idade < 1) desenharImpacto(c, pontos[k]!, idade, x.estado, lado, indice(x));
      }
    }
    quadro = requestAnimationFrame(passo);
  };
  const parar = () => {
    cancelAnimationFrame(quadro);
    tela.remove();
  };
  passo();
  return parar;
}

function desenharArco(c: CanvasRenderingContext2D, a: Ponto, b: Ponto, voo: number, depois: number, lado: number, curva = 0.28): void {
  if (depois >= 1) return;
  const distancia = Math.hypot(b.x - a.x, b.y - a.y);
  const topo = { x: (a.x + b.x) / 2, y: curva ? Math.min(a.y, b.y) - distancia * curva : (a.y + b.y) / 2 };
  const em = (t: number): Ponto => ({
    x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * topo.x + t * t * b.x,
    y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * topo.y + t * t * b.y,
  });
  const ate = Math.min(1, voo);
  const pontos = Math.max(10, Math.round(distancia / 15));
  const raio = Math.max(2.2, lado * 0.07);
  for (let i = 1; i <= pontos * ate; i++) {
    const p = em(i / pontos);
    const frescor = Math.max(0, 1 - (ate - i / pontos) * 1.6);
    c.globalAlpha = (0.55 + 0.45 * frescor) * (1 - Math.max(0, depois));
    c.fillStyle = '#16130f';
    circulo(c, p.x + 1, p.y + 1.5, raio + 1);
    c.fillStyle = frescor > 0.6 ? LARANJA : PAPEL;
    circulo(c, p.x, p.y, raio);
  }
  if (voo < 1) {
    const p = em(voo);
    c.globalAlpha = 1;
    c.fillStyle = '#16130f';
    circulo(c, p.x, p.y, raio * 2.5);
    c.fillStyle = LARANJA;
    circulo(c, p.x, p.y, raio * 1.7);
  }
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
